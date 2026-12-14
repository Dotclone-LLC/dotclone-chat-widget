// npm install @dotclone/chat-widget
import { useEffect } from 'react';
import { mountChat } from '@dotclone/chat-widget';

export function SupportChat({ user }: { user?: { id: string; name: string; email: string } }) {
  useEffect(() => {
    const chat = mountChat({
      publicKey: 'pk_live_your_public_key',
      agentId: 'your_agent_id',
      title: 'Chat with us',
      color: '#825415',
      customer: user, // optional: shows who is chatting in your Dotclone chat log
    });
    return () => chat.remove();
  }, [user?.id]);
  return null;
}
