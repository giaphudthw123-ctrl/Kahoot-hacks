import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { AppController } from '../src/app/controller.mjs';
import { deferred, flush } from './helpers.mjs';
import { question } from './helpers.mjs';

const config = { endpoint: 'https://example.test/v1', model: 'test-model', apiKey: 'test-only-placeholder' };
const player = { pin: '123456', nickname: 'Player' };
class FakeBridge extends EventEmitter {
  connected = true;
  calls = [];
  async request(method, params) { this.calls.push({ method, params }); return { started: true }; }
}
test('AC-07/09: reconnect clears selection, stops session and blocks stale room events', async () => {
  const bridge = new FakeBridge(), controller = new AppController(bridge);
  bridge.emit('connected'); bridge.emit('event', { name: 'selected', value: { protocol: 2, phase: 'lobby' } });
  await controller.start(config, player);
  const oldSession = controller.session;
  bridge.emit('connected');
  assert.equal(controller.running, false); assert.equal(controller.state.selected, false);
  await controller.onEvent({ name: 'notice', value: { sessionId: oldSession } });
  assert.equal(controller.state.toast, undefined);
  await assert.rejects(controller.start(config, player), /Chưa nhận được tab/);
});
test('AC-07: restart waits for old stop acknowledgement before sending a new start', async () => {
  const bridge = new FakeBridge(), controller = new AppController(bridge), stopped = deferred();
  bridge.emit('event', { name: 'selected', value: { protocol: 2, phase: 'lobby' } }); await controller.start(config, player);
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

const select = bridge => bridge.emit('event', { name: 'selected', value: { protocol: 2, phase: 'lobby', tabId: 7, version: '0.1.1' } });
const wire = (controller, id) => ({ name: 'snapshot', value: {
  ...question(), questionId: id, sessionId: controller.session,
  detectedWallMs: Date.now(), emittedWallMs: Date.now(), remainingMs: 10000,
} });
test('0.1.1: Google-only can start in a lobby without key, PIN or nickname', async () => {
  const bridge = new FakeBridge();
  const controller = new AppController(bridge, { apiFactory: () => { throw new Error('API must not be created'); } });
  select(bridge); await controller.start({}, { pin: '', nickname: '' });
  assert.equal(controller.running, true); assert.equal(controller.state.apiMode, 'google');
  controller.stop();
});
test('0.1.1: quota failure pauses API across later questions; Google continues and user can reset with a new config', async () => {
  const bridge = new FakeBridge(); let apiCalls = 0;
  bridge.request = async method => method === 'search' ? new Promise(resolve => setTimeout(() => resolve({ ids: ['B'] }), 10)) : { submitted: true };
  const controller = new AppController(bridge, { apiFactory: () => async () => {
    apiCalls++; const error = new Error('quota'); error.code = 'http-429'; throw error;
  } });
  select(bridge); await controller.start(config, { pin: '', nickname: '' });
  await controller.onEvent(wire(controller, 'quota-q1'));
  assert.equal(controller.apiBlocked, 'http-429'); assert.equal(controller.state.apiMode, 'google');
  await controller.onEvent(wire(controller, 'quota-q2'));
  assert.equal(apiCalls, 1);
  assert.match(controller.state.message, /google/);
  controller.stop();
  controller.configureApi({ ...config, apiBlocked: 'http-429' });
  assert.equal(controller.apiBlocked, 'http-429');
  controller.configureApi({ ...config, apiKey: 'new-test-key' });
  assert.equal(controller.apiBlocked, null);
});
test('0.1.1: a paused API loaded from config is not called on restart', async () => {
  const bridge = new FakeBridge();
  const controller = new AppController(bridge, { apiFactory: () => { throw new Error('blocked API must not be created'); } });
  select(bridge); await controller.start({ ...config, apiBlocked: 'http-401' }, { pin: '', nickname: '' });
  assert.equal(controller.running, true); assert.equal(controller.state.apiMode, 'google'); controller.stop();
});
test('0.1.1: reconnect preserves coordinator history; same question is not submitted twice', async () => {
  const bridge = new FakeBridge(); let sent = 0;
  bridge.request = async method => method === 'search' ? { ids: ['B'] } : method === 'submit' ? (sent++, { submitted: true }) : { started: true };
  const controller = new AppController(bridge); select(bridge);
  await controller.start({}, { pin: '', nickname: '' });
  const first = wire(controller, 'stable-q'); await controller.onEvent(first);
  assert.equal(sent, 1);
  bridge.connected = false; bridge.emit('disconnected');
  bridge.connected = true; bridge.emit('connected'); select(bridge); await flush();
  assert.equal(controller.running, true);
  await controller.onEvent(wire(controller, 'stable-q')); assert.equal(sent, 1);
  await controller.onEvent(wire(controller, 'new-q')); assert.equal(sent, 2);
  controller.stop();
});

test('0.1.4: Google-only ignores a saved API key and never constructs the API provider',async()=>{
 const bridge=new FakeBridge(),controller=new AppController(bridge,{apiFactory:()=>{throw new Error('must not create API');}});
 bridge.request=async(method,params)=>{bridge.calls.push({method,params});return method==='search'?{ids:['B']}:{submitted:true};};
 select(bridge);await controller.start({...config,answerMode:'google'},player);
 await controller.onEvent(wire(controller,'google-mode'));
 assert.equal(bridge.calls.filter(c=>c.method==='search').length,1);controller.stop();
});
test('0.1.4: API-only never searches Google, and missing/blocked keys cannot start',async()=>{
 const bridge=new FakeBridge(),controller=new AppController(bridge,{apiFactory:()=>async()=>({ids:['B']})});
 bridge.request=async(method,params)=>{bridge.calls.push({method,params});return {submitted:true};};
 select(bridge);await assert.rejects(controller.start({answerMode:'api'},player),/cần API key/);
 await assert.rejects(controller.start({...config,answerMode:'api',apiBlocked:'http-403'},player),/tạm ngưng/);
 await controller.start({...config,answerMode:'api'},player);await controller.onEvent(wire(controller,'api-mode'));
 assert.equal(bridge.calls.filter(c=>c.method==='search').length,0);
 assert.match(controller.state.message,/api/);controller.stop();
});
test('0.1.4: any API-only provider error reports and stops without Google or random submission',async()=>{
 for(const code of ['http-403','request-or-format-error']){
  const bridge=new FakeBridge(),controller=new AppController(bridge,{apiFactory:()=>async()=>{const e=new Error(code);e.code=code;throw e;}});
  select(bridge);await controller.start({...config,answerMode:'api'},player);
  await controller.onEvent(wire(controller,'api-error'));
  assert.equal(controller.running,false);assert.equal(controller.wantRunning,false);
  assert.match(controller.state.message,/Đã dừng chế độ Chỉ API/);
  assert.equal(bridge.calls.filter(c=>['search','submit'].includes(c.method)).length,0);
 }
});

test('0.1.5: last attempt records Google versus random and survives result-screen clearing',async()=>{
 const bridge=new FakeBridge(),controller=new AppController(bridge);
 bridge.request=async method=>method==='search'?{ids:['B']}:{submitted:true};
 select(bridge);await controller.start({answerMode:'google'},player);
 const snapshot=wire(controller,'last-attempt');await controller.onEvent(snapshot);
 assert.equal(controller.state.lastAttempt.status,'submitted');assert.equal(controller.state.lastAttempt.source,'google');
 await controller.onEvent({name:'phase',value:{sessionId:controller.session,phase:'waiting'}});
 assert.equal(controller.state.reading,null);assert.deepEqual(controller.state.lastAttempt.answer,{ids:['B']});
 controller.stop();assert.equal(controller.state.lastAttempt.status,'submitted');
});
test('0.1.5: Google ambiguity and connection interruptions remain visible in the last attempt',async()=>{
 const bridge=new FakeBridge(),controller=new AppController(bridge);
 bridge.request=async method=>method==='search'?new Promise(()=>{}):{submitted:true};
 select(bridge);await controller.start({answerMode:'google'},player);
 const snapshot=wire(controller,'interrupted');const solving=controller.onEvent(snapshot);
 await controller.onEvent({name:'search-status',value:{sessionId:controller.session,questionId:'interrupted',stage:'ambiguous',excerpt:'Đáp án chưa rõ'}});
 assert.equal(controller.state.lastAttempt.googleStatus,'ambiguous');
 await controller.onEvent({name:'join-status',value:{sessionId:controller.session,stage:'ready'}});
 assert.doesNotMatch(controller.state.message,/Đã xác nhận vào phòng/);
 controller.pauseConnection();await solving;
 assert.equal(controller.state.lastAttempt.reason,'connection-lost');assert.equal(controller.state.lastAttempt.googleExcerpt,'Đáp án chưa rõ');controller.stop();
});
test('0.1.5: failed target confirmation is retained without claiming an answer was submitted',async()=>{
 const bridge=new FakeBridge(),controller=new AppController(bridge);
 bridge.request=async method=>{if(method==='search')return {ids:['B']};if(method==='submit')throw new Error('choice-target-mismatch');return {started:true};};
 select(bridge);await controller.start({answerMode:'google'},player);await controller.onEvent(wire(controller,'failed-target'));
 assert.equal(controller.state.lastAttempt.status,'failed');assert.equal(controller.state.lastAttempt.submitError,'choice-target-mismatch');controller.stop();
});
test('0.1.6: shipped app refuses mixed extension versions before starting a run',async()=>{
 const bridge=new FakeBridge(),controller=new AppController(bridge,{extensionVersion:'0.1.6'});
 select(bridge);await assert.rejects(controller.start({answerMode:'google'},player),/chưa đồng bộ/);
 assert.equal(controller.running,false);
 bridge.emit('event',{name:'selected',value:{protocol:2,phase:'lobby',tabId:7,version:'0.1.6'}});
 await controller.start({answerMode:'google'},player);assert.equal(controller.running,true);controller.stop();
});
test('0.1.7: API timeout/busy lets parallel Google finish without permanently blocking the key',async()=>{
 for(const code of ['request-timeout','service-busy']){
  let calls=0;const bridge=new FakeBridge();
  bridge.request=async method=>method==='search'?new Promise(resolve=>setTimeout(()=>resolve({ids:['B']}),10)):{submitted:true};
  const controller=new AppController(bridge,{apiFactory:()=>async()=>{calls++;const error=new Error(code);error.code=code;throw error;}});
  select(bridge);await controller.start({...config,answerMode:'both'},player);
  await controller.onEvent(wire(controller,'fallback-1'));assert.equal(controller.state.lastAttempt.source,'google');assert.equal(controller.apiBlocked,null);
  await controller.onEvent(wire(controller,'fallback-2'));assert.equal(calls,2);controller.stop();
 }
});

test('0.1.9: app refuses to auto-join even if PIN/name are supplied',async()=>{
 const bridge=new FakeBridge(),controller=new AppController(bridge);
 bridge.emit('event',{name:'selected',value:{protocol:2,phase:'join'}});
 await assert.rejects(controller.start({},player),/Tự vào phòng Kahoot/);
 assert.equal(bridge.calls.some(c=>c.method==='start'),false);
});
