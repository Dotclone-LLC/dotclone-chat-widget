<!-- npm install @dotclone/chat-widget -->
<script setup>
import { defineDotcloneChat } from '@dotclone/chat-widget';
defineDotcloneChat();
</script>

<template>
  <!-- In vite.config: vue({ template: { compilerOptions: { isCustomElement: (t) => t === 'dotclone-chat' } } }) -->
  <dotclone-chat public-key="pk_live_your_public_key" agent-id="your_agent_id" chat-title="Chat with us" color="#825415" />
</template>
