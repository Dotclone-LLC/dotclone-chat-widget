// A small chat client for a Dotclone agent, using the agent's PUBLIC key
// (pk_live_...). It works in any browser framework (and in Node 22+, which has
// a global WebSocket). The <dotclone-chat> tag is built on it.

declare const __VERSION__: string;
export const VERSION: string = typeof __VERSION__ !== 'undefined' ? __VERSION__ : '0.0.0';

export const DEFAULT_BASE_URL = 'wss://api.dotclone.com';

export interface Customer {
  /** Your own id for this visitor (for example your user id). */
  id?: string;
  name?: string;
  email?: string;
}

export interface ChatClientOptions {
  /** Your public key, pk_live_... (safe in web pages). Never your secret sk_live_ key. */
  publicKey: string;
  /** The agent's id, as shown in the Dotclone dashboard. */
  agentId: string | number;
  /** WebSocket server, default wss://api.dotclone.com. */
  baseUrl?: string;
  /** Who is chatting, if you know (shown to you in the chat log). */
  customer?: Customer;
  /** Extra details saved with the chat, such as the page or plan. */
  metadata?: Record<string, unknown>;
  /** Starting values for the agent's session variables. */
  sessionVars?: Record<string, unknown>;
  /** Start a new chat by itself if the connection drops (default true). */
  reconnect?: boolean;
  /** WebSocket class to use, if there is no global one. */
  WebSocket?: WebSocketLike;
}

export interface ChatMessage {
  role: 'assistant' | 'user';
  content: string;
  timestamp: string;
}

export type ChatStatus = 'idle' | 'connecting' | 'ready' | 'reconnecting' | 'ended' | 'failed';

export interface ChatEvents {
  /** A message from the agent (the visitor's own messages are not echoed back). */
  message: ChatMessage;
  /** The agent started (true) or stopped (false) writing a reply. */
  typing: boolean;
  /** The server refused something, e.g. "Please wait a moment before sending again." */
  error: { message: string };
  status: ChatStatus;
  /** A chat started. A new id means a new conversation (the agent does not remember the last one). */
  session: { sessionId: string; agentName?: string };
  ended: { reason: string };
}

type Listener<T> = (value: T) => void;

/** The part of the WebSocket API this client uses. */
export interface WebSocketLike {
  new (url: string): {
    readyState: number;
    send(data: string): void;
    close(code?: number, reason?: string): void;
    onopen: ((ev: any) => any) | null;
    onmessage: ((ev: { data: any }) => any) | null;
    onclose: ((ev: { code: number }) => any) | null;
    onerror: ((ev: any) => any) | null;
  };
}

export class DotcloneChatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DotcloneChatError';
  }
}

const OPEN = 1;
const MAX_RETRIES = 5;

export function checkPublicKey(key: unknown): string {
  const k = typeof key === 'string' ? key.trim() : '';
  if (!k) throw new DotcloneChatError('A public key (pk_live_...) is required.');
  if (k.startsWith('sk_')) {
    throw new DotcloneChatError(
      'That is a SECRET key (sk_...). Never put it in a web page or app: anyone could read it. ' +
        'Use the public key (pk_live_...) from Dotclone > API Keys instead.',
    );
  }
  if (!k.startsWith('pk_')) throw new DotcloneChatError('The public key should start with pk_live_.');
  return k;
}

export class ChatClient {
  readonly publicKey: string;
  readonly agentId: string;
  readonly baseUrl: string;
  customer: Customer;
  metadata: Record<string, unknown>;
  sessionVars: Record<string, unknown>;

  status: ChatStatus = 'idle';
  sessionId: string | null = null;
  agentName: string | undefined;

  private ws: InstanceType<WebSocketLike> | null = null;
  private WS: WebSocketLike | undefined;
  private reconnect: boolean;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private wantOpen = false;
  private listeners: { [K in keyof ChatEvents]?: Set<Listener<ChatEvents[K]>> } = {};
  private pending: { resolve: (id: string) => void; reject: (e: Error) => void }[] = [];

  constructor(options: ChatClientOptions) {
    if (!options || typeof options !== 'object') throw new DotcloneChatError('Options are required.');
    this.publicKey = checkPublicKey(options.publicKey);
    const id = options.agentId == null ? '' : String(options.agentId).trim();
    if (!id) throw new DotcloneChatError('agentId is required.');
    this.agentId = id;
    this.baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    if (!/^wss?:\/\//.test(this.baseUrl)) throw new DotcloneChatError('baseUrl must start with wss:// or ws://');
    this.customer = options.customer || {};
    this.metadata = options.metadata || {};
    this.sessionVars = options.sessionVars || {};
    this.reconnect = options.reconnect !== false;
    this.WS = options.WebSocket || (globalThis as any).WebSocket;
  }

  /** Listen to an event. Returns a function that stops listening. */
  on<K extends keyof ChatEvents>(event: K, fn: Listener<ChatEvents[K]>): () => void {
    const set = (this.listeners[event] ||= new Set() as any) as Set<Listener<ChatEvents[K]>>;
    set.add(fn);
    return () => set.delete(fn);
  }

  private emit<K extends keyof ChatEvents>(event: K, value: ChatEvents[K]): void {
    const set = this.listeners[event] as Set<Listener<ChatEvents[K]>> | undefined;
    set?.forEach((fn) => {
      try {
        fn(value);
      } catch (e) {
        // One broken listener must not stop the chat or the other listeners.
        console.error('[Dotclone] An event listener failed:', e);
      }
    });
  }

  private setStatus(s: ChatStatus): void {
    if (this.status === s) return;
    this.status = s;
    this.emit('status', s);
  }

  get url(): string {
    return `${this.baseUrl}/ws/chat/${encodeURIComponent(this.agentId)}/?public_key=${encodeURIComponent(this.publicKey)}`;
  }

  /** Connect and start a chat. Resolves with the chat's session id. */
  connect(): Promise<string> {
    if (this.status === 'ready' && this.sessionId) return Promise.resolve(this.sessionId);
    const p = new Promise<string>((resolve, reject) => this.pending.push({ resolve, reject }));
    if (!this.ws) {
      this.wantOpen = true;
      this.retries = 0;
      this.open('connecting');
    }
    return p;
  }

  private open(status: ChatStatus): void {
    if (!this.WS) {
      this.fail('This environment has no WebSocket. Pass options.WebSocket.');
      return;
    }
    this.setStatus(status);
    let started = false; // a chat started on this connection
    let ws: InstanceType<WebSocketLike>;
    try {
      ws = new this.WS(this.url);
    } catch (e) {
      this.fail(`Could not connect: ${(e as Error).message}`);
      return;
    }
    this.ws = ws;
    ws.onopen = () => {};
    ws.onmessage = (ev) => {
      let data: any;
      try {
        data = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
      } catch {
        return;
      }
      if (data && data.type === 'session_started') started = true;
      this.handle(data, ws);
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.sessionId = null;
      if (!this.wantOpen) return;
      if (!started && status === 'connecting') {
        // Closed before a chat could start: wrong key, wrong agent id, or the
        // agent belongs to another account. Retrying won't help.
        this.fail('The chat could not connect. Check the public key and agent id.');
        return;
      }
      if (this.reconnect && this.retries < MAX_RETRIES) {
        this.retries += 1;
        this.setStatus('reconnecting');
        const wait = Math.min(1000 * 2 ** (this.retries - 1), 15000);
        this.retryTimer = setTimeout(() => this.open('reconnecting'), wait);
      } else {
        this.fail('The connection was lost.');
      }
    };
  }

  private handle(data: any, ws: InstanceType<WebSocketLike>): void {
    switch (data && data.type) {
      case 'connected':
        this.agentName = typeof data.workflow_name === 'string' ? data.workflow_name : undefined;
        ws.send(
          JSON.stringify({
            type: 'start',
            customer_id: this.customer.id,
            customer_name: this.customer.name,
            customer_email: this.customer.email,
            metadata: this.metadata,
            session_vars: this.sessionVars,
          }),
        );
        break;
      case 'session_started':
        this.sessionId = String(data.session_id);
        this.retries = 0;
        this.setStatus('ready');
        this.emit('session', { sessionId: this.sessionId, agentName: this.agentName });
        this.pending.splice(0).forEach((p) => p.resolve(this.sessionId as string));
        break;
      case 'message':
        if (typeof data.content === 'string') {
          this.emit('message', {
            role: data.role === 'user' ? 'user' : 'assistant',
            content: data.content,
            timestamp: typeof data.timestamp === 'string' ? data.timestamp : new Date().toISOString(),
          });
        }
        break;
      case 'typing_start':
        this.emit('typing', true);
        break;
      case 'typing_end':
        this.emit('typing', false);
        break;
      case 'session_ended':
        this.emit('ended', { reason: String(data.reason || 'ended') });
        break;
      case 'error': {
        const message = typeof data.message === 'string' ? data.message : 'Something went wrong.';
        this.emit('error', { message });
        // Refused before the chat started (no credits, too many chats).
        if (!this.sessionId && this.pending.length) {
          this.wantOpen = false;
          this.fail(message);
          ws.close();
        }
        break;
      }
    }
  }

  private fail(message: string): void {
    this.wantOpen = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.setStatus('failed');
    const err = new DotcloneChatError(message);
    this.pending.splice(0).forEach((p) => p.reject(err));
  }

  /** Send the visitor's message. Call connect() first (and wait for it). */
  send(text: string): void {
    const content = typeof text === 'string' ? text.trim() : '';
    if (!content) return;
    if (!this.ws || this.ws.readyState !== OPEN || this.status !== 'ready') {
      throw new DotcloneChatError('The chat is not connected yet. Wait for connect() first.');
    }
    this.ws.send(JSON.stringify({ type: 'message', content }));
  }

  /** End the chat (the agent's summary and your webhooks run), then disconnect. */
  end(reason = 'user_ended'): void {
    const ws = this.ws;
    this.wantOpen = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (ws && ws.readyState === OPEN && this.sessionId) {
      ws.send(JSON.stringify({ type: 'end', reason }));
      setTimeout(() => ws.close(1000), 1500);
    } else if (ws) {
      ws.close(1000);
    }
    this.ws = null;
    this.sessionId = null;
    this.setStatus('ended');
  }

  /** Disconnect without sending "end" (the server still ends the chat). */
  close(): void {
    this.wantOpen = false;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const ws = this.ws;
    this.ws = null;
    this.sessionId = null;
    ws?.close(1000);
    this.setStatus('idle');
    this.pending.splice(0).forEach((p) => p.reject(new DotcloneChatError('The chat was closed.')));
  }
}
