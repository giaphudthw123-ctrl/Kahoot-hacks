import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { Bridge } from '../src/bridge/server.mjs';

const origin = `chrome-extension://${'a'.repeat(32)}`;
async function client(bridge, auth) {
  const ws = new WebSocket(`ws://127.0.0.1:${bridge.port}/bridge`, { origin });
  await once(ws, 'open');
  const message = once(ws, 'message'); ws.send(JSON.stringify({ type: 'auth', ...auth }));
  return { ws, response: JSON.parse((await message)[0].toString()) };
}
test('AC-12: reject regular website Origin before authentication', async t => {
  const bridge = await new Bridge({ port: 0 }).listen(); t.after(() => bridge.close());
  const ws = new WebSocket(`ws://127.0.0.1:${bridge.port}/bridge`, { origin: 'https://kahoot.it' });
  ws.on('error', () => {});
  const response = await new Promise(resolve => ws.once('unexpected-response', (_req, res) => { resolve(res.statusCode); ws.terminate(); }));
  assert.equal(response, 403); assert.equal(bridge.connected, false);
});

test('AC-12: one-time pairing pins origin/token and allows reconnect', async t => {
  let saved;
  const bridge = await new Bridge({ port: 0, savePairing: async p => { saved = p; } }).listen(); t.after(() => bridge.close());
  const code = bridge.code;
  const first = await client(bridge, { code });
  assert.equal(first.response.type, 'authenticated'); assert.equal(saved.origin, origin);
  assert.equal(saved.token, first.response.token); assert.equal(bridge.codeExpires, 0);
  first.ws.close(); await once(first.ws, 'close');
  const second = await client(bridge, { token: saved.token });
  assert.equal(second.response.type, 'authenticated'); assert.equal(second.response.token, undefined);
});

test('AC-12: invalid token closes without becoming connected', async t => {
  const bridge = await new Bridge({ port: 0 }).listen(); t.after(() => bridge.close());
  const ws = new WebSocket(`ws://127.0.0.1:${bridge.port}/bridge`, { origin });
  await once(ws, 'open'); const closed = once(ws, 'close');
  ws.send(JSON.stringify({ type: 'auth', token: 'wrong' }));
  assert.equal((await closed)[0], 1008); assert.equal(bridge.connected, false);
});

test('AC-07/12: RPC accepts matching reply; abort sends cancel and releases pending entry', async t => {
  const bridge = await new Bridge({ port: 0 }).listen(); t.after(() => bridge.close());
  const { ws } = await client(bridge, { code: bridge.code });
  let next = once(ws, 'message'); const result = bridge.request('inspect');
  const req = JSON.parse((await next)[0].toString());
  ws.send(JSON.stringify({ type: 'response', id: req.id, ok: true, value: { ready: true } }));
  assert.deepEqual(await result, { ready: true }); assert.equal(bridge.pending.size, 0);
  const abort = new AbortController(); next = once(ws, 'message');
  const cancelled = bridge.request('search', {}, { signal: abort.signal });
  await next;
  next = once(ws, 'message'); abort.abort();
  await assert.rejects(cancelled, /cancelled/);
  assert.equal(JSON.parse((await next)[0].toString()).type, 'cancel');
  assert.equal(bridge.pending.size, 0);
});
