import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { AppController } from '../src/app/controller.mjs';
import { deferred, flush } from './helpers.mjs';

const config = { endpoint: 'https://example.test/v1', model: 'test-model', apiKey: 'test-only-placeholder' };
const player = { pin: '123456', nickname: 'Player' };
class FakeBridge extends EventEmitter {
  connected = true;
  calls = [];
  async request(method, params) { this.calls.push({ method, params }); return { started: true }; }
}
test('AC-07/09: reconnect clears selection, stops session and blocks stale room events', async () => {
  const bridge = new FakeBridge(), controller = new AppController(bridge);
  bridge.emit('connected'); bridge.emit('event', { name: 'selected', value: {} });
  await controller.start(config, player);
  const oldSession = controller.session;
  bridge.emit('connected');
  assert.equal(controller.running, false); assert.equal(controller.state.selected, false);
  await controller.onEvent({ name: 'notice', value: { sessionId: oldSession } });
  assert.equal(controller.state.toast, undefined);
  await assert.rejects(controller.start(config, player), /kết nối tab/);
});
test('AC-07: restart waits for old stop acknowledgement before sending a new start', async () => {
  const bridge = new FakeBridge(), controller = new AppController(bridge), stopped = deferred();
  bridge.emit('event', { name: 'selected', value: {} }); await controller.start(config, player);
  bridge.request = async (method, params) => {
    bridge.calls.push({ method, params });
    if (method === 'stop') return stopped.promise;
    return { started: true };
  };
  controller.stop(); const restart = controller.start(config, player);
  await flush();
  assert.equal(bridge.calls.filter(c => c.method === 'start').length, 1);
  stopped.resolve(); await restart;
  assert.equal(bridge.calls.filter(c => c.method === 'start').length, 2);
  assert.equal(controller.running, true);
});
