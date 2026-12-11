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
  await page.route('https://media.kahoot.it/example.png', route => route.fulfill({
    contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7uoAAAAASUVORK5CYII=','base64'),
  }));
  const cdp = await page.context().newCDPSession(page);
  const source = await fs.readFile('extension/adapter.mjs', 'utf8');
  await page.setContent('<style>button{display:block;padding:20px}img{width:50px;height:50px}</style><h1 data-testid="question-title">1. She _____ to school every morning at 7 a.m.</h1><div class="media-holder"><img alt="Theme"></div><div id="answers"></div><footer data-functional-selector="nickname">Hào Việt</footer><div data-functional-selector="question-countdown"><span>15 seconds remaining</span><span data-functional-selector="question-countdown__count">15</span></div>');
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
  assert.equal(snapshot.prompt, '1. She _____ to school every morning at 7 a.m.'); assert.equal(snapshot.remainingMs,15000);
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
  await page.evaluate(() => {
    document.querySelector('h1').textContent = 'Bức họa huyền thoại này có tên là gì?';
    document.body.insertAdjacentHTML('beforeend', '<button aria-label="Phóng to ảnh: Portrait"><img src="https://media.kahoot.it/example.png"></button>');
  });
  await page.waitForFunction(() => document.querySelector('button img').naturalWidth > 0);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend',
      '<div data-functional-selector="question-image-with-effect" data-media-src="https://media.kahoot.it/example.png" style="width:50px;height:50px;background-image:url(https://media.kahoot.it/example.png)"></div>');
  });
  snapshot = await read();
  assert.equal(snapshot.imageUrl, 'https://media.kahoot.it/example.png');
  assert.equal(snapshot.manualReason, null);
  await page.evaluate(() => document.querySelector('h1').textContent = 'Does she listen to music every evening?');
  snapshot = await read();
  assert.equal(snapshot.imageUrl, null);
  assert.equal(snapshot.manualReason, null);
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
  let googleBlocks=[{kind:'ai-overview',text:'✅ **A. Does, listen**'}];
  const searchTabs=[],deletedHistory=[];
  let googleReaderVersion='0.1.2', firstRead=true, googleInjections=0, earlySearchBlocks=null, detachFailure=false;
  const debugCalls={attach:0,detach:0,command:0};
  let pendingSearch = [], googleTabClosed = false;
  const chrome = {
    runtime:{id:extensionId,getManifest:()=>({version:'0.1.2'}),onMessage:event()},
    storage:{ local:{get:async()=>storage,set:async value=>Object.assign(storage,value)},session:{get:async()=>({}),set:async()=>{}} },
    scripting:{executeScript:async data=>{if(data.files.includes('google.js'))googleInjections++;}},
    history:{deleteUrl:async({url})=>deletedHistory.push(url)},
    windows:{get:async()=>({focused:windowFocused}),create:async()=>{throw new Error('must not create a window');}},
    tabs:{ getZoom:async()=>1,query:async()=>[{id:7,url:'https://kahoot.it/join',title:'Kahoot'}],get:async id=>{
        if (id === 8 && googleTabClosed) throw new Error('No tab with id: 8.');
        if (id === 8 && pendingSearch.length) return pendingSearch.shift();
        return {id,active:id===7,windowId:9,url:id===8?'https://www.google.com/search?q=fixture':'https://kahoot.it/join',title:'Fixture'};
      },
      create:async data=>{searchTabs.push(data);return {id:8};},
      sendMessage:(_id,message)=>_id===8 ? (pendingSearch.length || googleTabClosed || firstRead ? (firstRead=false,Promise.reject(new Error('Receiving end does not exist'))) : Promise.resolve({blocked:false,blocks:earlySearchBlocks ? (()=>{const blocks=earlySearchBlocks;earlySearchBlocks=null;return blocks;})() : googleBlocks,readerVersion:googleReaderVersion})) : page.evaluate(({message,extensionId})=>new Promise(resolve=>window.__contentHandlers[0](message,{id:extensionId},resolve)),{message,extensionId}),
      remove:async()=>{},onRemoved:ignoreEvent(),onUpdated:ignoreEvent() },
    debugger:{attach:async()=>{debugCalls.attach++;},detach:async()=>{debugCalls.detach++;if(detachFailure)throw new Error('detach denied');},sendCommand:(_source,method,params)=>{debugCalls.command++;return cdp.send(method,params);},onDetach:ignoreEvent()},
    alarms:{create:async()=>{},onAlarm:ignoreEvent()},
  };
  let cursor, windowFocused = true, mouseMoves = 0;
  const mouseInput = async action => {
    if (action.type === 'move') {
      ++mouseMoves;
      const origin = await page.evaluate(() => {
        const side = Math.max(0,(outerWidth - innerWidth) / 2);
        return { x: screenX + side + 2, y: screenY + Math.max(0, outerHeight - innerHeight - side) + 3 };
      });
      cursor = { x: action.x - origin.x, y: action.y - origin.y };
      await page.mouse.move(cursor.x, cursor.y);
      return '1';
    }
    assert.equal(action.window, '1');
    if (action.type === 'click') await page.mouse.click(cursor.x, cursor.y);
    if (action.type === 'key') await page.keyboard.press(action.key === 'SelectAll' ? 'Control+a' : action.key);
    if (action.type === 'text') await page.keyboard.insertText(action.text);
  };
  const bridge = await new Bridge({port:0, mouseInput}).listen(); t.after(()=>bridge.close());
  const waitForEvent=predicate=>new Promise(resolve=>{const listener=e=>{if(predicate(e)){bridge.off('event',listener);resolve(e.value);}};bridge.on('event',listener);});
  const mappingEvents=[];bridge.on('event',e=>{if(['search-evidence','choice-target','phase','snapshot'].includes(e.name))mappingEvents.push(e);});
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
  const errorPromise=waitForEvent(e=>e.name==='join-error');
  await bridge.request('start',{sessionId:'too-long',pin:'',nickname:'1234567890123456'});
  assert.deepEqual(await errorPromise,{sessionId:'too-long',code:'nickname-too-long',maxLength:15});
  assert.equal(bridge.connected,true);
  assert.equal(await page.locator('[data-functional-selector="username-input"]').inputValue(),'');
  await bridge.request('stop');
  await bridge.request('start',{sessionId:'nickname-only',pin:'',nickname:'Hào Việt'});
  await page.waitForFunction(()=>window.joined.length===3);
  assert.equal(await page.evaluate(()=>window.joined.at(-1).value),'Hào Việt');
  // Verify a real content snapshot actually passes through worker Runtime.evaluate.
  const snapshotPromise=waitForEvent(e=>e.name==='snapshot');
  await page.evaluate(()=>window.setQuestion('single'));
  const snapshot=await snapshotPromise;
  assert.equal(snapshot.source,'inspector'); assert.equal(snapshot.prompt,'Thủ đô Việt Nam là gì?'); assert.equal(snapshot.options.length,3);
  const musicSnapshot = waitForEvent(e=>e.name==='snapshot' && e.value.prompt.startsWith('7.'));
  await page.evaluate(()=>{
    window.setQuestion('single',20);
    document.querySelector('[data-functional-selector="block-title"]').textContent='7. _____ she _____ to music every evening?';
    const answers=document.querySelector('#answers'); answers.style.display='grid'; answers.style.gridTemplateColumns='1fr 1fr'; answers.innerHTML='';
    // Deliberately render D before A: visual/DOM ordering must not replace control IDs.
    for(const index of [3,1,2,0]) {
      const button=document.createElement('button'); button.dataset.functionalSelector=`answer-${index}`;
      button.textContent=['A. Does, listen','B. Do, listen','C. Is, listening','D. Are, listening'][index];
      button.onclick=e=>{if(!e.isTrusted)return;window.musicSelection=index;const feedback=document.createElement('p');feedback.dataset.functionalSelector='answer-sent-feedback';feedback.textContent='Answer sent';document.body.append(feedback);};
      answers.append(button);
    }
  });
  async function hideAndRestoreQuestion(question) {
    const before = mappingEvents.length;
    await page.evaluate(() => { document.querySelector('#question').style.display = 'none'; });
    await new Promise(resolve => setTimeout(resolve,450));
    await page.evaluate(() => { document.querySelector('#question').style.display = ''; });
    const events = mappingEvents.slice(before);
    assert.equal(events.some(event => event.name === 'phase' && event.value.phase === 'unknown'), false,
      'A short render gap must not cancel the current question');
    assert.equal(events.some(event => event.name === 'snapshot' && event.value.questionId === question.questionId), false,
      'Restoring the same question must not create another attempt');
  }
  const music=await musicSnapshot;
  await hideAndRestoreQuestion(music);
  const timeUpdate=waitForEvent(e=>e.name==='question-time');
  await page.evaluate(()=>document.querySelector('[data-functional-selector="question-countdown"]').innerHTML='<span>12 seconds remaining</span><span data-functional-selector="question-countdown__count">12</span>');
  assert.equal((await timeUpdate).remainingMs,12000);
  const answer=await bridge.request('search',music);
  assert.deepEqual(answer,{ids:['A']});
  const submitted=await bridge.request('submit',{sessionId:'nickname-only',questionId:music.questionId,transactionId:'music-A',answer});
  assert.equal(submitted.submitted,true);
  assert.equal(await page.evaluate(()=>window.musicSelection),0,'Google A must click Does, listen even if A is rendered last');
  googleBlocks=[{kind:'ai-overview',text:'Đáp án đúng là B. am, going.\nI am not going to school today because I’m sick.'}];
  const negativeSnapshot=waitForEvent(e=>e.name==='snapshot'&&e.value.prompt.startsWith('8.'));
  await page.evaluate(()=>{
    document.querySelectorAll('[data-functional-selector="answer-sent-feedback"]').forEach(n=>n.remove());
    window.setQuestion('single',15);
    document.querySelector('[data-functional-selector="block-title"]').textContent='8. I _____ not _____ to school today because I’m sick.';
    const answers=document.querySelector('#answers');answers.innerHTML='';
    ['A. go','B. am, going','C. goes','D. am, go'].forEach((text,index)=>{
      const button=document.createElement('button');button.dataset.functionalSelector=`answer-${index}`;button.textContent=text;
      button.onclick=e=>{if(!e.isTrusted)return;window.negativeSelection=index;const feedback=document.createElement('p');feedback.dataset.functionalSelector='answer-sent-feedback';feedback.textContent='Answer sent';document.body.append(feedback);};answers.append(button);
    });
  });
  const negative=await negativeSnapshot;
  const negativeAnswer=await bridge.request('search',negative);assert.deepEqual(negativeAnswer,{ids:['B']});
  await bridge.request('submit',{sessionId:'nickname-only',questionId:negative.questionId,transactionId:'negative-B',answer:negativeAnswer});
  assert.equal(await page.evaluate(()=>window.negativeSelection),1);
  const googleDocument=await browser.newPage();
  const readerSource=await fs.readFile('extension/google-reader.mjs','utf8');
  for(const item of [
    {prompt:'3. _____ you _____ coffee every day?',choices:['A. Do, drink','B. Does, drink','C. Are, drinking','D. Is, drinking'],answer:'✅\n[Bắt đầu phần được đánh dấu]\nA\n[Kết thúc phần được đánh dấu]',id:'A',index:0},
    {prompt:'5. The sun ______ in the east.',choices:['A. rise','B. rises','C. is rising','D. rising'],answer:'✅ **B. rises**',id:'B',index:1,early:[{kind:'direct',text:'The sun rise in the east.'}]},
    {prompt:'14. Look! The dog _____ after the cat!',choices:['A. run','B. runs','C. is running','D. running'],answer:'✅ Đáp án đúng là: C. is running',id:'C',index:2},
    {prompt:'16. She _____ not _____ her room at the moment.',choices:['A. clean','B. cleans','C. is cleaning','D. is, cleaning'],answer:'✅ D. is, cleaning',id:'D',index:3},
  ]) {
    await googleDocument.setContent('<section data-mcpr><h2>Thông tin tổng quan do AI tạo</h2><p id="ai-answer" style="white-space:pre-line"></p><h3>Giải thích:</h3><p>Hành động đang diễn ra ở thời điểm nói.</p></section>');
    await googleDocument.evaluate(({answer,source})=>{
      document.querySelector('#ai-answer').textContent=answer;
      return import(`data:text/javascript;base64,${btoa(unescape(encodeURIComponent(source)))}`).then(reader=>{window.aiReader=reader;});
    },{answer:item.answer,source:readerSource});
    googleBlocks=(await googleDocument.evaluate(()=>window.aiReader.readSearchPage())).blocks;
    assert.deepEqual(matchEvidence({kind:'single',prompt:item.prompt,options:item.choices.map((text,index)=>({id:String.fromCharCode(65+index),text}))},googleBlocks),{ids:[item.id]},'rendered AI text must retain the answer lines');
    earlySearchBlocks=item.early ?? null;
    const nextSnapshot=waitForEvent(e=>e.name==='snapshot'&&e.value.prompt===item.prompt);
    await page.evaluate(item=>{
      document.querySelectorAll('[data-functional-selector="answer-sent-feedback"]').forEach(n=>n.remove());window.setQuestion('single',15);
      document.querySelector('[data-functional-selector="block-title"]').textContent=item.prompt;
      const answers=document.querySelector('#answers');answers.innerHTML='';
      for (const index of [3,2,0,1]) {
        const text=item.choices[index];
        const button=document.createElement('button');button.dataset.functionalSelector=`answer-${index}`;button.textContent=text;
        button.onclick=e=>{if(!e.isTrusted)return;window.regressionChoice=index;const feedback=document.createElement('p');feedback.dataset.functionalSelector='answer-sent-feedback';feedback.textContent='Answer sent';document.body.append(feedback);};answers.append(button);
      }
    },item);
    const currentQuestion=await nextSnapshot;
    const googleAnswer=await bridge.request('search',currentQuestion);assert.deepEqual(googleAnswer,{ids:[item.id]});
    await bridge.request('submit',{sessionId:'nickname-only',questionId:currentQuestion.questionId,transactionId:`regression-${item.id}`,answer:googleAnswer});
    assert.equal(await page.evaluate(()=>window.regressionChoice),item.index);
    const evidence=mappingEvents.findLast(e=>e.name==='search-evidence'&&e.value.questionId===currentQuestion.questionId).value;
    const target=mappingEvents.findLast(e=>e.name==='choice-target'&&e.value.questionId===currentQuestion.questionId).value;
    assert.deepEqual(evidence.ids,[item.id]);assert.equal(target.id,item.id);assert.equal(target.text,item.choices[item.index]);
  }
  for (const [typed, overview] of [
    ['Hà Nội','Đáp án đúng là: **Hà Nội**'],
    ['-12.34','Đáp án đúng là: **-12.34**'],
    ['Mona Lisa','Mona Lisa (hoặc La Gioconda).'],
  ]) {
    googleBlocks=[{kind:'ai-overview',text:`Thông tin tổng quan do AI tạo\n${overview}`}];
    const prompt=`Nhập đáp án bằng chữ hoặc số ${typed}`;
    const pending=new Promise(resolve=>{const listener=e=>{if(e.name==='snapshot'&&e.value.prompt===prompt){bridge.off('event',listener);resolve(e.value);}};bridge.on('event',listener);});
    await page.evaluate(prompt=>{document.querySelectorAll('[data-functional-selector="answer-sent-feedback"]').forEach(n=>n.remove());window.setQuestion('text',15);document.querySelector('[data-functional-selector="block-title"]').textContent=prompt;},prompt);
    const q=await pending,answer=await bridge.request('search',q);assert.deepEqual(answer,{text:typed});
    assert.doesNotMatch(new URL(searchTabs.at(-1).url).searchParams.get('q'),/A, B, C, D/);
    await bridge.request('submit',{sessionId:'nickname-only',questionId:q.questionId,transactionId:`typed-${typed}`,answer});
    const result=await page.evaluate(()=>window.results.at(-1));assert.equal(result.trusted,true);assert.deepEqual(result.ids,[typed]);
    assert.equal(mappingEvents.findLast(e=>e.name==='search-evidence'&&e.value.questionId===q.questionId).value.text,typed);
  }
  await googleDocument.close();
  assert.equal(googleInjections,1,'missing receiver triggers one Google script injection');
  googleReaderVersion='0.1.0';
  await assert.rejects(bridge.request('search',negative),/google-reader-outdated/);
  assert.equal(searchTabs.length,10);for(const tab of searchTabs){assert.equal(tab.windowId,9);assert.equal(tab.openerTabId,7);assert.equal(tab.active,false);assert.notEqual(tab.url,'about:blank');}
  await bridge.request('stop');
  assert.deepEqual(deletedHistory,searchTabs.map(tab=>tab.url));
  // A retained debugger must be acknowledged as a failed Stop, never hidden by a mode switch.
  await page.evaluate(()=>window.setQuestion('single',15));
  await bridge.request('start',{sessionId:'detach-test',pin:'',nickname:''});
  detachFailure=true;assert.equal((await bridge.request('stop')).stopped,false);assert.equal(worker.status().debuggerAttached,true);
  await assert.rejects(bridge.request('start',{sessionId:'must-not-mouse',pin:'',nickname:'',inputMode:'mouse'}),/debugger-detach-failed/);
  detachFailure=false;assert.equal((await bridge.request('stop')).stopped,true);
  const debugBaseline={...debugCalls};
  const mouseSnapshotPromise=new Promise(resolve=>{const listener=e=>{if(e.name==='snapshot'&&e.value.sessionId==='mouse-session'){bridge.off('event',listener);resolve(e.value);}};bridge.on('event',listener);});
  await page.evaluate(()=>window.setQuestion('single',15));
  await bridge.request('start',{sessionId:'mouse-session',pin:'',nickname:'',inputMode:'mouse'});
  let mouseQ=await mouseSnapshotPromise;assert.equal(mouseQ.source,'mouse');assert.equal(worker.status().debuggerAttached,false);
  await hideAndRestoreQuestion(mouseQ);
  googleReaderVersion = '0.1.2';
  googleBlocks = [{kind:'ai-overview',text:'Đáp án đúng là B. Hà Nội.'}];
  pendingSearch = [{id:8,status:'loading'}, {id:8,status:'loading',url:'about:blank'}];
  assert.deepEqual(await bridge.request('search',mouseQ),{ids:['B']},
    'Search must wait for a new background tab to commit its Google URL');
  googleTabClosed = true;
  const closed = waitForEvent(e => e.name === 'search-status' && e.value.stage === 'closed');
  assert.equal(await bridge.request('search',mouseQ),null);
  assert.equal((await closed).questionId,mouseQ.questionId);
  googleTabClosed = false;
  windowFocused = false;
  const focusAttempt = {sessionId:'mouse-session',questionId:mouseQ.questionId,transactionId:'mouse-unfocused',answer:{ids:['B']}};
  await assert.rejects(bridge.request('submit',focusAttempt,{allowMouse:true}),/mouse-focus-required/);
  assert.equal(mouseMoves,0);
  windowFocused = true;
  const expiredSnapshot = waitForEvent(e=>e.name==='snapshot'&&e.value.prompt==='Question expires while clicking');
  await page.evaluate(()=>{
    window.setQuestion('single',15);
    document.querySelector('[data-functional-selector="block-title"]').textContent='Question expires while clicking';
    document.querySelector('[data-functional-selector="answer-1"]').onclick=()=>{
      document.querySelector('#question').innerHTML='<h1 data-functional-selector="answer-result">Time’s up</h1>';
    };
  });
  const expired=await expiredSnapshot;
  await assert.rejects(bridge.request('submit',{sessionId:'mouse-session',questionId:expired.questionId,transactionId:'mouse-timeout',answer:{ids:['B']}},{allowMouse:true}),/submit-unconfirmed/);
  for(const kind of ['single','boolean','multiple','text','order']){
    const pending=new Promise(resolve=>{const listener=e=>{if(e.name==='snapshot'&&e.value.kind===kind){bridge.off('event',listener);resolve(e.value);}};bridge.on('event',listener);});
    await page.evaluate(kind=>{
      document.querySelectorAll('[data-functional-selector="answer-sent-feedback"]').forEach(n=>n.remove());window.setQuestion(kind,15);
      const save=(event,ids)=>{event.preventDefault();window.mouseResult={kind,ids,trusted:event.isTrusted};const feedback=document.createElement('p');feedback.dataset.functionalSelector='answer-sent-feedback';feedback.textContent='Answer sent';document.querySelector('#question').append(feedback);};
      if(kind==='single'||kind==='boolean')document.querySelectorAll('[data-functional-selector^="answer-"]').forEach((node,index)=>{node.onclick=event=>save(event,[String.fromCharCode(65+index)]);});
      if(kind==='text')document.querySelector('[data-functional-selector="text-answer-submit"]').onclick=event=>save(event,[document.querySelector('[data-functional-selector="text-answer-input"]').value]);
      if(kind==='multiple')document.querySelector('[data-functional-selector="multi-select-submit-button"]').onclick=event=>save(event,[...document.querySelectorAll('input[type="checkbox"]')].flatMap((node,index)=>node.checked?[String.fromCharCode(65+index)]:[]));
      if(kind==='order'){
        const cards=document.querySelector('#answers');for(const card of cards.children)card.onkeydown=event=>{if(event.key==='ArrowUp'&&card.previousElementSibling){cards.insertBefore(card,card.previousElementSibling);[...cards.children].forEach((node,index)=>node.dataset.functionalSelector=`draggable-jumble-card-${index}`);}};
        document.querySelector('[data-functional-selector="jumble-submit-button"]').onclick=event=>save(event,[...cards.children].map(node=>node.textContent));
      }
    },kind);
    mouseQ=await pending;
    const answer=kind==='text'?{text:'Hà Nội'}:kind==='order'?{ids:mouseQ.options.map(o=>o.id).reverse()}:kind==='multiple'?{ids:['B','C']}:{ids:['B']};
    if (kind === 'text') {
      googleBlocks = [{kind:'ai-overview',text:'Đáp án đúng là Hà Nội.'}];
      pendingSearch = [{id:8,status:'loading'}];
      assert.deepEqual(await bridge.request('search',mouseQ),answer);
    }
    const result=await bridge.request('submit',{sessionId:'mouse-session',questionId:mouseQ.questionId,transactionId:`mouse-${kind}`,answer},{allowMouse:true});assert.equal(result.submitted,true);
    const received=await page.evaluate(()=>window.mouseResult);assert.equal(received.trusted,true);assert.equal(received.kind,kind);
    const expected=kind==='text'?['Hà Nội']:kind==='order'?answer.ids.map(id=>mouseQ.options.find(o=>o.id===id).text):answer.ids;assert.deepEqual(received.ids,expected);
  }
  await bridge.request('stop');assert.deepEqual(debugCalls,debugBaseline,'Mouse mode must not attach, detach or send CDP commands');

});
