// <dotclone-chat> : a chat window for a Dotclone agent, usable in plain HTML,
// React, Vue, Angular, Svelte... It only connects when the visitor opens it,
// so page views alone never start a chat.

import { ChatClient, Customer, DotcloneChatError, checkPublicKey } from './client';

export const TAG_NAME = 'dotclone-chat';

const ATTRS = [
  'public-key', 'agent-id', 'base-url', 'chat-title', 'subtitle', 'color', 'position', 'mode',
  'placeholder', 'welcome-message', 'logo-url', 'open', 'popup-message', 'popup-delay', 'powered-by',
] as const;

export interface DotcloneChatElement extends HTMLElement {
  /** Who is chatting (set before the chat opens). */
  customer: Customer;
  /** Extra details saved with the chat. */
  metadata: Record<string, unknown>;
  /** Starting values for the agent's session variables. */
  sessionVars: Record<string, unknown>;
  /** The underlying client, once the chat has been opened. */
  readonly client: ChatClient | null;
  open(): void;
  close(): void;
  toggle(): void;
  /** End the chat; the next open starts a new one. */
  endChat(): void;
}

const ICON_CHAT =
  '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.9 2 11.7c0 2.4 1.1 4.6 3 6.2L4 22l4.6-2.3c1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z"/></svg>';
const ICON_CLOSE =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>';
const ICON_SEND =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>';

function safeColor(c: string | null): string {
  const v = (c || '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) || /^(rgb|hsl)a?\([\d\s.,%]+\)$/i.test(v) ? v : '#825415';
}

function safeUrl(u: string | null): string {
  const v = (u || '').trim();
  return /^https:\/\//i.test(v) || /^\//.test(v) ? v : '';
}

const STYLES = `
:host { all: initial; --dc-color: #825415; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; font-size: 14px; line-height: 1.5; color: #1a1a1a; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
.root { position: fixed; bottom: 20px; right: 20px; z-index: 2147483000; display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
.root.left { right: auto; left: 20px; align-items: flex-start; }
.bubble { width: 60px; height: 60px; border-radius: 50%; border: 0; cursor: pointer; background: var(--dc-color); color: #fff; display: grid; place-items: center; box-shadow: 0 4px 24px rgba(0,0,0,.18); transition: transform .15s; }
.bubble:hover { transform: scale(1.06); }
.bubble:focus-visible, button:focus-visible, textarea:focus-visible { outline: 3px solid color-mix(in srgb, var(--dc-color) 45%, #fff); outline-offset: 2px; }
.popup { max-width: 240px; background: #fff; border-radius: 12px; padding: 10px 14px; box-shadow: 0 4px 24px rgba(0,0,0,.15); cursor: pointer; font-size: 14px; }
.panel { width: 370px; height: 560px; max-height: calc(100vh - 110px); background: #fff; border-radius: 16px; box-shadow: 0 8px 32px rgba(0,0,0,.18); display: flex; flex-direction: column; overflow: hidden; }
.panel[hidden], .bubble[hidden], .popup[hidden] { display: none; }
header { background: var(--dc-color); color: #fff; padding: 14px 16px; display: flex; align-items: center; gap: 10px; }
header img { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; background: rgba(255,255,255,.2); }
.titles { flex: 1; min-width: 0; }
.title { font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.subtitle { font-size: 12px; opacity: .85; }
.close { background: transparent; border: 0; color: #fff; cursor: pointer; padding: 6px; border-radius: 8px; display: grid; place-items: center; }
.close:hover { background: rgba(255,255,255,.15); }
.log { flex: 1; overflow-y: auto; padding: 16px; background: #f7f7f8; display: flex; flex-direction: column; gap: 10px; }
.msg { max-width: 82%; padding: 9px 13px; border-radius: 16px; white-space: pre-wrap; overflow-wrap: anywhere; }
.msg.assistant { align-self: flex-start; background: #fff; border: 1px solid #e5e5e5; border-bottom-left-radius: 4px; }
.msg.user { align-self: flex-end; background: var(--dc-color); color: #fff; border-bottom-right-radius: 4px; }
.note { align-self: center; font-size: 11px; color: #888; text-transform: uppercase; letter-spacing: .04em; padding: 4px 0; }
.typing { align-self: flex-start; background: #fff; border: 1px solid #e5e5e5; border-radius: 16px; padding: 12px 14px; display: flex; gap: 4px; }
.typing span { width: 6px; height: 6px; border-radius: 50%; background: #999; animation: dc-b 1.2s infinite; }
.typing span:nth-child(2) { animation-delay: .15s; } .typing span:nth-child(3) { animation-delay: .3s; }
@keyframes dc-b { 0%, 60%, 100% { opacity: .3; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .typing span { animation: none; } .bubble { transition: none; } }
.status { font-size: 12px; text-align: center; color: #666; padding: 6px 12px; background: #fff8e6; border-top: 1px solid #f1e2b8; }
.status.err { background: #fdecec; border-color: #f3c5c5; color: #9b1c1c; }
.status[hidden] { display: none; }
form { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid #e5e5e5; background: #fff; align-items: flex-end; }
textarea { flex: 1; resize: none; border: 1px solid #ddd; border-radius: 20px; padding: 9px 14px; font: inherit; line-height: 20px; color: inherit; height: 40px; max-height: 120px; min-height: 40px; overflow-y: hidden; background: #fff; }
.send { width: 40px; height: 40px; flex: none; border-radius: 50%; border: 0; background: var(--dc-color); color: #fff; cursor: pointer; display: grid; place-items: center; }
.send:disabled { opacity: .45; cursor: default; }
.powered { text-align: center; font-size: 11px; color: #999; padding: 0 0 8px; background: #fff; }
.powered a { color: inherit; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
:host([mode="inline"]) { display: block; height: 100%; }
:host([mode="inline"]) .root { position: static; height: 100%; display: block; }
:host([mode="inline"]) .panel { width: 100%; height: 100%; max-height: none; box-shadow: none; border: 1px solid #e5e5e5; }
:host([mode="inline"]) .bubble, :host([mode="inline"]) .close, :host([mode="inline"]) .popup { display: none; }
@media (max-width: 480px) {
  :host(:not([mode="inline"])) .root.opened { inset: 0; gap: 0; }
  :host(:not([mode="inline"])) .root.opened .panel { width: 100vw; height: 100%; max-height: none; border-radius: 0; }
  :host(:not([mode="inline"])) .root.opened .bubble { display: none; }
}
`;

let ElementClass: (new () => DotcloneChatElement) | undefined;

/** Registers <dotclone-chat> (safe to call more than once, and on a server: it does nothing there). */
export function defineDotcloneChat(tagName: string = TAG_NAME): void {
  if (typeof window === 'undefined' || typeof customElements === 'undefined') return;
  if (customElements.get(tagName)) return;
  customElements.define(tagName, getElementClass());
}

export function getElementClass(): new () => DotcloneChatElement {
  if (ElementClass) return ElementClass;

  class Chat extends HTMLElement implements DotcloneChatElement {
    static get observedAttributes(): string[] {
      return [...ATTRS];
    }

    customer: Customer = {};
    metadata: Record<string, unknown> = {};
    sessionVars: Record<string, unknown> = {};
    private _client: ChatClient | null = null;
    private els!: {
      root: HTMLElement; bubble: HTMLButtonElement; panel: HTMLElement; popup: HTMLElement;
      title: HTMLElement; subtitle: HTMLElement; logo: HTMLImageElement; log: HTMLElement;
      status: HTMLElement; form: HTMLFormElement; input: HTMLTextAreaElement; send: HTMLButtonElement;
      powered: HTMLElement; live: HTMLElement;
    };
    private typingEl: HTMLElement | null = null;
    private busy = false;
    private popupTimer: ReturnType<typeof setTimeout> | null = null;
    private welcomeShown = false;
    private sessions = 0;
    private offs: (() => void)[] = [];

    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>${STYLES}</style>
<div class="root" part="root">
  <div class="popup" part="popup" hidden></div>
  <section class="panel" part="panel" role="dialog" aria-label="Chat" hidden>
    <header part="header">
      <img alt="" hidden>
      <div class="titles"><div class="title"></div><div class="subtitle"></div></div>
      <button class="close" type="button" aria-label="Close chat">${ICON_CLOSE}</button>
    </header>
    <div class="log" part="messages" role="log" aria-live="polite"></div>
    <div class="status" role="status" hidden></div>
    <form part="composer">
      <label class="sr" for="dc-input">Message</label>
      <textarea id="dc-input" rows="1" maxlength="4000"></textarea>
      <button class="send" type="submit" aria-label="Send message">${ICON_SEND}</button>
    </form>
    <div class="powered">Powered by <a href="https://dotclone.com" target="_blank" rel="noopener">Dotclone</a></div>
  </section>
  <button class="bubble" part="button" type="button" aria-label="Open chat" aria-expanded="false">${ICON_CHAT}</button>
</div>`;
      const q = <T extends Element>(s: string) => root.querySelector(s) as unknown as T;
      this.els = {
        root: q('.root'), bubble: q('.bubble'), panel: q('.panel'), popup: q('.popup'),
        title: q('.title'), subtitle: q('.subtitle'), logo: q('header img'), log: q('.log'),
        status: q('.status'), form: q('form'), input: q('textarea'), send: q('.send'),
        powered: q('.powered'), live: q('.log'),
      };
      this.els.bubble.addEventListener('click', () => this.toggle());
      this.els.popup.addEventListener('click', () => this.open());
      q<HTMLButtonElement>('.close').addEventListener('click', () => this.close());
      this.els.form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.submit();
      });
      this.els.input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          this.submit();
        }
      });
      this.els.input.addEventListener('input', () => this.autosize());
      this.els.panel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.getAttribute('mode') !== 'inline') {
          this.close();
          this.els.bubble.focus();
        }
      });
    }

    get client(): ChatClient | null {
      return this._client;
    }

    connectedCallback(): void {
      this.render();
      if (this.isInline() || this.hasAttribute('open')) this.open();
      const popup = this.getAttribute('popup-message');
      if (popup && !this.isInline()) {
        const delay = Math.max(0, Number(this.getAttribute('popup-delay') ?? 5)) * 1000;
        this.popupTimer = setTimeout(() => {
          if (this.els.panel.hidden) {
            this.els.popup.textContent = popup;
            this.els.popup.hidden = false;
          }
        }, delay);
      }
    }

    disconnectedCallback(): void {
      if (this.popupTimer) clearTimeout(this.popupTimer);
      this.teardown();
    }

    attributeChangedCallback(name: string, oldV: string | null, newV: string | null): void {
      if (oldV === newV || !this.els) return;
      if (name === 'public-key' || name === 'agent-id' || name === 'base-url') {
        this.teardown();
        if (!this.els.panel.hidden) this.ensureClient();
      }
      if (name === 'open' && this.isConnected) {
        if (newV === null) this.close();
        else this.open();
      }
      this.render();
    }

    private isInline(): boolean {
      return this.getAttribute('mode') === 'inline';
    }

    private render(): void {
      this.style.setProperty('--dc-color', safeColor(this.getAttribute('color')));
      this.els.root.classList.toggle('left', this.getAttribute('position') === 'bottom-left');
      this.els.title.textContent = this.getAttribute('chat-title') || this._client?.agentName || 'Chat with us';
      this.els.subtitle.textContent = this.getAttribute('subtitle') || '';
      this.els.subtitle.hidden = !this.getAttribute('subtitle');
      this.els.input.placeholder = this.getAttribute('placeholder') || 'Type a message…';
      const logo = safeUrl(this.getAttribute('logo-url'));
      this.els.logo.hidden = !logo;
      if (logo) this.els.logo.src = logo;
      this.els.powered.hidden = this.getAttribute('powered-by') === 'false';
      this.els.send.disabled = this.busy;
    }

    open(): void {
      if (this.popupTimer) clearTimeout(this.popupTimer);
      this.els.popup.hidden = true;
      this.els.panel.hidden = false;
      this.els.root.classList.add('opened');
      this.els.bubble.setAttribute('aria-expanded', 'true');
      this.els.bubble.setAttribute('aria-label', 'Close chat');
      const welcome = this.getAttribute('welcome-message');
      if (welcome && !this.welcomeShown) {
        this.welcomeShown = true;
        this.addMessage('assistant', welcome);
      }
      this.ensureClient();
      if (!this.isInline()) setTimeout(() => this.els.input.focus(), 0);
      this.dispatchEvent(new CustomEvent('dotclone:open', { bubbles: true, composed: true }));
    }

    close(): void {
      if (this.isInline()) return;
      this.els.panel.hidden = true;
      this.els.root.classList.remove('opened');
      this.els.bubble.setAttribute('aria-expanded', 'false');
      this.els.bubble.setAttribute('aria-label', 'Open chat');
      this.dispatchEvent(new CustomEvent('dotclone:close', { bubbles: true, composed: true }));
    }

    toggle(): void {
      if (this.els.panel.hidden) this.open();
      else this.close();
    }

    endChat(): void {
      this._client?.end();
      this.teardown();
    }

    private teardown(): void {
      this.offs.splice(0).forEach((f) => f());
      this._client?.close();
      this._client = null;
      this.setTyping(false);
      this.busy = false;
    }

    private ensureClient(): void {
      if (this._client) return;
      let client: ChatClient;
      try {
        client = new ChatClient({
          publicKey: checkPublicKey(this.getAttribute('public-key')),
          agentId: this.getAttribute('agent-id') || '',
          baseUrl: this.getAttribute('base-url') || undefined,
          customer: this.customer,
          metadata: {
            source: 'web_widget',
            url: typeof location !== 'undefined' ? location.href : undefined,
            ...this.metadata,
          },
          sessionVars: this.sessionVars,
        });
      } catch (e) {
        const msg = e instanceof DotcloneChatError ? e.message : String(e);
        console.error('[Dotclone] ' + msg);
        this.showStatus('This chat is not set up correctly.', true);
        return;
      }
      this._client = client;
      this.offs.push(
        client.on('message', (m) => {
          this.setTyping(false);
          this.busy = false;
          this.addMessage('assistant', m.content);
          this.render();
          this.dispatchEvent(new CustomEvent('dotclone:message', { detail: m, bubbles: true, composed: true }));
        }),
        client.on('typing', (t) => this.setTyping(t)),
        client.on('error', ({ message }) => {
          this.busy = false;
          this.setTyping(false);
          this.showStatus(message, true);
          this.render();
          this.dispatchEvent(new CustomEvent('dotclone:error', { detail: { message }, bubbles: true, composed: true }));
        }),
        client.on('status', (s) => {
          if (s === 'connecting') this.showStatus('Connecting…', false);
          else if (s === 'reconnecting') this.showStatus('Connection lost. Reconnecting…', false);
          else if (s === 'ready') this.showStatus('', false);
          else if (s === 'failed' && this.els.status.hidden) this.showStatus("Sorry, the chat isn't available right now.", true);
          this.render();
        }),
        client.on('session', () => {
          // After a dropped connection the server starts a fresh chat and the
          // agent does not remember the earlier messages: say so.
          if (this.sessions++ > 0) this.addNote('New conversation');
          this.render();
        }),
      );
      client.connect().catch(() => {
        /* shown through the status event */
      });
    }

    private async submit(): Promise<void> {
      const text = this.els.input.value.trim();
      if (!text || this.busy) return;
      this.ensureClient();
      const client = this._client;
      if (!client) return;
      this.busy = true;
      this.render();
      try {
        if (client.status !== 'ready') {
          if (client.status === 'failed' || client.status === 'ended' || client.status === 'idle') {
            this.teardown();
            this.ensureClient();
          }
          await this._client?.connect();
        }
        this._client?.send(text);
        this.addMessage('user', text);
        this.els.input.value = '';
        this.autosize();
        this.showStatus('', false);
      } catch (e) {
        this.busy = false;
        this.showStatus(e instanceof Error ? e.message : String(e), true);
      }
      this.render();
    }

    private addMessage(role: 'assistant' | 'user', text: string): void {
      const div = document.createElement('div');
      div.className = `msg ${role}`;
      div.setAttribute('part', `message ${role}`);
      div.textContent = text; // never HTML: the text comes from visitors and the AI
      if (this.typingEl) this.els.log.insertBefore(div, this.typingEl);
      else this.els.log.appendChild(div);
      this.els.log.scrollTop = this.els.log.scrollHeight;
    }

    private addNote(text: string): void {
      const div = document.createElement('div');
      div.className = 'note';
      div.textContent = text;
      if (this.typingEl) this.els.log.insertBefore(div, this.typingEl);
      else this.els.log.appendChild(div);
    }

    private setTyping(on: boolean): void {
      if (on && !this.typingEl) {
        const t = document.createElement('div');
        t.className = 'typing';
        t.setAttribute('aria-label', 'Typing');
        t.innerHTML = '<span></span><span></span><span></span>';
        this.typingEl = t;
        this.els.log.appendChild(t);
        this.els.log.scrollTop = this.els.log.scrollHeight;
      } else if (!on && this.typingEl) {
        this.typingEl.remove();
        this.typingEl = null;
      }
    }

    private showStatus(text: string, isError: boolean): void {
      this.els.status.textContent = text;
      this.els.status.hidden = !text;
      this.els.status.classList.toggle('err', isError);
    }

    private autosize(): void {
      const i = this.els.input;
      i.style.height = 'auto';
      i.style.height = Math.max(40, Math.min(i.scrollHeight + 2, 120)) + 'px';
      i.style.overflowY = i.scrollHeight > 120 ? 'auto' : 'hidden';
    }
  }

  ElementClass = Chat;
  return Chat;
}

declare global {
  interface HTMLElementTagNameMap {
    'dotclone-chat': DotcloneChatElement;
  }
}
