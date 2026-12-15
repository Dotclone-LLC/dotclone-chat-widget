// The one-file version for any website:
//
// <script src="https://cdn.jsdelivr.net/npm/@dotclone/chat-widget@0/dist/dotclone-chat.min.js"
//   data-public-key="pk_live_..." data-agent-id="123" data-title="Chat with us" data-color="#825415"></script>
//
// It reads the same data-* settings as Dotclone's older chat-widget.js, so a
// site can switch by changing only the address. Without data-public-key it just
// registers <dotclone-chat> for you to place yourself.

import { defineDotcloneChat } from './element';
import { mountChat } from './mount';
import * as api from './index';

declare global {
  interface Window {
    Dotclone?: typeof api;
    DotcloneChat?: ReturnType<typeof mountChat>;
  }
}

const script = (document.currentScript || document.getElementById('dotclone-chat-widget')) as HTMLScriptElement | null;
window.Dotclone = api;
defineDotcloneChat();

const d = script ? script.dataset : undefined;
if (d && d.publicKey) {
  const start = () => {
    try {
      window.DotcloneChat = mountChat({
        publicKey: d.publicKey as string,
        agentId: d.agentId || '',
        title: d.title,
        subtitle: d.subtitle,
        color: d.color,
        position: d.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
        placeholder: d.placeholder,
        welcomeMessage: d.welcomeMessage,
        logoUrl: d.logoUrl,
        open: d.autoOpen === 'true',
        popupMessage: d.showPopup === 'false' ? undefined : d.popupMessage,
        popupDelay: d.popupDelay ? Number(d.popupDelay) : undefined,
        baseUrl: d.baseUrl,
        customer: { id: d.customerId, name: d.customerName, email: d.customerEmail },
        channels: (d.channels as 'chat call' | 'chat' | 'call' | undefined) || undefined,
        theme: (d.theme as 'light' | 'dark' | 'auto' | undefined) || undefined,
        font: d.font,
        radius: d.radius,
        buttonSize: d.buttonSize,
        buttonText: d.buttonText,
        buttonIcon: d.buttonIcon,
        width: d.width,
        height: d.height,
        offsetX: d.offsetX,
        offsetY: d.offsetY,
      });
    } catch (e) {
      console.error('[Dotclone] ' + (e instanceof Error ? e.message : String(e)));
    }
  };
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
}
