// "Call me": a visitor leaves their number and the agent calls them.
// The owner turns it on for the agent in Dotclone. The visitor must agree to
// the call (the consent text comes from the owner's settings), and the person
// who answers presses 1 (or first types a code sent by SMS), so nobody can make
// the agent call someone else's number.

import { DEFAULT_BASE_URL, DotcloneChatError, checkPublicKey } from './client';

export interface CallCountry {
  /** ISO country code, e.g. "US". */
  code: string;
  /** e.g. "+1". */
  dialCode: string;
}

export interface CallConfig {
  /** False when the owner has not turned on calls for this agent. */
  enabled: boolean;
  /** "press_1": the call starts at once and asks the person to press 1. "sms_code": a code is sent first. */
  verification?: 'press_1' | 'sms_code';
  /** Show this next to the checkbox, word for word. It's what the visitor agrees to. */
  consentText?: string;
  countries?: CallCountry[];
  /** False outside the owner's calling hours. */
  openNow?: boolean;
  hours?: { start: string; end: string; timezone: string; days: number[] } | null;
}

/**
 * code_sent: waiting for the SMS code. calling: the phone is ringing (press 1 to talk).
 * connected: talking to the agent. ended: the call finished.
 * not_confirmed: nobody pressed 1. failed: no answer, busy or not placed. expired: code too old.
 */
export type CallStatus =
  | 'code_sent' | 'calling' | 'connected' | 'ended' | 'not_confirmed' | 'failed' | 'expired';

export interface CallRequest {
  requestId: string;
  status: CallStatus;
}

export interface CallClientOptions {
  publicKey: string;
  agentId: string | number;
  /** Same server as the chat: default wss://api.dotclone.com (https is used for these requests). */
  baseUrl?: string;
  /** fetch to use, if there is no global one. */
  fetch?: typeof fetch;
}

/** Why a call request was refused. `code` is stable; `message` can be shown to the visitor. */
export class DotcloneCallError extends DotcloneChatError {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'DotcloneCallError';
    this.code = code;
    this.status = status;
  }
}

const FINAL: CallStatus[] = ['connected', 'ended', 'not_confirmed', 'failed', 'expired'];

export function httpBase(baseUrl?: string): string {
  const b = (baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  return b.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
}

export class CallClient {
  private publicKey: string;
  private agentId: string;
  private base: string;
  private fetchFn: typeof fetch;

  constructor(options: CallClientOptions) {
    this.publicKey = checkPublicKey(options.publicKey);
    this.agentId = String(options.agentId ?? '').trim();
    if (!this.agentId) throw new DotcloneChatError('Missing agentId: use the agent id from your Dotclone dashboard.');
    this.base = httpBase(options.baseUrl);
    const f = options.fetch || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined);
    if (!f) throw new DotcloneChatError('No fetch available: pass options.fetch.');
    this.fetchFn = f;
  }

  /** Whether calls are on for this agent, and what to show. */
  async getConfig(): Promise<CallConfig> {
    const q = new URLSearchParams({ public_key: this.publicKey, agent_id: this.agentId });
    const data = await this.req('GET', `/api/v1/widget/config/?${q}`);
    const c = (data.call || {}) as Record<string, any>;
    if (!c.enabled) return { enabled: false };
    return {
      enabled: true,
      verification: c.verification === 'sms_code' ? 'sms_code' : 'press_1',
      consentText: String(c.consent_text || ''),
      countries: (Array.isArray(c.countries) ? c.countries : []).map((x: any) => ({
        code: String(x.code), dialCode: String(x.dial_code),
      })),
      openNow: c.open_now !== false,
      hours: c.hours || null,
    };
  }

  /**
   * Ask for a call. `consent` must be true: only send it after the visitor ticked
   * a box next to the consent text from getConfig().
   * `phone` can be a full number (+254712345678) or a local one with `country` ("KE").
   */
  async requestCall(input: { phone: string; country?: string; consent: boolean; pageUrl?: string }): Promise<CallRequest> {
    const data = await this.req('POST', '/api/v1/widget/call/', {
      public_key: this.publicKey,
      agent_id: this.agentId,
      phone: input.phone,
      country: input.country || '',
      consent: input.consent === true,
      page_url: input.pageUrl ?? (typeof location !== 'undefined' ? location.href : ''),
    });
    return { requestId: String(data.request_id), status: data.status as CallStatus };
  }

  /** With SMS codes: the code the visitor received. On success the phone rings. */
  async verifyCode(requestId: string, code: string): Promise<CallRequest> {
    const data = await this.req('POST', `/api/v1/widget/call/${encodeURIComponent(requestId)}/verify/`, {
      public_key: this.publicKey,
      code,
    });
    return { requestId: String(data.request_id), status: data.status as CallStatus };
  }

  async getStatus(requestId: string): Promise<CallStatus> {
    const q = new URLSearchParams({ public_key: this.publicKey });
    const data = await this.req('GET', `/api/v1/widget/call/${encodeURIComponent(requestId)}/?${q}`);
    return data.status as CallStatus;
  }

  /**
   * Checks the status every few seconds and calls onStatus when it changes,
   * until the call is connected or over (or `stop()` is called). Gives up after 5 minutes.
   */
  watch(requestId: string, onStatus: (s: CallStatus) => void, intervalMs = 3000): () => void {
    let stopped = false;
    let last: CallStatus | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const until = Date.now() + 5 * 60_000;
    const tick = async () => {
      if (stopped) return;
      try {
        const s = await this.getStatus(requestId);
        if (stopped) return;
        if (s !== last) {
          last = s;
          onStatus(s);
        }
        if (FINAL.includes(s)) return;
      } catch {
        /* try again */
      }
      if (Date.now() < until && !stopped) timer = setTimeout(tick, intervalMs);
    };
    timer = setTimeout(tick, intervalMs);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }

  private async req(method: 'GET' | 'POST', path: string, body?: unknown): Promise<any> {
    let res: Response;
    try {
      res = await this.fetchFn(this.base + path, {
        method,
        credentials: 'omit',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new DotcloneCallError('Could not reach the server. Check your connection and try again.', 'NETWORK', 0);
    }
    let data: any = {};
    try {
      data = await res.json();
    } catch {
      /* not json */
    }
    if (!res.ok) {
      const msg = typeof data?.error === 'string' && data.error ? data.error : 'Something went wrong. Please try again.';
      throw new DotcloneCallError(msg, String(data?.error_code || 'HTTP_' + res.status), res.status);
    }
    return data;
  }
}
