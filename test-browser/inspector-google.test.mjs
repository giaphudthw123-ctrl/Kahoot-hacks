import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { inspectorExpression } from '../extension/adapter.mjs';
import { matchEvidence } from '../extension/search.mjs';

test('0.1.2: real CDP reads English and boolean DOM despite footer and illustration', { timeout: 30000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? (process.platform === 'win32' ? undefined : '/usr/bin/chromium'), headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  const source = await fs.readFile('extension/adapter.mjs', 'utf8');
  await page.setContent('<style>button{display:block;padding:20px}img{width:50px;height:50px}</style><h1 data-testid="question-title">1. She _____ to school every morning at 7 a.m.</h1><div class="media-holder"><img alt="Theme"></div><div id="answers"></div><footer data-functional-selector="nickname">Hào Việt</footer>');
  await page.evaluate(async source => {
    window.adapter = await import(`data:text/javascript;base64,${btoa(unescape(encodeURIComponent(source)))}`);
    ['A. go','B. goes','C. is going','D. going'].forEach((text,index) => {
      const button = document.createElement('button'); button.dataset.functionalSelector = `answer-${index}`; button.textContent = text;
      button.onclick = event => { if (event.isTrusted) window.selected = index; };
      document.querySelector('#answers').append(button);
    });
  }, source);
  const read = async () => (await cdp.send('Runtime.evaluate', { expression: inspectorExpression(), returnByValue: true })).result.value;
  let snapshot = await read();
  assert.equal(snapshot.phase, 'question'); assert.equal(snapshot.options.length, 4); assert.equal(snapshot.hasMedia, false); assert.equal(snapshot.manualReason, null);
  assert.equal(snapshot.prompt, '1. She _____ to school every morning at 7 a.m.');
  assert.equal(snapshot.fingerprint, await page.evaluate(() => window.adapter.readPage().fingerprint));
  const action = await page.evaluate(() => window.adapter.prepareAction(window.adapter.readPage(), 'choice', { id: 'B' }));
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...action.point, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...action.point, button: 'left', clickCount: 1 });
  assert.equal(await page.evaluate(() => window.selected), 1);
  await page.evaluate(() => {
    document.querySelector('h1').textContent = 'Khi một chất chỉ được tạo nên từ một loại nguyên tử duy nhất, nó được gọi là nguyên tố.';
    document.querySelector('#answers').innerHTML = '<button data-functional-selector="answer-0">Đúng</button><button data-functional-selector="answer-1">Sai</button>';
    const badge = document.createElement('div'); badge.dataset.functionalSelector = 'question-type-heading-trueOrFalseTitle'; badge.textContent = 'Đúng hay sai'; document.body.append(badge);
  });
  snapshot = await read();
  assert.equal(snapshot.kind, 'boolean'); assert.equal(snapshot.hasMedia, false); assert.deepEqual(snapshot.options.map(o => o.text), ['Đúng', 'Sai']);
  await page.evaluate(() => document.querySelector('h1').textContent = 'Quan sát hình và chọn nguyên tố trong hình.');
  assert.equal((await read()).manualReason, 'media-required');
});

test('0.1.2: Google rendered AI Overview reader isolates answer, ignores query/hidden text and respects challenge', { timeout: 30000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? (process.platform === 'win32' ? undefined : '/usr/bin/chromium'), headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<header>Đáp án đúng là A. go</header><main><section data-mcpr><h2>Thông tin tổng quan do AI tạo</h2><p>Đáp án đúng là B. goes.</p></section><section style="display:none" data-mcpr><h2>AI Overview</h2><p>Đáp án đúng là D. going.</p></section><div id="rso"><p class="VwiC3b">Một kết quả tìm kiếm thông thường.</p></div></main>');
  const source = await fs.readFile('extension/google-reader.mjs','utf8');
  await page.evaluate(async source => { window.reader = await import(`data:text/javascript;base64,${btoa(unescape(encodeURIComponent(source)))}`); }, source);
  const data = await page.evaluate(() => window.reader.readSearchPage());
  assert.equal(data.blocked,false); assert.equal(data.blocks.filter(b => b.kind === 'ai-overview').length,1);
  assert.deepEqual(matchEvidence({ kind:'single', prompt:'She _____ to school every morning.', options:[{id:'A',text:'A. go'},{id:'B',text:'B. goes'},{id:'C',text:'C. is going'},{id:'D',text:'D. going'}]}, data.blocks),{ids:['B']});
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend','<form action="/sorry/"></form>'));
  assert.deepEqual(await page.evaluate(() => window.reader.readSearchPage()), { blocked:true, blocks:[] });
  await page.setContent('<main><h2>Search results</h2><p>Đáp án đúng là B. goes.</p></main>');
  assert.equal((await page.evaluate(() => window.reader.readSearchPage())).blocks.length,0);
});

test('0.1.2: actual worker, bridge, content script and CDP complete PIN → Hào Việt → lobby', { timeout: 30000 }, async t => {
  const { Bridge } = await import('../src/bridge/server.mjs');
  const { startWorker } = await import('../extension/worker-runtime.mjs');
  const { WebSocket } = await import('ws');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? (process.platform === 'win32' ? undefined : '/usr/bin/chromium'), headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage(), cdp = await page.context().newCDPSession(page);
  await page.setContent(await fs.readFile('test-browser/fixture.html','utf8'));
  const extensionId = 'a'.repeat(32), handlers = [];
  const event = () => ({ addListener: fn => handlers.push(fn) });
  const ignoreEvent = () => ({ addListener: () => {} });
  const storage = {};
  const dataURL = file => fs.readFile(file).then(bytes => `data:text/javascript;base64,${bytes.toString('base64')}`);
  const urls = { 'adapter.mjs':await dataURL('extension/adapter.mjs'), 'shared/answers.mjs':await dataURL('src/core/answers.mjs') };
  await page.exposeBinding('__contentEvent', (_source,message) => {
    handlers[0]?.(message,{ id:extensionId,tab:{id:7} },()=>{});
  });
  await page.evaluate(({extensionId,urls}) => {
    window.__contentHandlers=[];
    window.chrome = { runtime:{ id:extensionId, getManifest:()=>({version:'0.1.2'}), getURL:name=>urls[name],
      sendMessage:message=>window.__contentEvent(message), onMessage:{ addListener:fn=>window.__contentHandlers.push(fn) } } };
  },{extensionId,urls});
  await page.addScriptTag({content:await fs.readFile('extension/content.js','utf8')});
  await page.waitForFunction(()=>window.__contentHandlers.length===1);
  const chrome = {
    runtime:{id:extensionId,getManifest:()=>({version:'0.1.2'}),onMessage:event()},
    storage:{ local:{get:async()=>storage,set:async value=>Object.assign(storage,value)},session:{get:async()=>({}),set:async()=>{}} },
    scripting:{executeScript:async()=>{}},
    tabs:{ query:async()=>[{id:7,url:'https://kahoot.it/join',title:'Kahoot'}],get:async()=>({id:7,url:'https://kahoot.it/join',title:'Kahoot'}),
      sendMessage:(_id,message)=>page.evaluate(({message,extensionId})=>new Promise(resolve=>window.__contentHandlers[0](message,{id:extensionId},resolve)),{message,extensionId}),
      remove:async()=>{},onRemoved:ignoreEvent(),onUpdated:ignoreEvent() },
    debugger:{attach:async()=>{},detach:async()=>{},sendCommand:(_source,method,params)=>cdp.send(method,params),onDetach:ignoreEvent()},
    alarms:{create:async()=>{},onAlarm:ignoreEvent()},
  };
  const bridge = await new Bridge({port:0}).listen(); t.after(()=>bridge.close());
  class Socket extends WebSocket { constructor(url) {super(url,{origin:`chrome-extension://${extensionId}`});} }
  const worker=startWorker(chrome,Socket,{bridgeUrl:`ws://127.0.0.1:${bridge.port}/bridge`}); t.after(()=>worker.dispose());
  await new Promise(resolve=>setTimeout(resolve,20));
  const paired=await new Promise(resolve=>handlers[0]({type:'pair',code:bridge.code},{id:extensionId},resolve)); assert.equal(paired.ok,true);
  await bridge.request('start',{sessionId:'join-fixture',pin:'123456',nickname:'Hào Việt'});
  await page.waitForFunction(()=>window.joined.length===2);
  assert.deepEqual(await page.evaluate(()=>window.joined),[{field:'pin',value:'123456',trusted:true},{field:'nickname',value:'Hào Việt',trusted:true}]);
  await bridge.request('stop');
  // Start directly at nickname. An overlong name is rejected with its limit, connection survives.
  await page.evaluate(()=>nickname());
  const errorPromise=new Promise(resolve=>bridge.on('event',e=>{if(e.name==='join-error')resolve(e.value);}));
  await bridge.request('start',{sessionId:'too-long',pin:'',nickname:'1234567890123456'});
  assert.deepEqual(await errorPromise,{sessionId:'too-long',code:'nickname-too-long',maxLength:15});
  assert.equal(bridge.connected,true);
  assert.equal(await page.locator('[data-functional-selector="username-input"]').inputValue(),'');
  await bridge.request('stop');
  await bridge.request('start',{sessionId:'nickname-only',pin:'',nickname:'Hào Việt'});
  await page.waitForFunction(()=>window.joined.length===3);
  assert.equal(await page.evaluate(()=>window.joined.at(-1).value),'Hào Việt');
  // Verify a real content snapshot actually passes through worker Runtime.evaluate.
  const snapshotPromise=new Promise(resolve=>bridge.on('event',e=>{if(e.name==='snapshot')resolve(e.value);}));
  await page.evaluate(()=>window.setQuestion('single'));
  const snapshot=await snapshotPromise;
  assert.equal(snapshot.source,'inspector'); assert.equal(snapshot.prompt,'Thủ đô Việt Nam là gì?'); assert.equal(snapshot.options.length,3);
  await bridge.request('stop');
});
