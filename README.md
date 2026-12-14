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

Attributes: `public-key`, `agent-id`, `chat-title`, `subtitle`, `color`, `position`, `placeholder`, `welcome-message`, `logo-url`, `open`, `popup-message`, `popup-delay`, `powered-by="false"`, and `mode="inline"`. With `mode="inline"` the chat fills its parent instead of floating in the corner.

Set `element.customer = { id, name, email }` before the chat opens to say who is chatting.

The tag sends these events: `dotclone:open`, `dotclone:close`, `dotclone:message` (with `detail` = the agent's message) and `dotclone:error`.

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
