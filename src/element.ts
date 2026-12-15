// <dotclone-chat> : a chat window for a Dotclone agent, usable in plain HTML,
// React, Vue, Angular, Svelte... It only connects when the visitor opens it,
// so page views alone never start a chat.
//
// With "Call me" turned on for the agent (in Dotclone), it also shows a tab
// where visitors leave their number and the agent calls them.
//
// Styling: attributes (color, theme, font, radius, ...), CSS variables
// (--dotclone-color, --dotclone-radius, ...) and ::part() names on every piece.

import { CallClient, CallConfig, CallStatus, DotcloneCallError } from './call';
import { ChatClient, Customer, DotcloneChatError, checkPublicKey } from './client';

export const TAG_NAME = 'dotclone-chat';

const ATTRS = [
  'public-key', 'agent-id', 'base-url', 'chat-title', 'subtitle', 'color', 'position', 'mode',
  'placeholder', 'welcome-message', 'logo-url', 'open', 'popup-message', 'popup-delay', 'powered-by',
  'channels', 'theme', 'font', 'radius', 'button-size', 'width', 'height', 'offset-x', 'offset-y',
  'button-text', 'button-icon',
] as const;

/** Every text the widget shows by itself. Set `element.labels` to translate or reword any of them. */
export interface ChatLabels {
  chatTab: string;
  callTab: string;
  placeholder: string;
  send: string;
  openChat: string;
  closeChat: string;
  connecting: string;
  reconnecting: string;
  unavailable: string;
  notSetUp: string;
  newConversation: string;
  callIntro: string;
  country: string;
  phone: string;
  callButton: string;
  consentRequired: string;
  codeIntro: string;
  code: string;
  codeButton: string;
  calling: string;
  callingAfterCode: string;
  connected: string;
  ended: string;
  notConfirmed: string;
  failed: string;
  expired: string;
  closed: string;
  hours: string;
  startOver: string;
  callsUnavailable: string;
  loading: string;
  errInvalidNumber: string;
  errCountry: string;
  errTooMany: string;
  errWrongCode: string;
  errNetwork: string;
}

export const DEFAULT_LABELS: ChatLabels = {
  chatTab: 'Chat',
  callTab: 'Call me',
  placeholder: 'Type a message…',
  send: 'Send message',
  openChat: 'Open chat',
  closeChat: 'Close chat',
  connecting: 'Connecting…',
  reconnecting: 'Connection lost. Reconnecting…',
  unavailable: "Sorry, the chat isn't available right now.",
  notSetUp: 'This chat is not set up correctly.',
  newConversation: 'New conversation',
  callIntro: "Leave your number and we'll call you right away.",
  country: 'Country',
  phone: 'Your phone number',
  callButton: 'Call me',
  consentRequired: 'Please tick the box first.',
  codeIntro: 'We sent a 6-digit code to {phone}. Type it here to get the call.',
  code: 'Code',
  codeButton: 'Confirm',
  calling: 'Calling you now… Answer and press 1 to talk with us.',
  callingAfterCode: 'Calling you now…',
  connected: "You're connected. Enjoy the call!",
  ended: 'The call has ended. Thank you!',
  notConfirmed: 'The call ended because no key was pressed.',
  failed: "We couldn't reach you. Check the number and try again.",
  expired: 'The code has expired. Please start over.',
  closed: "We're closed right now.",
  hours: 'Call hours: {start}–{end} ({timezone})',
  startOver: 'Start over',
  callsUnavailable: "Calls aren't available right now.",
  loading: 'Loading…',
  errInvalidNumber: 'Please enter a full phone number.',
  errCountry: "We can't call numbers in this country.",
  errTooMany: 'Too many requests. Please try again later.',
  errWrongCode: 'That code is not right. Please check it and try again.',
  errNetwork: 'Could not reach the server. Check your connection and try again.',
};

export interface DotcloneChatElement extends HTMLElement {
  /** Who is chatting (set before the chat opens). */
  customer: Customer;
  /** Extra details saved with the chat. */
  metadata: Record<string, unknown>;
  /** Starting values for the agent's session variables. */
  sessionVars: Record<string, unknown>;
  /** Your own wording or translation for any built-in text. */
  labels: Partial<ChatLabels>;
  /** The underlying chat client, once the chat has been opened. */
  readonly client: ChatClient | null;
  open(): void;
  close(): void;
  toggle(): void;
  /** End the chat; the next open starts a new one. */
  endChat(): void;
  /** Open on the chat tab. */
  showChat(): void;
  /** Open on the "Call me" tab (when calls are on for the agent). */
  showCall(): void;
}

const ICON_CHAT =
  '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.9 2 11.7c0 2.4 1.1 4.6 3 6.2L4 22l4.6-2.3c1.1.3 2.2.5 3.4.5 5.5 0 10-3.9 10-8.6S17.5 3 12 3z"/></svg>';
const ICON_PHONE =
  '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>';
const ICON_CLOSE =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>';
const ICON_SEND =
  '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>';

function safeColor(c: string | null): string {
  const v = (c || '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) || /^(rgb|hsl)a?\([\d\s.,%/]+\)$/i.test(v) ? v : '';
}

function safeUrl(u: string | null): string {
  const v = (u || '').trim();
  return /^https:\/\//i.test(v) || /^\/(?!\/)/.test(v) ? v : '';
}

/** "12", "12px", "1.5rem", "80%", "70vh" -> a CSS length; anything else -> "". */
function safeLength(v: string | null): string {
  const s = (v || '').trim();
  if (/^\d{1,4}(\.\d{1,3})?$/.test(s)) return s + 'px';
  return /^\d{1,4}(\.\d{1,3})?(px|rem|em|%|vh|vw|dvh)$/.test(s) ? s : '';
}

function safeFont(v: string | null): string {
  const s = (v || '').trim();
  return /^[\w\s,'"-]{1,120}$/.test(s) ? s : '';
}

function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (m: string, k: string) => values[k] ?? m);
}

function countryName(code: string): string {
  try {
    const lang = typeof navigator !== 'undefined' ? navigator.language : 'en';
    return new Intl.DisplayNames([lang, 'en'], { type: 'region' }).of(code) || code;
  } catch {
    return code;
  }
}

const STYLES = `
:host {
  all: initial;
  --c: var(--dotclone-color, #825415);
  --on: var(--dotclone-on-color, #fff);
  --bg: var(--dotclone-bg, #fff);
  --log: var(--dotclone-log-bg, #f7f7f8);
  --text: var(--dotclone-text, #1a1a1a);
  --muted: var(--dotclone-muted, #666);
  --border: var(--dotclone-border, #e5e5e5);
  --abg: var(--dotclone-assistant-bg, var(--bg));
  --atext: var(--dotclone-assistant-text, var(--text));
  --ubg: var(--dotclone-user-bg, var(--c));
  --utext: var(--dotclone-user-text, var(--on));
  --hbg: var(--dotclone-header-bg, var(--c));
  --htext: var(--dotclone-header-text, var(--on));
  --radius: var(--dotclone-radius, 16px);
  --mradius: var(--dotclone-message-radius, 16px);
  --iradius: var(--dotclone-input-radius, 20px);
  --bsize: var(--dotclone-button-size, 60px);
  --w: var(--dotclone-width, 370px);
  --h: var(--dotclone-height, 560px);
  --x: var(--dotclone-offset-x, 20px);
  --y: var(--dotclone-offset-y, 20px);
  --shadow: var(--dotclone-shadow, 0 8px 32px rgba(0,0,0,.18));
  font-family: var(--dotclone-font, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif);
  font-size: var(--dotclone-font-size, 14px); line-height: 1.5; color: var(--text);
}
:host([theme="dark"]) {
  --bg: var(--dotclone-bg, #1f2023); --log: var(--dotclone-log-bg, #151618); --text: var(--dotclone-text, #ececec);
  --muted: var(--dotclone-muted, #a5a5a5); --border: var(--dotclone-border, #34363b); --abg: var(--dotclone-assistant-bg, #2a2c31);
}
@media (prefers-color-scheme: dark) {
  :host([theme="auto"]) {
    --bg: var(--dotclone-bg, #1f2023); --log: var(--dotclone-log-bg, #151618); --text: var(--dotclone-text, #ececec);
    --muted: var(--dotclone-muted, #a5a5a5); --border: var(--dotclone-border, #34363b); --abg: var(--dotclone-assistant-bg, #2a2c31);
  }
}
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.root { position: fixed; bottom: var(--y); right: var(--x); z-index: var(--dotclone-z-index, 2147483000); display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
.root.left { right: auto; left: var(--x); align-items: flex-start; }
.bubble { min-width: var(--bsize); height: var(--bsize); border-radius: calc(var(--bsize) / 2); border: 0; cursor: pointer; background: var(--c); color: var(--on); display: inline-flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 24px rgba(0,0,0,.18); transition: transform .15s; font: inherit; font-weight: 600; padding: 0; }
.bubble.pill { padding: 0 22px 0 18px; }
.bubble img { width: 60%; height: 60%; object-fit: contain; }
.bubble.pill img { width: 26px; height: 26px; }
.bubble:hover { transform: scale(1.05); }
button:focus-visible, textarea:focus-visible, input:focus-visible, select:focus-visible { outline: 3px solid color-mix(in srgb, var(--c) 45%, #fff); outline-offset: 2px; }
.popup { max-width: 240px; background: var(--bg); color: var(--text); border-radius: 12px; padding: 10px 14px; box-shadow: 0 4px 24px rgba(0,0,0,.15); cursor: pointer; }
.panel { width: var(--w); height: var(--h); max-height: calc(100vh - 110px); max-width: calc(100vw - 2 * var(--x)); background: var(--bg); border-radius: var(--radius); box-shadow: var(--shadow); display: flex; flex-direction: column; overflow: hidden; }
header { background: var(--hbg); color: var(--htext); padding: 14px 16px; display: flex; align-items: center; gap: 10px; }
header img { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; background: rgba(255,255,255,.2); }
.titles { flex: 1; min-width: 0; }
.title { font-weight: 600; font-size: 1.07em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.subtitle { font-size: .86em; opacity: .85; }
.close { background: transparent; border: 0; color: inherit; cursor: pointer; padding: 6px; border-radius: 8px; display: grid; place-items: center; }
.close:hover { background: rgba(255,255,255,.15); }
.tabs { display: flex; background: var(--bg); border-bottom: 1px solid var(--border); }
.tab { flex: 1; border: 0; background: transparent; color: var(--muted); font: inherit; font-weight: 600; padding: 10px 8px; cursor: pointer; border-bottom: 2px solid transparent; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.tab svg { width: 16px; height: 16px; }
.tab[aria-selected="true"] { color: var(--c); border-bottom-color: var(--c); }
.chatview, .callview { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.log { flex: 1; overflow-y: auto; padding: 16px; background: var(--log); display: flex; flex-direction: column; gap: 10px; }
.msg { max-width: 82%; padding: 9px 13px; border-radius: var(--mradius); white-space: pre-wrap; overflow-wrap: anywhere; }
.msg.assistant { align-self: flex-start; background: var(--abg); color: var(--atext); border: 1px solid var(--border); border-bottom-left-radius: 4px; }
.msg.user { align-self: flex-end; background: var(--ubg); color: var(--utext); border-bottom-right-radius: 4px; }
.note { align-self: center; font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; padding: 4px 0; }
.typing { align-self: flex-start; background: var(--abg); border: 1px solid var(--border); border-radius: var(--mradius); padding: 12px 14px; display: flex; gap: 4px; }
.typing span { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: dc-b 1.2s infinite; }
.typing span:nth-child(2) { animation-delay: .15s; } .typing span:nth-child(3) { animation-delay: .3s; }
@keyframes dc-b { 0%, 60%, 100% { opacity: .3; transform: translateY(0); } 30% { opacity: 1; transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .typing span { animation: none; } .bubble { transition: none; } }
.status { font-size: 12px; text-align: center; color: #6b5300; padding: 6px 12px; background: #fff8e6; border-top: 1px solid #f1e2b8; }
.status.err { background: #fdecec; border-color: #f3c5c5; color: #9b1c1c; }
.composer { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--border); background: var(--bg); align-items: flex-end; }
textarea { flex: 1; resize: none; border: 1px solid var(--border); border-radius: var(--iradius); padding: 9px 14px; font: inherit; line-height: 20px; color: var(--text); height: 40px; max-height: 120px; min-height: 40px; overflow-y: hidden; background: var(--bg); }
.send { width: 40px; height: 40px; flex: none; border-radius: 50%; border: 0; background: var(--c); color: var(--on); cursor: pointer; display: grid; place-items: center; }
.send:disabled { opacity: .45; cursor: default; }
.callview { overflow-y: auto; padding: 18px 16px; gap: 12px; background: var(--bg); }
.callview p { margin: 0; }
.cform { display: flex; flex-direction: column; gap: 12px; }
.lbl { font-size: 12px; font-weight: 600; color: var(--muted); margin-bottom: -6px; }
.phonerow { display: flex; gap: 8px; }
select, input[type="tel"], input.code { font: inherit; color: var(--text); background: var(--bg); border: 1px solid var(--border); border-radius: 10px; height: 42px; padding: 0 10px; min-width: 0; }
select { width: 104px; flex: none; }
input[type="tel"], input.code { flex: 1; width: 100%; }
input.code { letter-spacing: .3em; font-size: 1.2em; text-align: center; }
.consent { display: flex; gap: 10px; align-items: flex-start; font-size: 12.5px; color: var(--text); cursor: pointer; }
.consent input { margin: 2px 0 0; width: 18px; height: 18px; flex: none; accent-color: var(--c); }
.primary { height: 44px; border: 0; border-radius: 22px; background: var(--c); color: var(--on); font: inherit; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
.primary:disabled { opacity: .5; cursor: default; }
.secondary { height: 40px; border: 1px solid var(--border); border-radius: 20px; background: transparent; color: var(--text); font: inherit; cursor: pointer; }
.cmsg { font-size: 13px; color: var(--muted); }
.cmsg.err { color: #c0392b; }
.cresult { display: flex; flex-direction: column; gap: 14px; align-items: center; text-align: center; padding: 24px 8px; }
.cresult .big { width: 56px; height: 56px; border-radius: 50%; background: color-mix(in srgb, var(--c) 14%, transparent); color: var(--c); display: grid; place-items: center; }
.cresult .big.ring { animation: dc-ring 1.4s infinite; }
@keyframes dc-ring { 0%, 100% { transform: rotate(0); } 10%, 30% { transform: rotate(-12deg); } 20%, 40% { transform: rotate(12deg); } 50% { transform: rotate(0); } }
@media (prefers-reduced-motion: reduce) { .cresult .big.ring { animation: none; } }
.powered { text-align: center; font-size: 11px; color: #999; padding: 0 0 8px; background: var(--bg); }
.powered a { color: inherit; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
:host([mode="inline"]) { display: block; height: 100%; }
:host([mode="inline"]) .root { position: static; height: 100%; display: block; }
:host([mode="inline"]) .panel { width: 100%; height: 100%; max-height: none; max-width: none; box-shadow: none; border: 1px solid var(--border); }
:host([mode="inline"]) .bubble, :host([mode="inline"]) .close, :host([mode="inline"]) .popup { display: none; }
@media (max-width: 480px) {
  :host(:not([mode="inline"])) .root.opened { inset: 0; gap: 0; }
  :host(:not([mode="inline"])) .root.opened .panel { width: 100vw; max-width: 100vw; height: 100%; max-height: none; border-radius: 0; }
  :host(:not([mode="inline"])) .root.opened .bubble { display: none; }
}
`;

type View = 'chat' | 'call';
type CallStep = 'form' | 'code' | 'result';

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
    private _labels: Partial<ChatLabels> = {};
    private _client: ChatClient | null = null;
    private els!: Record<string, HTMLElement> & {
      root: HTMLElement; bubble: HTMLButtonElement; panel: HTMLElement; popup: HTMLElement;
      title: HTMLElement; subtitle: HTMLElement; logo: HTMLImageElement; log: HTMLElement;
      status: HTMLElement; form: HTMLFormElement; input: HTMLTextAreaElement; send: HTMLButtonElement;
      powered: HTMLElement; close: HTMLButtonElement; tabs: HTMLElement; tabChat: HTMLButtonElement;
      tabCall: HTMLButtonElement; chatView: HTMLElement; callView: HTMLElement;
      cform: HTMLFormElement; cintro: HTMLElement; country: HTMLSelectElement; phone: HTMLInputElement;
      consent: HTMLInputElement; consentText: HTMLElement; callBtn: HTMLButtonElement; cmsg: HTMLElement;
      codeForm: HTMLFormElement; codeIntro: HTMLElement; code: HTMLInputElement; codeBtn: HTMLButtonElement;
      result: HTMLElement; resultIcon: HTMLElement; resultMsg: HTMLElement; again: HTMLButtonElement;
      phoneLbl: HTMLElement; codeLbl: HTMLElement; countryLbl: HTMLElement; inputLbl: HTMLElement;
    };
    private typingEl: HTMLElement | null = null;
    private busy = false;
    private popupTimer: ReturnType<typeof setTimeout> | null = null;
    private welcomeShown = false;
    private sessions = 0;
    private offs: (() => void)[] = [];
    private view: View = 'chat';
    private callClient: CallClient | null = null;
    private callConfig: CallConfig | null = null;
    private configLoading: Promise<void> | null = null;
    private callStep: CallStep = 'form';
    private callRequestId = '';
    private stopWatch: (() => void) | null = null;
    private callBusy = false;

    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>${STYLES}</style>
<div class="root" part="root">
  <div class="popup" part="popup" hidden></div>
  <section class="panel" part="panel" role="dialog" hidden>
    <header part="header">
      <img alt="" part="logo" hidden>
      <div class="titles"><div class="title" part="title"></div><div class="subtitle" part="subtitle"></div></div>
      <button class="close" part="close-button" type="button">${ICON_CLOSE}</button>
    </header>
    <div class="tabs" part="tabs" role="tablist" hidden>
      <button class="tab" part="tab tab-chat" type="button" role="tab" data-view="chat">${ICON_CHAT}<span></span></button>
      <button class="tab" part="tab tab-call" type="button" role="tab" data-view="call">${ICON_PHONE}<span></span></button>
    </div>
    <div class="chatview" part="chat-view" role="tabpanel">
      <div class="log" part="messages" role="log" aria-live="polite"></div>
      <div class="status" part="status" role="status" hidden></div>
      <form class="composer" part="composer">
        <label class="sr" for="dc-input"></label>
        <textarea id="dc-input" part="input" rows="1" maxlength="4000"></textarea>
        <button class="send" part="send-button" type="submit">${ICON_SEND}</button>
      </form>
    </div>
    <div class="callview" part="call-view" role="tabpanel" hidden>
      <form class="cform" part="call-form" novalidate>
        <p class="cintro" part="call-intro"></p>
        <label class="lbl" for="dc-phone"></label>
        <div class="phonerow">
          <label class="sr" for="dc-country"></label>
          <select id="dc-country" part="call-country"></select>
          <input id="dc-phone" part="call-input" type="tel" autocomplete="tel" inputmode="tel" maxlength="30">
        </div>
        <label class="consent" part="consent"><input type="checkbox" part="consent-checkbox"><span part="consent-text"></span></label>
        <button class="primary callbtn" part="call-button" type="submit">${ICON_PHONE}<span></span></button>
      </form>
      <form class="cform codeform" part="code-form" novalidate hidden>
        <p class="codeintro" part="call-intro"></p>
        <label class="lbl" for="dc-code"></label>
        <input id="dc-code" class="code" part="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6">
        <button class="primary codebtn" part="call-button" type="submit"></button>
      </form>
      <div class="cresult" part="call-result" hidden>
        <div class="big" part="call-result-icon">${ICON_PHONE}</div>
        <p class="resultmsg" part="call-result-text" role="status" aria-live="polite"></p>
        <button class="secondary again" part="call-again" type="button"></button>
      </div>
      <div class="cmsg" part="call-message" role="status" aria-live="polite"></div>
    </div>
    <div class="powered" part="powered-by">Powered by <a href="https://dotclone.com" target="_blank" rel="noopener">Dotclone</a></div>
  </section>
  <button class="bubble" part="button" type="button" aria-expanded="false"></button>
</div>`;
      const q = <T extends Element>(s: string) => root.querySelector(s) as unknown as T;
      this.els = {
        root: q('.root'), bubble: q('.bubble'), panel: q('.panel'), popup: q('.popup'),
        title: q('.title'), subtitle: q('.subtitle'), logo: q('header img'), log: q('.log'),
        status: q('.status'), form: q('.composer'), input: q('textarea'), send: q('.send'),
        powered: q('.powered'), close: q('.close'), tabs: q('.tabs'), tabChat: q('.tab[data-view="chat"]'),
        tabCall: q('.tab[data-view="call"]'), chatView: q('.chatview'), callView: q('.callview'),
        cform: q('.cform'), cintro: q('.cintro'), country: q('select'), phone: q('input[type="tel"]'),
        consent: q('.consent input'), consentText: q('.consent span'), callBtn: q('.callbtn'), cmsg: q('.cmsg'),
        codeForm: q('.codeform'), codeIntro: q('.codeintro'), code: q('input.code'), codeBtn: q('.codebtn'),
        result: q('.cresult'), resultIcon: q('.cresult .big'), resultMsg: q('.resultmsg'), again: q('.again'),
        phoneLbl: q('label[for="dc-phone"]'), codeLbl: q('label[for="dc-code"]'),
        countryLbl: q('label[for="dc-country"]'), inputLbl: q('label[for="dc-input"]'),
      };
      this.els.bubble.addEventListener('click', () => this.toggle());
      this.els.popup.addEventListener('click', () => this.open());
      this.els.close.addEventListener('click', () => this.close());
      this.els.tabChat.addEventListener('click', () => this.setView('chat'));
      this.els.tabCall.addEventListener('click', () => this.setView('call'));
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
      this.els.cform.addEventListener('submit', (e) => {
        e.preventDefault();
        this.submitCall();
      });
      this.els.codeForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.submitCode();
      });
      this.els.again.addEventListener('click', () => this.resetCall());
      // The picker is narrow: "KE +254" when closed, "Kenya (+254)" while choosing.
      const names = (long: boolean) => {
        for (const o of Array.from(this.els.country.options)) o.textContent = (long ? o.dataset.long : o.dataset.short) || o.value;
      };
      this.els.country.addEventListener('mousedown', () => names(true));
      this.els.country.addEventListener('change', () => names(false));
      this.els.country.addEventListener('blur', () => names(false));
    }

    get client(): ChatClient | null {
      return this._client;
    }

    get labels(): Partial<ChatLabels> {
      return this._labels;
    }

    set labels(v: Partial<ChatLabels>) {
      this._labels = v && typeof v === 'object' ? { ...v } : {};
      if (this.els) {
        this.render();
        this.renderCall();
      }
    }

    private t(key: keyof ChatLabels): string {
      const v = this._labels[key];
      return typeof v === 'string' && v ? v : DEFAULT_LABELS[key];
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
      this.stopWatch?.();
      this.stopWatch = null;
    }

    attributeChangedCallback(name: string, oldV: string | null, newV: string | null): void {
      if (oldV === newV || !this.els) return;
      if (name === 'public-key' || name === 'agent-id' || name === 'base-url') {
        this.teardown();
        this.callClient = null;
        this.callConfig = null;
        this.configLoading = null;
        if (!this.els.panel.hidden) {
          if (this.view === 'chat' && this.hasChannel('chat')) this.ensureClient();
          this.loadCallConfig();
        }
      }
      if (name === 'channels') this.view = this.hasChannel('chat') ? this.view : 'call';
      if (name === 'open' && this.isConnected) {
        if (newV === null) this.close();
        else this.open();
      }
      this.render();
    }

    private isInline(): boolean {
      return this.getAttribute('mode') === 'inline';
    }

    /** channels="chat call" (default), "chat" or "call". */
    private hasChannel(c: 'chat' | 'call'): boolean {
      const v = (this.getAttribute('channels') || 'chat call').toLowerCase();
      const set = v.split(/[\s,]+/).filter((x) => x === 'chat' || x === 'call');
      return (set.length ? set : ['chat', 'call']).includes(c);
    }

    private callAvailable(): boolean {
      return this.hasChannel('call') && !!this.callConfig?.enabled;
    }

    private render(): void {
      const st = this.style;
      const css = (prop: string, v: string) => (v ? st.setProperty(prop, v) : st.removeProperty(prop));
      css('--dotclone-color', safeColor(this.getAttribute('color')));
      css('--dotclone-font', safeFont(this.getAttribute('font')));
      css('--dotclone-radius', safeLength(this.getAttribute('radius')));
      css('--dotclone-button-size', safeLength(this.getAttribute('button-size')));
      css('--dotclone-width', safeLength(this.getAttribute('width')));
      css('--dotclone-height', safeLength(this.getAttribute('height')));
      css('--dotclone-offset-x', safeLength(this.getAttribute('offset-x')));
      css('--dotclone-offset-y', safeLength(this.getAttribute('offset-y')));

      const e = this.els;
      e.root.classList.toggle('left', this.getAttribute('position') === 'bottom-left');
      e.title.textContent = this.getAttribute('chat-title') || this._client?.agentName || 'Chat with us';
      e.subtitle.textContent = this.getAttribute('subtitle') || '';
      e.subtitle.hidden = !this.getAttribute('subtitle');
      e.panel.setAttribute('aria-label', e.title.textContent || 'Chat');
      e.input.placeholder = this.getAttribute('placeholder') || this.t('placeholder');
      e.inputLbl.textContent = this.t('placeholder');
      e.send.setAttribute('aria-label', this.t('send'));
      e.close.setAttribute('aria-label', this.t('closeChat'));
      const logo = safeUrl(this.getAttribute('logo-url'));
      e.logo.hidden = !logo;
      if (logo) e.logo.src = logo;
      e.powered.hidden = this.getAttribute('powered-by') === 'false';
      e.send.disabled = this.busy;

      // Launcher button: icon (chat, phone or an https image) and optional text.
      const iconAttr = (this.getAttribute('button-icon') || '').trim();
      const callOnly = !this.hasChannel('chat');
      const img = safeUrl(iconAttr);
      const text = this.getAttribute('button-text') || '';
      const icon = img ? '' : iconAttr === 'phone' || (callOnly && iconAttr !== 'chat') ? ICON_PHONE : ICON_CHAT;
      const key = `${img}|${icon.length}|${text}`;
      if (e.bubble.dataset.k !== key) {
        e.bubble.dataset.k = key;
        e.bubble.innerHTML = icon;
        if (img) {
          const i = document.createElement('img');
          i.alt = '';
          i.src = img;
          e.bubble.appendChild(i);
        }
        if (text) {
          const s = document.createElement('span');
          s.setAttribute('part', 'button-text');
          s.textContent = text;
          e.bubble.appendChild(s);
        }
        e.bubble.classList.toggle('pill', !!text);
      }
      e.bubble.setAttribute('aria-label', e.panel.hidden ? (text || this.t('openChat')) : this.t('closeChat'));

      // Tabs: only when both chat and calls are available.
      const both = this.hasChannel('chat') && this.callAvailable();
      e.tabs.hidden = !both;
      (e.tabChat.querySelector('span') as HTMLElement).textContent = this.t('chatTab');
      (e.tabCall.querySelector('span') as HTMLElement).textContent = this.t('callTab');
      const callShown = this.view === 'call' && this.hasChannel('call') && (this.callConfig === null || this.callAvailable());
      const view: View = !this.hasChannel('chat') || callShown ? 'call' : 'chat';
      e.tabChat.setAttribute('aria-selected', String(view === 'chat'));
      e.tabCall.setAttribute('aria-selected', String(view === 'call'));
      e.chatView.hidden = view !== 'chat';
      e.callView.hidden = view !== 'call';
    }

    open(): void {
      if (this.popupTimer) clearTimeout(this.popupTimer);
      this.els.popup.hidden = true;
      this.els.panel.hidden = false;
      this.els.root.classList.add('opened');
      this.els.bubble.setAttribute('aria-expanded', 'true');
      if (this.hasChannel('chat')) {
        const welcome = this.getAttribute('welcome-message');
        if (welcome && !this.welcomeShown) {
          this.welcomeShown = true;
          this.addMessage('assistant', welcome);
        }
      }
      this.loadCallConfig();
      // Opening on the call tab doesn't start a chat (it would count as one);
      // the chat connects when shown, or if calls turn out to be off.
      if (this.hasChannel('chat') && (this.view === 'chat' || (this.callConfig && !this.callAvailable()))) {
        this.ensureClient();
        if (!this.isInline()) setTimeout(() => this.els.input.focus(), 0);
      }
      this.render();
      this.renderCall();
      this.dispatchEvent(new CustomEvent('dotclone:open', { bubbles: true, composed: true }));
    }

    close(): void {
      if (this.isInline()) return;
      this.els.panel.hidden = true;
      this.els.root.classList.remove('opened');
      this.els.bubble.setAttribute('aria-expanded', 'false');
      this.render();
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

    showChat(): void {
      this.view = 'chat';
      if (this.els.panel.hidden) this.open();
      else this.setView('chat');
    }

    showCall(): void {
      this.view = 'call';
      if (this.els.panel.hidden) this.open();
      else this.setView('call');
    }

    private setView(v: View): void {
      this.view = v;
      if (v === 'chat' && this.hasChannel('chat')) {
        this.ensureClient();
        setTimeout(() => this.els.input.focus(), 0);
      }
      this.render();
      this.renderCall();
      if (v === 'call' && this.callAvailable() && this.callStep === 'form') {
        setTimeout(() => this.els.phone.focus(), 0);
      }
    }

    private teardown(): void {
      this.offs.splice(0).forEach((f) => f());
      this._client?.close();
      this._client = null;
      this.setTyping(false);
      this.busy = false;
    }

    // ── Chat ─────────────────────────────────────────────────────────────────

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
        this.showStatus(this.t('notSetUp'), true);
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
          if (s === 'connecting') this.showStatus(this.t('connecting'), false);
          else if (s === 'reconnecting') this.showStatus(this.t('reconnecting'), false);
          else if (s === 'ready') this.showStatus('', false);
          else if (s === 'failed' && this.els.status.hidden) this.showStatus(this.t('unavailable'), true);
          this.render();
        }),
        client.on('session', () => {
          // After a dropped connection the server starts a fresh chat and the
          // agent does not remember the earlier messages: say so.
          if (this.sessions++ > 0) this.addNote(this.t('newConversation'));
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
      div.setAttribute('part', 'note');
      div.textContent = text;
      if (this.typingEl) this.els.log.insertBefore(div, this.typingEl);
      else this.els.log.appendChild(div);
    }

    private setTyping(on: boolean): void {
      if (on && !this.typingEl) {
        const t = document.createElement('div');
        t.className = 'typing';
        t.setAttribute('part', 'typing');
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

    // ── Call me ──────────────────────────────────────────────────────────────

    private getCallClient(): CallClient | null {
      if (this.callClient) return this.callClient;
      try {
        this.callClient = new CallClient({
          publicKey: this.getAttribute('public-key') || '',
          agentId: this.getAttribute('agent-id') || '',
          baseUrl: this.getAttribute('base-url') || undefined,
        });
      } catch {
        return null;
      }
      return this.callClient;
    }

    /** Fetched once, when the panel first opens: never on page views. */
    private loadCallConfig(): void {
      if (!this.hasChannel('call') || this.configLoading) return;
      const cc = this.getCallClient();
      if (!cc) {
        this.callConfig = { enabled: false };
        this.renderCall();
        return;
      }
      this.configLoading = cc
        .getConfig()
        .then((c) => {
          this.callConfig = c;
        })
        .catch(() => {
          this.callConfig = { enabled: false };
          this.configLoading = null; // try again next time the panel opens
        })
        .then(() => {
          if (!this.els.panel.hidden && this.hasChannel('chat') && !this.callAvailable()) this.ensureClient();
          this.render();
          this.renderCall();
        });
    }

    private renderCall(): void {
      const e = this.els;
      e.cintro.textContent = this.t('callIntro');
      e.phoneLbl.textContent = this.t('phone');
      e.countryLbl.textContent = this.t('country');
      e.codeLbl.textContent = this.t('code');
      (e.callBtn.querySelector('span') as HTMLElement).textContent = this.t('callButton');
      e.codeBtn.textContent = this.t('codeButton');
      e.again.textContent = this.t('startOver');
      const cfg = this.callConfig;
      if (!this.hasChannel('call')) return;
      if (!cfg) {
        this.showCallStep('result', this.t('loading'), false, true);
        e.again.hidden = true;
        return;
      }
      if (!cfg.enabled) {
        this.showCallStep('result', this.t('callsUnavailable'), false, true);
        e.again.hidden = true;
        return;
      }
      e.consentText.textContent = cfg.consentText || '';
      const countries = cfg.countries || [];
      if (e.country.options.length !== countries.length) {
        e.country.textContent = '';
        for (const c of countries) {
          const o = document.createElement('option');
          o.value = c.code;
          o.dataset.short = `${c.code} ${c.dialCode}`;
          o.dataset.long = `${countryName(c.code)} (${c.dialCode})`;
          o.textContent = o.dataset.short;
          e.country.appendChild(o);
        }
      }
      e.country.disabled = countries.length < 2;
      if (cfg.openNow === false && this.callStep === 'form') {
        const h = cfg.hours;
        const msg = this.t('closed') + (h ? ' ' + fill(this.t('hours'), { start: h.start, end: h.end, timezone: h.timezone }) : '');
        this.showCallStep('result', msg, false, true);
        e.again.hidden = true;
        return;
      }
      this.showCallStep(this.callStep);
    }

    private showCallStep(step: CallStep, resultText?: string, ringing = false, quiet = false): void {
      const e = this.els;
      e.cform.hidden = step !== 'form';
      e.codeForm.hidden = step !== 'code';
      e.result.hidden = step !== 'result';
      if (step === 'result' && resultText !== undefined) {
        e.resultMsg.textContent = resultText;
        e.resultIcon.classList.toggle('ring', ringing);
        e.resultIcon.hidden = quiet;
        e.again.hidden = false;
      }
      e.callBtn.disabled = this.callBusy;
      e.codeBtn.disabled = this.callBusy;
    }

    private callMessage(text: string, isError = false): void {
      this.els.cmsg.textContent = text;
      this.els.cmsg.classList.toggle('err', isError);
    }

    private errorText(err: unknown): string {
      if (err instanceof DotcloneCallError) {
        const byCode: Record<string, keyof ChatLabels> = {
          INVALID_NUMBER: 'errInvalidNumber', COUNTRY_NOT_ALLOWED: 'errCountry', TOO_MANY: 'errTooMany',
          WRONG_CODE: 'errWrongCode', NETWORK: 'errNetwork', CONSENT_REQUIRED: 'consentRequired',
          CODE_EXPIRED: 'expired', CLOSED: 'closed',
        };
        const k = byCode[err.code];
        return k ? this.t(k) : err.message;
      }
      return err instanceof Error ? err.message : String(err);
    }

    private lastEmitted = '';

    private emitCall(status: CallStatus): void {
      const key = `${this.callRequestId}:${status}`;
      if (key === this.lastEmitted) return;
      this.lastEmitted = key;
      this.dispatchEvent(new CustomEvent('dotclone:call', {
        detail: { status, requestId: this.callRequestId }, bubbles: true, composed: true,
      }));
    }

    private async submitCall(): Promise<void> {
      if (this.callBusy) return;
      const cc = this.getCallClient();
      if (!cc) return;
      const phone = this.els.phone.value.trim();
      if (!/\d{4,}/.test(phone.replace(/\D/g, ''))) {
        this.callMessage(this.t('errInvalidNumber'), true);
        this.els.phone.focus();
        return;
      }
      if (!this.els.consent.checked) {
        this.callMessage(this.t('consentRequired'), true);
        this.els.consent.focus();
        return;
      }
      this.callBusy = true;
      this.callMessage('');
      this.showCallStep('form');
      try {
        const r = await cc.requestCall({ phone, country: this.els.country.value, consent: true });
        this.callRequestId = r.requestId;
        this.emitCall(r.status);
        if (r.status === 'code_sent') {
          this.callStep = 'code';
          this.els.codeIntro.textContent = fill(this.t('codeIntro'), { phone });
          this.els.code.value = '';
          this.showCallStep('code');
          setTimeout(() => this.els.code.focus(), 0);
        } else {
          this.startWatching(this.t('calling'));
        }
      } catch (err) {
        this.callMessage(this.errorText(err), true);
      } finally {
        this.callBusy = false;
        this.showCallStep(this.callStep);
      }
    }

    private async submitCode(): Promise<void> {
      if (this.callBusy) return;
      const cc = this.getCallClient();
      const code = this.els.code.value.replace(/\D/g, '');
      if (!cc || code.length < 4) {
        this.callMessage(this.t('errWrongCode'), true);
        return;
      }
      this.callBusy = true;
      this.callMessage('');
      this.showCallStep('code');
      try {
        const r = await cc.verifyCode(this.callRequestId, code);
        this.emitCall(r.status);
        this.startWatching(this.t('callingAfterCode'));
      } catch (err) {
        this.callMessage(this.errorText(err), true);
        if (err instanceof DotcloneCallError && (err.code === 'CODE_EXPIRED' || err.code === 'NOT_WAITING')) {
          this.callStep = 'result';
          this.showCallStep('result', this.t('expired'));
          this.callMessage('');
        }
      } finally {
        this.callBusy = false;
        this.showCallStep(this.callStep);
      }
    }

    private startWatching(callingText: string): void {
      const cc = this.getCallClient();
      this.callStep = 'result';
      this.showCallStep('result', callingText, true);
      this.els.again.hidden = true;
      this.stopWatch?.();
      if (!cc) return;
      const texts: Partial<Record<CallStatus, keyof ChatLabels>> = {
        connected: 'connected', ended: 'ended', not_confirmed: 'notConfirmed', failed: 'failed', expired: 'expired',
      };
      this.stopWatch = cc.watch(this.callRequestId, (s) => {
        this.emitCall(s);
        const k = texts[s];
        if (!k) return;
        this.showCallStep('result', this.t(k), false);
        this.els.again.hidden = false;
      });
    }

    private resetCall(): void {
      this.stopWatch?.();
      this.stopWatch = null;
      this.callRequestId = '';
      this.callStep = 'form';
      this.els.consent.checked = false;
      this.callMessage('');
      this.renderCall();
      setTimeout(() => this.els.phone.focus(), 0);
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
