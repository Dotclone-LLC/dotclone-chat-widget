// Build your own chat window with the client (works in any framework).
import { ChatClient } from '@dotclone/chat-widget';

const chat = new ChatClient({ publicKey: 'pk_live_your_public_key', agentId: 'your_agent_id' });
chat.on('message', (m) => console.log('Agent:', m.content));
chat.on('typing', (t) => console.log(t ? 'Agent is typing…' : ''));
chat.on('error', (e) => console.warn(e.message));

await chat.connect();          // starts a chat
chat.send('Do you ship to Kenya?');
// later: chat.end();          // ends the chat (summary and webhooks run)
