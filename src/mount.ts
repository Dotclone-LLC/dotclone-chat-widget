import type { Customer } from './client';
import { defineDotcloneChat, TAG_NAME, type ChatLabels, type DotcloneChatElement } from './element';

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
  /** "chat call" (default: calls show when you turn them on in Dotclone), "chat" or "call". */
  channels?: 'chat call' | 'chat' | 'call';
  /** "light" (default), "dark" or "auto" (follows the visitor's device). */
  theme?: 'light' | 'dark' | 'auto';
  /** Font family, e.g. "Inter, sans-serif" (the font must be loaded by your page). */
  font?: string;
  /** Corner roundness of the chat window, e.g. 16 or "8px". */
  radius?: number | string;
  /** Size of the round button, e.g. 60. */
  buttonSize?: number | string;
  /** Text next to the button icon, e.g. "Chat with us". */
  buttonText?: string;
  /** "chat", "phone" or an https:// image address. */
  buttonIcon?: string;
  /** Chat window size, e.g. 400 and 600, or "90vh". */
  width?: number | string;
  height?: number | string;
  /** Distance from the corner of the screen, e.g. 24. */
  offsetX?: number | string;
  offsetY?: number | string;
  /** Your own wording or translation for the built-in texts. */
  labels?: Partial<ChatLabels>;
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
  if (options.labels) el.labels = options.labels;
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
  set('channels', options.channels);
  set('theme', options.theme);
  set('font', options.font);
  set('radius', options.radius);
  set('button-size', options.buttonSize);
  set('button-text', options.buttonText);
  set('button-icon', options.buttonIcon);
  set('width', options.width);
  set('height', options.height);
  set('offset-x', options.offsetX);
  set('offset-y', options.offsetY);
  set('open', options.open);
  (options.target || document.body).appendChild(el);
  return el;
}
