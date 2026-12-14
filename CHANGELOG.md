# Changelog

## 0.1.0 (2026-12-14)

First release.

- `<dotclone-chat>` tag for any website or framework (React, Vue, Angular, Svelte, plain HTML).
- One-file script that reads the same `data-*` settings as Dotclone's older `chat-widget.js`.
- `ChatClient` for building your own chat window.
- `mountChat()` helper.
- Connects only when the visitor opens the chat. Refuses secret `sk_` keys.
