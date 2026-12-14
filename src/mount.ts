import type { Customer } from './client';
import { defineDotcloneChat, TAG_NAME, type DotcloneChatElement } from './element';

export interface MountOptions {
  /** Public key, pk_live_... (never the secret sk_ key). */
  publicKey: string;
  /** The agent's id from the Dotclone dashboard. */
  agentId: string | number;
  /** Header text. Default: the agent's name. */
  title?: string;
  subtitle?: string;
  /** Main color, e.g. "#825415". */
  color?: string;
  position?: 'bottom-right' | 'bottom-left';
  placeholder?: string;
  /** Shown as the agent's first message when the chat opens (your agent's own greeting also arrives). */
  welcomeMessage?: string;
  logoUrl?: string;
  /** Open the chat at once. */
  open?: boolean;
  /** A small note next to the button after a few seconds, e.g. "Questions? Ask us!" */
  popupMessage?: string;
  popupDelay?: number;
  /** "inline" fills `target` instead of floating in the corner. */
  mode?: 'floating' | 'inline';
  /** Where to put it. Default: document.body. */
  target?: HTMLElement;
  customer?: Customer;
  metadata?: Record<string, unknown>;
  sessionVars?: Record<string, unknown>;
  baseUrl?: string;
  /** Hide "Powered by Dotclone". */
  hidePoweredBy?: boolean;
}

/** Adds the chat to the page and returns the element (call .remove() to take it away). */
export function mountChat(options: MountOptions): DotcloneChatElement {
  if (typeof document === 'undefined') throw new Error('mountChat() runs in the browser only.');
  defineDotcloneChat();
  const el = document.createElement(TAG_NAME) as DotcloneChatElement;
  const set = (name: string, v: unknown) => {
    if (v !== undefined && v !== null && v !== false && v !== '') el.setAttribute(name, v === true ? '' : String(v));
  };
  el.customer = options.customer || {};
  el.metadata = options.metadata || {};
  el.sessionVars = options.sessionVars || {};
  set('public-key', options.publicKey);
  set('agent-id', options.agentId);
  set('chat-title', options.title);
  set('subtitle', options.subtitle);
  set('color', options.color);
  set('position', options.position);
  set('placeholder', options.placeholder);
  set('welcome-message', options.welcomeMessage);
  set('logo-url', options.logoUrl);
  set('popup-message', options.popupMessage);
  set('popup-delay', options.popupDelay);
  set('mode', options.mode === 'inline' ? 'inline' : undefined);
  set('base-url', options.baseUrl);
  if (options.hidePoweredBy) el.setAttribute('powered-by', 'false');
  set('open', options.open);
  (options.target || document.body).appendChild(el);
  return el;
}
