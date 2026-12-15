# Changelog

## 0.2.0 (2026-12-15)

- **"Call me" tab:** visitors leave their number and the agent calls them. It appears when you turn on the website call button for the agent in Dotclone. The visitor agrees to the call first, and the person who answers presses 1 (or types a code sent by SMS, if you choose that).
- `CallClient` (`getConfig`, `requestCall`, `verifyCode`, `getStatus`, `watch`) for your own call form, and the `dotclone:call` event.
- `channels` attribute: `chat call` (default), `chat` or `call`.
- Styling: `theme` (light, dark, auto), `font`, `radius`, `button-size`, `button-text`, `button-icon`, `width`, `height`, `offset-x`, `offset-y`; CSS variables (`--dotclone-color`, ...); `::part()` names on every piece.
- `labels` to reword or translate the built-in texts.
- `showChat()` and `showCall()`.

## 0.1.0 (2026-12-14)

First release.

- `<dotclone-chat>` tag for any website or framework (React, Vue, Angular, Svelte, plain HTML).
- One-file script that reads the same `data-*` settings as Dotclone's older `chat-widget.js`.
- `ChatClient` for building your own chat window.
- `mountChat()` helper.
- Connects only when the visitor opens the chat. Refuses secret `sk_` keys.
