# Dotclone chat widget

Add your [Dotclone](https://dotclone.com) AI agent as a chat on any website: plain HTML, React, Vue, Angular, Svelte, Next.js or anything else.

- One `<script>` line, or a `<dotclone-chat>` tag, or `mountChat()` from npm.
- Uses your **public** key (`pk_live_...`), which is safe in a web page. It refuses a secret `sk_` key.
- Connects only when a visitor opens the chat, so page views alone never start a chat.
- Its own styles can't be broken by your site's CSS, and messages are always shown as plain text.
- Works on phones (full screen) and can also sit inside your page (`mode="inline"`).
- No dependencies. About 20 KB.

You need:

- **A public key.** In Dotclone, open **API Keys**: each key has a public part starting `pk_live_`.
- **Your agent's id.** It's on the agent's page in Dotclone.

## 1. Any website: one script line

Paste this before `</body>`:

```html
<script
  src="https://cdn.jsdelivr.net/npm/@dotclone/chat-widget@0/dist/dotclone-chat.min.js"
  data-public-key="pk_live_your_public_key"
  data-agent-id="your_agent_id"
  data-title="Chat with us"
  data-color="#825415"></script>
```

Already using Dotclone's older `chat-widget.js`? Change only the `src`. The `data-*` settings are the same.

| Setting | What it does |
| --- | --- |
| `data-public-key` | Required. Your `pk_live_` key. |
| `data-agent-id` | Required. Your agent's id. |
| `data-title` | Header text. Default: your agent's name. |
| `data-subtitle` | Small text under the title. |
| `data-color` | Main color, for example `#825415`. |
| `data-position` | `bottom-right` (default) or `bottom-left`. |
| `data-placeholder` | Text in the empty message box. |
| `data-welcome-message` | Shown first when the chat opens. Your agent's own greeting still arrives after it. |
| `data-logo-url` | An `https://` image for the header. |
| `data-auto-open` | `true` opens the chat when the page loads. |
| `data-popup-message` | A small note by the button, for example "Questions? Ask us!" |
| `data-popup-delay` | Seconds before the note shows (default 5). |
| `data-customer-id`, `data-customer-name`, `data-customer-email` | Who is chatting, if you know. Shown in your chat log. |

The script also sets `window.DotcloneChat` (the chat element: `.open()`, `.close()`, `.endChat()`).

## 2. With npm (React, Vue, Angular, Next.js…)

```bash
npm install @dotclone/chat-widget
```

### React / Next.js

```tsx
import { useEffect } from 'react';
import { mountChat } from '@dotclone/chat-widget';

export function SupportChat() {
  useEffect(() => {
    const chat = mountChat({
      publicKey: 'pk_live_your_public_key',
      agentId: 'your_agent_id',
      title: 'Chat with us',
      color: '#825415',
    });
    return () => chat.remove();
  }, []);
  return null;
}
```

It's safe to import on the server (Next.js, Nuxt). Nothing runs until the browser.

### The `<dotclone-chat>` tag (Vue, Angular, Svelte, plain HTML)

```js
import { defineDotcloneChat } from '@dotclone/chat-widget';
defineDotcloneChat();
```

```html
<dotclone-chat
  public-key="pk_live_your_public_key"
  agent-id="your_agent_id"
  chat-title="Chat with us"
  color="#825415"></dotclone-chat>
```

Attributes: `public-key`, `agent-id`, `chat-title`, `subtitle`, `color`, `position`, `placeholder`, `welcome-message`, `logo-url`, `open`, `popup-message`, `popup-delay`, `powered-by="false"`, `mode="inline"`, `channels`, and the style attributes below. With `mode="inline"` the chat fills its parent instead of floating in the corner.

Set `element.customer = { id, name, email }` before the chat opens to say who is chatting.

The tag sends these events: `dotclone:open`, `dotclone:close`, `dotclone:message` (with `detail` = the agent's message), `dotclone:error` and `dotclone:call` (with `detail.status`, see below).

`element.showChat()` and `element.showCall()` open the window on that tab.

Vue needs to be told it's a custom element: `isCustomElement: (tag) => tag === 'dotclone-chat'`. Angular needs `CUSTOM_ELEMENTS_SCHEMA`.

## 3. Your own chat window

`ChatClient` handles the connection. You draw the window.

```js
import { ChatClient } from '@dotclone/chat-widget';

const chat = new ChatClient({
  publicKey: 'pk_live_your_public_key',
  agentId: 'your_agent_id',
  customer: { name: 'Ann' },
});

chat.on('message', (m) => show(m.content));     // the agent's replies
chat.on('typing', (isTyping) => showDots(isTyping));
chat.on('error', (e) => showError(e.message));  // e.g. "Please wait a moment before sending again."
chat.on('status', (s) => console.log(s));       // connecting, ready, reconnecting, ended, failed

await chat.connect();     // starts a chat
chat.send('Hello!');
chat.end();               // ends it: the summary and your webhooks run
```

If the connection drops, the client reconnects and starts a **new** chat: the agent does not remember the earlier messages. The `session` event tells you when this happens.

## "Call me": the agent calls the visitor

Turn it on for an agent in Dotclone: **agent > Global settings > Website call button**. The widget then shows a **Call me** tab next to the chat. Visitors pick their country, type their number, tick a box to agree to the call, and the agent calls them.

So that nobody can make your agent call someone else's number, the person who answers has to confirm. You choose how in the same settings:

- **Press 1 (default):** the call starts at once. It asks "You asked for a call on our website. Press 1 to talk with us now." If nobody presses 1, the call ends.
- **SMS code:** a 6-digit code is texted to the number first, and the call starts once the visitor types it in the widget. Each code is a paid SMS, from the agent's own number.

Also in those settings: which countries can be called, opening hours, a daily limit, and the consent text. Each request keeps a record of the consent: the exact text, the time, the page and the visitor's internet address. One number can ask 3 times a day, and one internet address 5 times an hour.

Only calls, or only chat:

```html
<dotclone-chat public-key="pk_live_..." agent-id="..." channels="call"></dotclone-chat>  <!-- call only -->
<dotclone-chat public-key="pk_live_..." agent-id="..." channels="chat"></dotclone-chat>  <!-- never show calls -->
```

### Your own call form

```js
import { CallClient } from '@dotclone/chat-widget';

const calls = new CallClient({ publicKey: 'pk_live_your_public_key', agentId: 'your_agent_id' });

const config = await calls.getConfig();
// { enabled, verification: 'press_1' | 'sms_code', consentText, countries: [{ code: 'KE', dialCode: '+254' }], openNow, hours }
// Show config.consentText next to a checkbox, word for word.

const req = await calls.requestCall({ phone: '0712 345 678', country: 'KE', consent: true });
if (req.status === 'code_sent') {
  await calls.verifyCode(req.requestId, codeTheVisitorTyped);
}
const stop = calls.watch(req.requestId, (status) => console.log(status));
// calling -> connected, or failed / not_confirmed
```

Refusals throw `DotcloneCallError` with a `code` (`INVALID_NUMBER`, `COUNTRY_NOT_ALLOWED`, `CLOSED`, `TOO_MANY`, `WRONG_CODE`, ...) and a `message` you can show.

## Styling

**Attributes** (or the same `data-*` names on the script tag, and the same options in `mountChat()`):

| Attribute | Example | |
| --- | --- | --- |
| `color` | `#0e9f6e` | Buttons, header, the visitor's messages |
| `theme` | `dark` | `light` (default), `dark`, or `auto` to follow the visitor's device |
| `font` | `Inter, sans-serif` | Your page must load the font |
| `radius` | `8` | Corner roundness of the window |
| `button-size` | `56` | Size of the round button |
| `button-text` | `Chat with us` | Text next to the icon on the button |
| `button-icon` | `phone` | `chat`, `phone`, or an `https://` image |
| `width`, `height` | `400`, `80vh` | Window size |
| `offset-x`, `offset-y` | `24` | Distance from the corner |
| `position` | `bottom-left` | Or `bottom-right` (default) |

**CSS variables**, set on the tag from your own stylesheet:

```css
dotclone-chat {
  --dotclone-color: #0e9f6e;
  --dotclone-on-color: #fff;          /* text on the main color */
  --dotclone-font: Inter, sans-serif;
  --dotclone-font-size: 15px;
  --dotclone-bg: #fff;                /* window background */
  --dotclone-log-bg: #f7f7f8;         /* behind the messages */
  --dotclone-text: #1a1a1a;
  --dotclone-muted: #666;
  --dotclone-border: #e5e5e5;
  --dotclone-header-bg: #0e9f6e;
  --dotclone-header-text: #fff;
  --dotclone-assistant-bg: #fff;
  --dotclone-assistant-text: #1a1a1a;
  --dotclone-user-bg: #0e9f6e;
  --dotclone-user-text: #fff;
  --dotclone-radius: 16px;            /* window */
  --dotclone-message-radius: 16px;
  --dotclone-input-radius: 20px;
  --dotclone-button-size: 60px;
  --dotclone-width: 370px;
  --dotclone-height: 560px;
  --dotclone-offset-x: 20px;
  --dotclone-offset-y: 20px;
  --dotclone-z-index: 2147483000;
  --dotclone-shadow: 0 8px 32px rgba(0,0,0,.18);
}
```

**Any piece, with `::part()`**:

```css
dotclone-chat::part(header) { background: linear-gradient(90deg, #0e9f6e, #0b7a55); }
dotclone-chat::part(message user) { font-weight: 600; }
dotclone-chat::part(call-button) { text-transform: uppercase; }
```

Parts: `root`, `button`, `button-text`, `popup`, `panel`, `header`, `logo`, `title`, `subtitle`, `close-button`, `tabs`, `tab`, `tab-chat`, `tab-call`, `chat-view`, `messages`, `message` (with `assistant` or `user`), `typing`, `note`, `status`, `composer`, `input`, `send-button`, `call-view`, `call-form`, `call-intro`, `call-country`, `call-input`, `consent`, `consent-checkbox`, `consent-text`, `call-button`, `code-form`, `code-input`, `call-message`, `call-result`, `call-result-icon`, `call-result-text`, `call-again`, `powered-by`.

**Your own words or language** for the built-in texts:

```js
chat.labels = { chatTab: 'Écrire', callTab: 'Être rappelé', callButton: 'Appelez-moi' };
```

All keys are in `DEFAULT_LABELS`. The consent text comes from your Dotclone settings, so write it there in your visitors' language.

For a window that looks nothing like this one, build your own with `ChatClient` and `CallClient`.

## Good to know

- **Limits for website visitors:** 4,000 characters per message, 300 messages per chat, one message a second, and 30 new chats from one internet address every 10 minutes.
- **Billing:** each chat uses your Dotclone credits, like any other chat. With no credits left, visitors see "Sorry, this chat isn't available right now."
- **Chat log:** chats appear in Dotclone with the channel "web", together with the page address they started on.
- **Private data stays private:** visitors never receive your costs or your agent's session variables.

## Server-side code

For your own backend, use a server SDK with your **secret** key:

- Python: `pip install dotclone`
- Node.js: `npm install @dotclone/node`

## License

MIT
