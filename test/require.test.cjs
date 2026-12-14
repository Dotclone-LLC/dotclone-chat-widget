const { test } = require('node:test');
const assert = require('node:assert/strict');

test('works with require()', () => {
  const w = require('@dotclone/chat-widget');
  assert.equal(typeof w.ChatClient, 'function');
  assert.equal(typeof w.mountChat, 'function');
  assert.equal(w.TAG_NAME, 'dotclone-chat');
});
