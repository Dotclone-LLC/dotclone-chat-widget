import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChatClient, DotcloneChatError, VERSION, checkPublicKey, mountChat, defineDotcloneChat } from '../dist/index.js';

const KEY = 'pk_live_testtesttest';
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// A fake WebSocket that speaks like the Dotclone chat server.
function fakeServer({ refuse = false, acceptThenClose = false, startError = null, greeting = 'Hi! How can I help?' } = {}) {
  const sockets = [];
  class FakeWS {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.sent = [];
      this.onopen = this.onmessage = this.onclose = this.onerror = null;
      sockets.push(this);
      setTimeout(() => {
        if (refuse) return this._close(1006);
        this.readyState = 1;
        this.onopen?.({});
        if (acceptThenClose) return this._close(4003);
        this._push({ type: 'connected', workflow_id: '7', workflow_name: 'Shop bot' });
      });
    }
    _push(obj) { this.onmessage?.({ data: JSON.stringify(obj) }); }
    _close(code = 1006) { this.readyState = 3; this.onclose?.({ code }); }
    send(data) {
      const msg = JSON.parse(data);
      this.sent.push(msg);
      setTimeout(() => {
        if (msg.type === 'start') {
          if (startError) return this._push({ type: 'error', message: startError });
          this._push({ type: 'session_started', session_id: `chat_${sockets.length}`, created_at: 'x' });
          if (greeting) this._push({ type: 'message', role: 'assistant', content: greeting, timestamp: 't0' });
        } else if (msg.type === 'message') {
          this._push({ type: 'typing_start' });
          this._push({ type: 'typing_end' });
          this._push({ type: 'message', role: 'assistant', content: `echo: ${msg.content}`, timestamp: 't1' });
        } else if (msg.type === 'end') {
          this._push({ type: 'session_ended', session_id: 'x', reason: msg.reason });
        }
      });
    }
    close() { if (this.readyState !== 3) this._close(1000); }
  }
  return { FakeWS, sockets };
}

test('version is set at build time', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+/);
});

test('refuses secret keys and bad options', () => {
  assert.throws(() => checkPublicKey('sk_live_abc'), /SECRET key/);
  assert.throws(() => new ChatClient({ publicKey: 'sk_live_abc', agentId: 1 }), DotcloneChatError);
  assert.throws(() => new ChatClient({ publicKey: '', agentId: 1 }), /required/);
  assert.throws(() => new ChatClient({ publicKey: 'abc', agentId: 1 }), /pk_live_/);
  assert.throws(() => new ChatClient({ publicKey: KEY, agentId: '' }), /agentId/);
  assert.throws(() => new ChatClient({ publicKey: KEY, agentId: 1, baseUrl: 'https://x' }), /wss:/);
});

test('builds the right URL, encoded', () => {
  const c = new ChatClient({ publicKey: KEY, agentId: 'a b/c', baseUrl: 'ws://127.0.0.1:8001/' });
  assert.equal(c.url, 'ws://127.0.0.1:8001/ws/chat/a%20b%2Fc/?public_key=pk_live_testtesttest');
  assert.equal(new ChatClient({ publicKey: KEY, agentId: 5 }).url.startsWith('wss://api.dotclone.com/ws/chat/5/'), true);
});

test('connects, starts a chat with the visitor details, gets the greeting, sends and receives', async () => {
  const { FakeWS, sockets } = fakeServer();
  const c = new ChatClient({
    publicKey: KEY, agentId: 7, WebSocket: FakeWS,
    customer: { id: 'u1', name: 'Ann', email: 'ann@example.test' }, metadata: { plan: 'pro' }, sessionVars: { lang: 'en' },
  });
  const got = [], typing = [], statuses = [];
  c.on('message', (m) => got.push(m.content));
  c.on('typing', (t) => typing.push(t));
  c.on('status', (s) => statuses.push(s));
  const id = await c.connect();
  assert.equal(id, 'chat_1');
  assert.equal(c.agentName, 'Shop bot');
  const start = sockets[0].sent[0];
  assert.deepEqual(start, { type: 'start', customer_id: 'u1', customer_name: 'Ann', customer_email: 'ann@example.test', metadata: { plan: 'pro' }, session_vars: { lang: 'en' } });
  await tick(5);
  c.send('  Do you ship to Kenya?  ');
  await tick(5);
  assert.deepEqual(sockets[0].sent[1], { type: 'message', content: 'Do you ship to Kenya?' });
  assert.deepEqual(got, ['Hi! How can I help?', 'echo: Do you ship to Kenya?']);
  assert.deepEqual(typing, [true, false]);
  assert.deepEqual(statuses, ['connecting', 'ready']);
  c.send('   '); // empty: ignored
  assert.equal(sockets[0].sent.length, 2);
  c.close();
});

test('connect() twice shares one connection', async () => {
  const { FakeWS, sockets } = fakeServer();
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  const [a, b] = await Promise.all([c.connect(), c.connect()]);
  assert.equal(a, b);
  assert.equal(sockets.length, 1);
  assert.equal(await c.connect(), a);
  c.close();
});

test('a refused connection (wrong key or agent) fails without retrying', async () => {
  const { FakeWS, sockets } = fakeServer({ refuse: true });
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  await assert.rejects(c.connect(), /Check the public key and agent id/);
  await tick(30);
  assert.equal(sockets.length, 1);
  assert.equal(c.status, 'failed');
});

test('a server that accepts and then closes before any chat also fails at once', async () => {
  const { FakeWS, sockets } = fakeServer({ acceptThenClose: true });
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  await assert.rejects(c.connect(), /Check the public key and agent id/);
  await tick(30);
  assert.equal(sockets.length, 1);
});

test('server refusal at start (no credits, too many chats) rejects with its message', async () => {
  const { FakeWS } = fakeServer({ startError: "Sorry, this chat isn't available right now." });
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  const errors = [];
  c.on('error', (e) => errors.push(e.message));
  await assert.rejects(c.connect(), /isn't available/);
  assert.equal(errors.length, 1);
  assert.equal(c.status, 'failed');
});

test('send before connect throws', () => {
  const { FakeWS } = fakeServer();
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  assert.throws(() => c.send('hi'), /not connected/);
});

test('reconnects with a new chat after the connection drops', async () => {
  const { FakeWS, sockets } = fakeServer();
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  const sessions = [];
  c.on('session', (s) => sessions.push(s.sessionId));
  await c.connect();
  sockets[0]._close(1006);
  assert.equal(c.status, 'reconnecting');
  await tick(1100);
  assert.equal(c.status, 'ready');
  assert.deepEqual(sessions, ['chat_1', 'chat_2']);
  c.close();
});

test('reconnect: false gives up at once', async () => {
  const { FakeWS, sockets } = fakeServer();
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS, reconnect: false });
  await c.connect();
  sockets[0]._close(1006);
  assert.equal(c.status, 'failed');
});

test('end() sends end, then closes; no reconnect afterwards', async () => {
  const { FakeWS, sockets } = fakeServer();
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  await c.connect();
  c.end();
  assert.deepEqual(sockets[0].sent.at(-1), { type: 'end', reason: 'user_ended' });
  assert.equal(c.status, 'ended');
  await tick(1600);
  assert.equal(sockets[0].readyState, 3);
  assert.equal(sockets.length, 1);
});

test('ignores junk frames and owner-only messages', async () => {
  const { FakeWS, sockets } = fakeServer({ greeting: null });
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  const got = [];
  c.on('message', (m) => got.push(m));
  await c.connect();
  sockets[0].onmessage({ data: 'not json' });
  sockets[0]._push({ type: 'variables_updated', variables: { secret: 1 } });
  sockets[0]._push({ type: 'message', role: 'assistant', content: { html: '<b>' } });
  assert.equal(got.length, 0);
  c.close();
});

test('a listener that throws does not break the chat', async () => {
  const { FakeWS } = fakeServer();
  const c = new ChatClient({ publicKey: KEY, agentId: 7, WebSocket: FakeWS });
  const off = c.on('message', () => { throw new Error('boom'); });
  const logged = [];
  const orig = console.error;
  console.error = (...a) => logged.push(a);
  const ok = [];
  c.on('message', (m) => ok.push(m.content));
  await c.connect();
  await tick(5);
  assert.deepEqual(ok, ['Hi! How can I help?']);
  off();
  c.close();
  console.error = orig;
  assert.equal(logged.length, 1);
});

test('the browser parts do nothing on a server (safe for Next.js / Nuxt)', () => {
  assert.doesNotThrow(() => defineDotcloneChat());
  assert.throws(() => mountChat({ publicKey: KEY, agentId: 1 }), /browser only/);
});
