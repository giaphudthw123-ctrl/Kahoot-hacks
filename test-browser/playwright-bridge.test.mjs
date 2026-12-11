import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {PlaywrightBridge} from '../src/browser/playwright-bridge.mjs';

test('Playwright: real DOM/aria snapshot and trusted submissions for all five text kinds; manual, stale and Stop guards', {timeout:40000}, async t=>{
 const html=await fs.readFile('test-browser/fixture.html','utf8'),events=[],launches=[];let googleText='Đáp án đúng là B. Hà Nội';
 const bridge=new PlaywrightBridge({version:'test-version',executablePath:'fixture-chromium',launch:async options=>{
  launches.push(options);
  const browser=await chromium.launch({executablePath:process.platform==='win32'?undefined:'/usr/bin/chromium',headless:true});
  const original=browser.newContext.bind(browser);
  browser.newContext=async()=>{const context=await original();
   await context.route('https://media.kahoot.it/**', r=>r.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7uoAAAAASUVORK5CYII=','base64')}));
   await context.route('https://lens.google.com/**', route => {
    const url = new URL(route.request().url());
    assert.equal(url.searchParams.get('url'), 'https://media.kahoot.it/mona-lisa.png');
    assert.equal(url.searchParams.get('q'), null);
    return route.fulfill({contentType:'text/html; charset=utf-8',
      body:`<script>setTimeout(() => location.replace('https://www.google.com/search?vsrid=fixture-image&lns_surface=4'), 30)</script>`});
   });
   await context.route('https://kahoot.it/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
   await context.route('https://www.google.com/**',r=>{
    const params = new URL(r.request().url()).searchParams;
    let answer = googleText;
    if (params.get('vsrid') === 'fixture-image') {
     assert.equal(params.get('lns_surface'),'4');
     const query = params.get('q');
     if (!query) answer = 'The Last Supper';
     else { assert.match(query.split('\n').at(-1), /^Chỉ trả về/); answer = 'Mona Lisa'; }
    }
    return r.fulfill({contentType:'text/html; charset=utf-8',body:`<section data-mcpr><h2>AI Overview</h2><p>${answer}</p></section>`});
   });
   return context;
  };
  return browser;
 }});
 t.after(()=>bridge.close());bridge.on('event',e=>events.push(e));await bridge.open();
 assert.equal(launches[0].headless,false);assert.equal(bridge.status().phase,'join');
 await assert.rejects(bridge.request('start',{sessionId:'bad'}),/resume-needs-room/);
 const start=async(kind)=>{
  await bridge.request('stop');await bridge.page.evaluate(kind=>{
   window.setQuestion(kind,20);
   if(kind==='boolean'){
    document.querySelector('[data-functional-selector="answer-0"]').textContent='Sai';
    document.querySelector('[data-functional-selector="answer-1"]').textContent='Đúng';
   }
  },kind);
  await bridge.request('start',{sessionId:`session-${kind}-${events.length}`,answerMode:'both'});
  const q=events.findLast(e=>e.name==='snapshot').value;
  assert.equal(q.kind,kind);assert.match(bridge.snapshot,/Thủ đô Việt Nam/);return q;
 };
 for(const kind of ['single','boolean','multiple','text','order']){
  const q=await start(kind),answer=kind==='text'?{text:'Hà Nội'}:kind==='order'?{ids:q.options.map(o=>o.id).reverse()}:kind==='multiple'?{ids:['B','C']}:{ids:['B']};
  googleText=kind==='text'?'<div>**Đáp án:**</div><div>**Hà Nội**</div>':kind==='boolean'?'Nhận định này là **đúng**.':kind==='order'?`Thứ tự đúng là: ${answer.ids.map(id=>`**${id.toLowerCase()}**`).join(' → ')}.`:kind==='multiple'?'B, C':'Đáp án đúng là B. Hà Nội';
  assert.deepEqual(await bridge.request('search',q,{signal:AbortSignal.timeout(3000)}),answer);assert.equal(bridge.context.pages().length,1);
  if(kind==='text')assert.equal(events.findLast(e=>e.name==='search-evidence').value.text,'Hà Nội');
  if(kind==='order'){
   const evidence=events.findLast(e=>e.name==='search-evidence').value;
   assert.deepEqual(evidence.ids,answer.ids);
   assert.deepEqual(evidence.texts,answer.ids.map(id=>q.options.find(o=>o.id===id).text));
  }

  if(kind==='single'){
   // Render B first: the mapping must still select B, not the first element.
   await bridge.page.evaluate(()=>{const a=document.querySelector('#answers');a.prepend(a.children[1]);});
  }
  const result=await bridge.request('submit',{...q,answer},{signal:AbortSignal.timeout(5000)});
  assert.equal(result.submitted,true);
  const received=await bridge.page.evaluate(()=>window.results.at(-1));assert.equal(received.trusted,true);assert.equal(received.kind,kind);
  const expected=kind==='text'?['Hà Nội']:kind==='order'?answer.ids.map(id=>q.options.find(o=>o.id===id).text):answer.ids;
  assert.deepEqual(received.ids,expected);
  if(kind==='single'){
   await assert.rejects(bridge.request('submit',{...q,answer}),/stale-question/);
   await bridge.stop();await bridge.page.locator('[data-functional-selector="answer-sent-feedback"]').evaluate(n=>n.remove());
   const snapshots=events.filter(e=>e.name==='snapshot').length;
   await bridge.request('start',{sessionId:q.sessionId,resume:true,answerMode:'both'});
   assert.equal(events.filter(e=>e.name==='snapshot').length,snapshots,'same session/question is not solved twice after resume');
   await assert.rejects(bridge.request('submit',{...q,answer}),/stale-question/);
  }

 }
 await bridge.request('stop');
 await bridge.page.evaluate(() => {
  window.setQuestion('text',20);
  document.querySelector('[data-functional-selector="block-title"]').textContent = 'Bức họa huyền thoại này có tên là gì?';
  document.querySelector('#question').insertAdjacentHTML('beforeend','<div data-functional-selector="media-container"><p>Đang tải ảnh</p></div>');
 });
 await bridge.request('start',{sessionId:'image-lens',answerMode:'google'});
 const pendingImage = events.findLast(e=>e.name==='snapshot').value;
 assert.equal(pendingImage.manualReason,'image-loading');
 await bridge.page.evaluate(() => {
  document.querySelector('[data-functional-selector="media-container"]').innerHTML =
    '<img data-functional-selector="media-container__media-image" role="button" aria-label="Phóng to ảnh: Tranh" style="width:50px;height:50px" src="https://media.kahoot.it/mona-lisa.png">';
 });
 await bridge.page.waitForFunction(() => document.querySelector('[data-functional-selector="media-container__media-image"]').naturalWidth > 0);
 for (let i=0;i<12&&!events.findLast(e=>e.name==='snapshot')?.value.imageUrl;i++) await new Promise(resolve=>setTimeout(resolve,80));
 assert.equal(events.findLast(e=>e.name==='snapshot')?.value.imageUrl,'https://media.kahoot.it/mona-lisa.png');
 const image = events.findLast(e=>e.name==='snapshot').value;
 const imageAnswer = await bridge.request('search',image,{signal:AbortSignal.timeout(3000)});
 assert.deepEqual(imageAnswer,{text:'Mona Lisa'});
 assert.equal(events.findLast(e=>e.name==='search-evidence').value.kind,'lens');
 assert.equal(bridge.context.pages().length,1);
 assert.deepEqual(await bridge.request('submit',{...image,answer:imageAnswer}),{submitted:true});
 assert.deepEqual(await bridge.page.evaluate(()=>window.results.at(-1).ids),['Mona Lisa']);

 const limited=await start('text');
 await bridge.page.locator('[data-functional-selector="text-answer-input"]').evaluate(node=>{node.maxLength=3;});
 await assert.rejects(bridge.request('submit',{...limited,answer:{text:'Hà Nội'}}),/text-too-long/);
 assert.equal(await bridge.page.locator('[data-functional-selector="text-answer-input"]').inputValue(),'');
 googleText='<form action="/sorry/"></form>';
 const blocked=await start('single');assert.equal(await bridge.request('search',blocked,{signal:AbortSignal.timeout(3000)}),null);assert.equal(events.findLast(e=>e.name==='search-status').value.stage,'blocked');assert.equal(bridge.context.pages().length,1);
 googleText='Đáp án đúng là B. Hà Nội';
 let q=await start('single');await bridge.page.locator('[data-functional-selector="answer-0"]').click();
 await new Promise(r=>setTimeout(r,40));await assert.rejects(bridge.request('submit',{...q,answer:{ids:['B']}}),/stale-question/);
 q=await start('single');
 const originalRead=bridge.read.bind(bridge);let interleaved=false;
 bridge.read=async()=>{
  if(!interleaved){interleaved=true;await bridge.page.evaluate(()=>document.querySelector('[data-functional-selector="block-title"]').textContent='Different question');const changed=await originalRead();bridge.current={id:'new-question-during-claim',fingerprint:changed.fingerprint};return changed;}
  return originalRead();
 };
 await assert.rejects(bridge.request('submit',{...q,answer:{ids:['B']}}),/stale-question/);
 bridge.read=originalRead;
 q=await start('single');
 await bridge.page.evaluate(()=>{
  document.querySelector('[data-functional-selector="answer-1"]').onclick=()=>{
   document.querySelector('#question').innerHTML='<h1 data-functional-selector="answer-result">Time’s up</h1>';
  };
 });
 const answerCount=await bridge.page.evaluate(()=>window.results.length);
 await assert.rejects(bridge.request('submit',{...q,answer:{ids:['B']}}),/submit-unconfirmed/);
 assert.equal(await bridge.page.evaluate(()=>window.results.length),answerCount);
 q=await start('single');
 await bridge.page.evaluate(()=>{const cover=document.createElement('div');cover.id='cover';cover.style.cssText='position:fixed;inset:0;background:white;z-index:9999';document.body.append(cover);});
 const count=await bridge.page.evaluate(()=>window.results.length);
 const submission=bridge.request('submit',{...q,answer:{ids:['B']}});const rejected=assert.rejects(submission,/command-cancelled|stale-question/);
 await new Promise(r=>setTimeout(r,100));await bridge.stop();await bridge.page.locator('#cover').evaluate(n=>n.remove());await rejected;
 assert.equal(await bridge.page.evaluate(()=>window.results.length),count,'Stop must cancel a click waiting for actionability');
 await bridge.close();assert.equal(bridge.connected,false);
});
