import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CallClient, DotcloneCallError, DotcloneChatError } from '../dist/index.js';

const KEY = 'pk_live_testtesttest';
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// A fake fetch that answers like the Dotclone server.
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : undefined });
    const u = new URL(url);
    const handler = routes[`${init.method || 'GET'} ${u.pathname}`];
    if (!handler) return new Response(JSON.stringify({ error: 'nope' }), { status: 404 });
    const [status, body] = await handler(u, calls.at(-1).body, calls.length);
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
  return { fn, calls };
}

test('requests go to the https address of the chat server', async () => {
  for (const [baseUrl, origin] of [[undefined, 'https://api.dotclone.com'], ['wss://api.dotclone.com/', 'https://api.dotclone.com'],
    ['ws://localhost:8000', 'http://localhost:8000'], ['https://x.example', 'https://x.example']]) {
    const { fn, calls } = fakeFetch({ 'GET /api/v1/widget/config/': () => [200, { call: { enabled: false } }] });
    await new CallClient({ publicKey: KEY, agentId: 1, baseUrl, fetch: fn }).getConfig();
    assert.equal(new URL(calls[0].url).origin, origin);
  }
});

test('only a public key and an agent id', () => {
  assert.throws(() => new CallClient({ publicKey: 'sk_live_secret', agentId: 1, fetch: () => {} }), /SECRET key/);
  assert.throws(() => new CallClient({ publicKey: KEY, agentId: '', fetch: () => {} }), DotcloneChatError);
});

test('getConfig', async () => {
  const { fn, calls } = fakeFetch({
    'GET /api/v1/widget/config/': () => [200, { call: {
      enabled: true, verification: 'press_1', consent_text: 'I agree…',
      countries: [{ code: 'KE', dial_code: '+254' }], open_now: true, hours: null } }],
  });
  const c = new CallClient({ publicKey: KEY, agentId: 'a1', fetch: fn });
  assert.deepEqual(await c.getConfig(), {
    enabled: true, verification: 'press_1', consentText: 'I agree…',
    countries: [{ code: 'KE', dialCode: '+254' }], openNow: true, hours: null,
  });
  const u = new URL(calls[0].url);
  assert.equal(u.origin, 'https://api.dotclone.com');
  assert.equal(u.searchParams.get('public_key'), KEY);
  assert.equal(u.searchParams.get('agent_id'), 'a1');
  assert.equal(calls[0].init.credentials, 'omit');
});

test('getConfig when calls are off', async () => {
  const { fn } = fakeFetch({ 'GET /api/v1/widget/config/': () => [200, { call: { enabled: false } }] });
  assert.deepEqual(await new CallClient({ publicKey: KEY, agentId: 1, fetch: fn }).getConfig(), { enabled: false });
});

test('requestCall sends the consent and returns the request', async () => {
  const { fn, calls } = fakeFetch({
    'POST /api/v1/widget/call/': () => [201, { request_id: 'r1', status: 'calling' }],
  });
  const c = new CallClient({ publicKey: KEY, agentId: 7, fetch: fn });
  const r = await c.requestCall({ phone: '0712 345 678', country: 'KE', consent: true, pageUrl: 'https://shop.example/' });
  assert.deepEqual(r, { requestId: 'r1', status: 'calling' });
  assert.deepEqual(calls[0].body, {
    public_key: KEY, agent_id: '7', phone: '0712 345 678', country: 'KE', consent: true,
    page_url: 'https://shop.example/',
  });
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
});

test('refusals become DotcloneCallError with the server code', async () => {
  const { fn } = fakeFetch({
    'POST /api/v1/widget/call/': () => [429, { error: 'Too many requests.', error_code: 'TOO_MANY' }],
  });
  const c = new CallClient({ publicKey: KEY, agentId: 7, fetch: fn });
  await assert.rejects(c.requestCall({ phone: '+1415', consent: true }), (e) => {
    assert.ok(e instanceof DotcloneCallError);
    assert.equal(e.code, 'TOO_MANY');
    assert.equal(e.status, 429);
    assert.equal(e.message, 'Too many requests.');
    return true;
  });
});

test('network errors', async () => {
  const c = new CallClient({ publicKey: KEY, agentId: 7, fetch: async () => { throw new TypeError('offline'); } });
  await assert.rejects(c.getConfig(), (e) => e instanceof DotcloneCallError && e.code === 'NETWORK');
});

test('verifyCode and getStatus', async () => {
  const { fn, calls } = fakeFetch({
    'POST /api/v1/widget/call/r%201/verify/': () => [200, { request_id: 'r 1', status: 'calling' }],
    'GET /api/v1/widget/call/r%201/': () => [200, { request_id: 'r 1', status: 'connected' }],
  });
  const c = new CallClient({ publicKey: KEY, agentId: 7, fetch: fn });
  assert.deepEqual(await c.verifyCode('r 1', '123456'), { requestId: 'r 1', status: 'calling' });
  assert.deepEqual(calls[0].body, { public_key: KEY, code: '123456' });
  assert.equal(await c.getStatus('r 1'), 'connected');
});

test('watch reports changes once and stops when the call is connected', async () => {
  const seq = ['calling', 'calling', 'connected', 'ended'];
  const { fn, calls } = fakeFetch({
    'GET /api/v1/widget/call/r1/': (u, b, n) => [200, { status: seq[Math.min(n - 1, seq.length - 1)] }],
  });
  const c = new CallClient({ publicKey: KEY, agentId: 7, fetch: fn });
  const seen = [];
  c.watch('r1', (s) => seen.push(s), 5);
  await tick(80);
  assert.deepEqual(seen, ['calling', 'connected']);
  assert.equal(calls.length, 3);
});

test('watch can be stopped', async () => {
  const { fn, calls } = fakeFetch({ 'GET /api/v1/widget/call/r1/': () => [200, { status: 'calling' }] });
  const c = new CallClient({ publicKey: KEY, agentId: 7, fetch: fn });
  const stop = c.watch('r1', () => {}, 5);
  await tick(20);
  stop();
  const n = calls.length;
  await tick(30);
  assert.equal(calls.length, n);
});
