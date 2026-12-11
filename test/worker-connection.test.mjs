import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { Bridge } from '../src/bridge/server.mjs';
import { AppController } from '../src/app/controller.mjs';
import { startWorker } from '../extension/worker-runtime.mjs';

const extensionId = 'a'.repeat(32);
class ExtensionSocket extends WebSocket {
  constructor(url) { super(url, { origin: `chrome-extension://${extensionId}` }); }
}
const event = () => {
  const listeners = [];
  return { addListener: fn => listeners.push(fn), emit: (...args) => listeners.forEach(fn => fn(...args)), listeners };
};
function fakeChrome({ local = {}, contentReady = true } = {}) {
  const session = {}, starts = [];
  const state = { attached: 0, injected: 0, phase: 'lobby', contentReady };
  const storage = data => ({ get: async () => ({ ...data }), set: async patch => Object.assign(data, patch) });
  const chrome = {
    runtime: { id: extensionId, getManifest: () => ({ version: '0.1.1' }), onMessage: event() },
    storage: { local: storage(local), session: storage(session) },
    scripting: { executeScript: async () => { state.contentReady = true; state.injected++; } },
    tabs: {
      query: async () => [{ id: 7, url: 'https://kahoot.it/instructions', title: 'Đã vào!' }],
      get: async id => ({ id, url: 'https://kahoot.it/instructions', title: 'Đã vào!' }),
      sendMessage: async (_id, message) => {
        if (!state.contentReady) throw new Error('Receiving end does not exist');
        if (message.type === 'inspect') return { ok: true, value: { phase: state.phase, contentVersion: state.contentVersion ?? '0.1.1' } };
        if (message.type === 'activate') starts.push(message.sessionId);
        return { ok: true, value: null };
      },
      remove: async () => {}, onRemoved: event(), onUpdated: event(),
    },
    debugger: {
      attach: async () => { state.attached++; }, detach: async () => {}, sendCommand: async () => {}, onDetach: event(),
    },
    alarms: { create: async () => {}, onAlarm: event() },
  };
  const send = (type, data = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Worker response timeout')), 5000);
    chrome.runtime.onMessage.listeners[0]({ type, ...data }, { id: extensionId }, result => { clearTimeout(timer); resolve(result); });
  });
  return { chrome, send, local, state, starts };
}
async function waitFor(fn) {
  const end = Date.now() + 5000;
  while (Date.now() < end) { if (await fn()) return; await new Promise(resolve => setTimeout(resolve, 10)); }
  throw new Error('Connection condition timed out');
}

test('0.1.1: real bridge + mocked Chrome worker auto-select, heartbeat, drop/reconnect and resume without another code', { timeout: 15000 }, async t => {
  let pairing;
  const bridge = await new Bridge({ port: 0, savePairing: async p => { pairing = p; } }).listen();
  t.after(() => bridge.close());
  const controller = new AppController(bridge);
  t.after(() => controller.stop());
  let connections = 0, beats = 0;
  bridge.on('connected', () => { connections++; });
  bridge.on('event', e => { if (e.name === 'status') beats++; });
  const mock = fakeChrome({ contentReady: false });
  const worker = startWorker(mock.chrome, ExtensionSocket, {
    bridgeUrl: `ws://127.0.0.1:${bridge.port}/bridge`, heartbeatMs: 40, reconnectDelays: [30, 50],
  });
  t.after(() => worker.dispose());
  await new Promise(resolve => setTimeout(resolve, 20));
  const paired = await mock.send('pair', { code: bridge.code });
  assert.equal(paired.ok, true);
  await waitFor(() => controller.state.selected);
  assert.equal(controller.state.selection.phase, 'lobby');
  assert.equal(controller.state.selection.protocol, 2);
  assert.equal(mock.state.injected, 1);
  assert.equal(mock.local.token, pairing.token);
  await waitFor(() => beats >= 2);
  // No API config, PIN or nickname required when already in a room.
  await controller.start({}, { pin: '', nickname: '' });
  const session = controller.session;
  await waitFor(() => mock.starts.length === 1);
  bridge.client.terminate();
  await waitFor(() => connections === 2 && controller.running && !controller.state.reconnecting && mock.starts.length === 2);
  assert.equal(controller.session, session);
  assert.equal(mock.starts[1], mock.starts[0]);
  assert.equal(controller.state.reconnecting, false);
  for (let i = 0; i < 3; i++) assert.equal((await mock.send('status')).state.connected, true);
  assert.equal(connections, 2, 'checking status must not tear down an existing connection');
  mock.chrome.tabs.onUpdated.emit(7, { status: 'loading' });
  await waitFor(() => controller.state.reconnecting);
  mock.chrome.tabs.onUpdated.emit(7, { status: 'complete' });
  await waitFor(() => controller.running && !controller.state.reconnecting && mock.starts.length === 3);
  assert.equal(mock.starts[2], session, 'reload keeps the same session and its answer history');
  await mock.send('user-stop');
  await waitFor(() => !controller.wantRunning);
  assert.equal(bridge.connected, true, 'Stop only ends play, not app pairing');
});

test('0.1.1: a restarted worker uses its stored token and automatically restores the tab', { timeout: 10000 }, async t => {
  const bridge = await new Bridge({ port: 0 }).listen(); t.after(() => bridge.close());
  const local = {}, first = fakeChrome({ local });
  const options = { bridgeUrl: `ws://127.0.0.1:${bridge.port}/bridge`, heartbeatMs: 50, reconnectDelays: [30] };
  const worker = startWorker(first.chrome, ExtensionSocket, options);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal((await first.send('pair', { code: bridge.code })).ok, true);
  await worker.dispose(); await waitFor(() => !bridge.connected);
  const second = fakeChrome({ local });
  const restarted = startWorker(second.chrome, ExtensionSocket, options); t.after(() => restarted.dispose());
  await waitFor(() => restarted.status().connected && restarted.status().selected);
  assert.equal(restarted.status().tabId, 7);
});

test('0.1.4: API-only worker refuses search RPC without touching browser windows', {timeout:10000},async t=>{
 const bridge=await new Bridge({port:0}).listen();t.after(()=>bridge.close());
 const mock=fakeChrome();const worker=startWorker(mock.chrome,ExtensionSocket,{bridgeUrl:`ws://127.0.0.1:${bridge.port}/bridge`});t.after(()=>worker.dispose());
 await new Promise(resolve=>setTimeout(resolve,20));assert.equal((await mock.send('pair',{code:bridge.code})).ok,true);
 await bridge.request('start',{sessionId:'api-only',pin:'',nickname:'',answerMode:'api'});
 await assert.rejects(bridge.request('search',{sessionId:'api-only',questionId:'q',prompt:'Test?',options:[]}),/google-disabled/);
 assert.equal(worker.status().running,true);
});
test('0.1.6: stale injected Kahoot script is rejected with reload guidance', {timeout:10000},async t=>{
 const bridge=await new Bridge({port:0}).listen();t.after(()=>bridge.close());
 const mock=fakeChrome();mock.state.contentVersion='0.1.0';
 const worker=startWorker(mock.chrome,ExtensionSocket,{bridgeUrl:`ws://127.0.0.1:${bridge.port}/bridge`});t.after(()=>worker.dispose());
 await new Promise(resolve=>setTimeout(resolve,20));await mock.send('pair',{code:bridge.code});
 const selected=await mock.send('select',{tabId:7});assert.equal(selected.ok,false);assert.match(selected.message,/Tải lại tab/);
 assert.equal(worker.status().selected,false);assert.ok(mock.state.injected>0);
});
