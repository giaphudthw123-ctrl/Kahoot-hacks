import { EventEmitter } from 'node:events';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { inspectorExpression } from '../../extension/adapter.mjs';
import { isGoogleSearchPage, lensPromptUrl, lensSearchUrl, matchesLensPrompt } from '../../extension/image-search.mjs';
import { matchLensAnswer } from '../../extension/google-answers.mjs';
import { readSearchPage } from '../../extension/google-reader.mjs';
import { validateAnswer } from '../core/answers.mjs';
import { playwrightSearchUrl, matchPlaywrightEvidence } from './google-answers.mjs';

const roomPhases = ['lobby','question','waiting','intro'];
const googleReader = lens => `(${readSearchPage.toString()})(document, ${lens})`;
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
export async function findBrave(env = process.env, platform = process.platform) {
  const candidates = platform === 'win32' ? [env.PROGRAMFILES,env['PROGRAMFILES(X86)'],env.LOCALAPPDATA].filter(Boolean).map(root=>path.join(root,'BraveSoftware','Brave-Browser','Application','brave.exe')) : ['/usr/bin/brave-browser','/usr/bin/brave'];
  for(const file of candidates) { try { await access(file);return file; } catch {} }
  throw new Error('Chưa tìm thấy Brave cài trên máy. Cài Brave ở vị trí chuẩn hoặc tiếp tục chế độ Extension.');
}
export class PlaywrightBridge extends EventEmitter {
  constructor({version, launch = options=>chromium.launch(options), executablePath, allowFixture = false} = {}) {
    super();Object.assign(this,{version,launch,executablePath,allowFixture});this.connected=false;this.running=false;this.searches=new Set();this.sequence=0;this.snapshot='';this.seen=new Map();
  }
  status() { return {selected:this.connected && !this.page?.isClosed(),protocol:2,version:this.version,tabId:1,title:'Brave riêng · Playwright thử nghiệm',phase:this.phase ?? 'unknown',running:this.running}; }
  notify(name,value) { this.emit('event',{name,value}); }
  allowed() { return this.allowFixture || this.page?.url().startsWith('https://kahoot.it/'); }
  async open() {
    if(this.connected)return this.status();
    if(this.opening)return this.opening;
    this.opening=this.launchBrowser().finally(()=>{this.opening=null;});return this.opening;
  }
  async launchBrowser() {
    const executablePath=this.executablePath ?? await findBrave();
    const browser=await this.launch({executablePath,headless:false});
    this.browser=browser;
    try {
      this.context=await browser.newContext();
      await this.context.exposeBinding('__kahootManual',({page})=>{
        if(page===this.page && this.running && this.current && !this.executing){this.manual=true;this.notify('manual',{sessionId:this.sessionId,questionId:this.current.id});}
      });
      await this.context.addInitScript(()=>{
        const manual=event=>{if(!window.__kahootExecuting && event.isTrusted && event.target.closest?.('[data-functional-selector^="answer-"],[data-functional-selector="text-answer-input"],[data-functional-selector^="draggable-jumble-card-"]'))void window.__kahootManual();};
        document.addEventListener('pointerdown',manual,true);document.addEventListener('keydown',manual,true);
      });
      this.page=await this.context.newPage();
      this.page.on('close',()=>{void this.close();});
      browser.on('disconnected',()=>{void this.close();});
      await this.page.goto('https://kahoot.it/',{waitUntil:'domcontentloaded',timeout:30000});
      this.connected=true;this.emit('connected');
      this.timer=setInterval(()=>{void this.scan();},250);await this.scan();return this.status();
    }catch(error){await browser.close().catch(()=>{});this.browser=null;throw error;}
  }
  async read() {
    if(!this.connected || !this.allowed())return {phase:'unknown'};
    return this.page.evaluate(inspectorExpression());
  }
  async scan() {
    if(!this.connected||this.scanning)return;this.scanning=true;
    try {
      const sid=this.sessionId,p=await this.read(),readWall=Date.now();
      if(!this.connected || sid!==this.sessionId)return;
      if (p.phase === 'unknown' && this.current) return;
      const previous=this.phase;this.phase=p.phase;
      if(previous!==p.phase)this.notify('status',this.status());
      if(!this.running)return;
      if(p.phase!=='question') {
        this.current=null;
        if(previous!==p.phase)this.notify('phase',{sessionId:sid,phase:p.phase});return;
      }
      if(this.current?.fingerprint===p.fingerprint){
        if(Number.isFinite(p.remainingMs))this.notify('question-time',{sessionId:sid,questionId:this.current.id,remainingMs:p.remainingMs,emittedWallMs:Date.now()});return;
      }
      if(this.seen.has(p.fingerprint)){this.current={id:this.seen.get(p.fingerprint),fingerprint:p.fingerprint,submitted:true};return;}
      this.current={id:`pw-${++this.sequence}`,fingerprint:p.fingerprint};this.seen.set(p.fingerprint,this.current.id);this.manual=false;
      this.snapshot=await this.page.locator('body').ariaSnapshot({timeout:1000}).catch(()=> 'Snapshot accessibility chưa sẵn sàng.');
      if(!this.running||sid!==this.sessionId)return;
      const now=Date.now();
      this.notify('snapshot',{...p,kind:p.kind,sessionId:sid,questionId:this.current.id,source:'playwright',remainingMs:Number.isFinite(p.remainingMs)?Math.max(0,p.remainingMs-(now-readWall)):null,detectedWallMs:readWall,emittedWallMs:now});
    }catch { if(this.running)this.notify('read-error',{sessionId:this.sessionId,code:'playwright-read-failed'}); }
    finally{this.scanning=false;}
  }
  ensure(signal,sid) { if(signal?.aborted||!this.running||sid!==this.sessionId||!this.connected)throw new Error('command-cancelled'); }
  async request(method,params={}, {signal}={}) {
    signal?.throwIfAborted();
    if(method==='status'||method==='select-active'){await this.scan();return this.status();}
    if(method==='stop'){await this.stop();return {stopped:true};}
    if(method==='start'){
      while(this.scanning)await pause(5);
      const p=await this.read();if(!roomPhases.includes(p.phase))throw new Error('resume-needs-room');
      if(this.lastSession!==params.sessionId)this.seen.clear();this.lastSession=params.sessionId;
      this.sessionId=params.sessionId;this.running=true;this.current=null;this.phase=p.phase;this.manual=false;
      this.runAbort=new AbortController();this.answerMode=params.answerMode;
      while (this.scanning) await pause(5);
      await this.scan();return {started:true};
    }
    const combined=signal?AbortSignal.any([signal,this.runAbort?.signal ?? AbortSignal.abort()]):this.runAbort?.signal;
    this.ensure(combined,params.sessionId);
    if(method==='search')return this.search(params,combined);
    if(method==='submit'){if(this.submitting)throw new Error('already-claimed');this.submitting=true;try{return await this.submit(params,combined);}finally{this.submitting=false;}}
    throw new Error('unknown-method');
  }
  async search(q,signal) {
    if(this.answerMode==='api')throw new Error('google-disabled');
    let page, lensContext;
    const lens = Boolean(q.imageUrl);
    const abort=()=>{if(page)void page.close().catch(()=>{});};
    signal.addEventListener('abort',abort,{once:true});
    try {
      page=await this.context.newPage();this.searches.add(page);this.ensure(signal,q.sessionId);
      await this.page.bringToFront();
      this.notify('search-status',{sessionId:q.sessionId,questionId:q.questionId,stage:lens?'lens-loading':'loading',readerVersion:this.version});
      const url = playwrightSearchUrl(q);
      const prompt = new URL(url).searchParams.get('q');
      await page.goto(lens ? lensSearchUrl(q.imageUrl) : url, { waitUntil:'domcontentloaded', timeout:15000 });
      while(true){
        this.ensure(signal,q.sessionId);
        const current = new URL(page.url());
        if (!isGoogleSearchPage(current)) {
          this.notify('search-status',{sessionId:q.sessionId,questionId:q.questionId,stage:'blocked'});
          return null;
        }
        let data;
        try { data = await page.evaluate(googleReader(lens)); }
        catch (error) {
          this.ensure(signal,q.sessionId);
          if (!/execution context was destroyed|cannot find context/i.test(error.message)) throw error;
          await pause(200); continue;
        }
        this.ensure(signal,q.sessionId);
        if(data.blocked){this.notify('search-status',{sessionId:q.sessionId,questionId:q.questionId,stage:'blocked'});return null;}
        if (lens && !lensContext) {
          const next = lensPromptUrl(page.url(), prompt);
          if (next) {
            lensContext = new URL(next).searchParams.get('vsrid');
            this.notify('search-status',{sessionId:q.sessionId,questionId:q.questionId,stage:'lens-followup',readerVersion:this.version});
            await page.goto(next, {waitUntil:'domcontentloaded',timeout:15000});
          }
          await pause(200); continue;
        }
        if (lens && !matchesLensPrompt(page.url(), lensContext, prompt)) {
          await pause(200); continue;
        }
        const blocks=data.blocks.filter(b=>b.kind==='ai-overview'),labels=data.labels??[];
        const answer=lens?matchLensAnswer(q,blocks,labels):matchPlaywrightEvidence(q,blocks);
        const excerpt=((lens && labels[0]) || blocks[0]?.text || '').slice(0,800);
        this.notify('search-status',{sessionId:q.sessionId,questionId:q.questionId,stage:answer?'matched':blocks.length?'ambiguous':'no-overview',excerpt,readerVersion:this.version});
        if(answer){this.notify('search-evidence',{sessionId:q.sessionId,questionId:q.questionId,kind:lens?'lens':'ai-overview',ids:answer.ids,text:answer.text,texts:answer.ids?answer.ids.map(id=>q.options.find(o=>o.id===id)?.text??id):[answer.text],excerpt});return answer;}
        await pause(200);
      }
    }finally{signal.removeEventListener('abort',abort);if(page){this.searches.delete(page);await page.close().catch(()=>{});}}
  }
  async submit(command,signal) {
    const sid=command.sessionId;this.ensure(signal,sid);
    if(this.executing||this.manual||this.current?.id!==command.questionId||this.current.submitted)throw new Error('stale-question');
    const claimed={...this.current};
    const before=await this.read();this.ensure(signal,sid);
    if(this.current?.id!==claimed.id||before.phase!=='question'||before.fingerprint!==claimed.fingerprint)throw new Error('stale-question');
    const answer=validateAnswer({...before,sessionId:sid,questionId:command.questionId,detectedAt:performance.now()},command.answer);
    if(!answer)throw new Error('invalid-answer');
    const check=async()=>{this.ensure(signal,sid);const fresh=await this.read();this.ensure(signal,sid);if(this.manual||this.current?.id!==claimed.id||fresh.phase!=='question'||fresh.fingerprint!==claimed.fingerprint)throw new Error('stale-question');return fresh;};
    const click=async locator=>{
      await check();if(await locator.count()!==1)throw new Error('choice-target-mismatch');
      await locator.click({trial:true,timeout:1000});await check();
      const box=await locator.boundingBox();this.ensure(signal,sid);if(!box)throw new Error('choice-target-mismatch');
      const point={x:box.x+box.width/2,y:box.y+box.height/2};
      const verified=await locator.evaluate((node,point)=>{const top=document.elementFromPoint(point.x,point.y);return Boolean(top&&(top===node||node.contains(top)));},point);
      await check();if(!verified)throw new Error('choice-target-mismatch');
      await this.page.mouse.click(point.x,point.y);
    };
    const choice=id=>this.page.locator(`[data-functional-selector="answer-${id.charCodeAt(0)-65}"]`);
    this.executing=true;
    try {
      await this.page.evaluate(()=>{window.__kahootExecuting=true;});await check();
      if(before.kind==='text') {
        const input = this.page.locator('[data-functional-selector="text-answer-input"]');
        const limit = await input.evaluate(node => node.maxLength, undefined, {timeout:1000});
        if (limit >= 0 && answer.text.length > limit) throw new Error('text-too-long');
        await check();
        await input.fill(answer.text,{timeout:1000});
        if (await input.inputValue({timeout:1000}) !== answer.text) throw new Error('text-unconfirmed');
        await check();
        await click(this.page.locator('[data-functional-selector="text-answer-submit"]'));
      }else if(before.kind==='multiple') {
        for(const option of before.options){
          await check();const control=choice(option.id),checkbox=control.locator('input[type="checkbox"]');
          if(await checkbox.count()!==1)throw new Error('unknown-selection-state');
          const wanted=answer.ids.includes(option.id);
          if(await checkbox.isChecked()!==wanted)await click(control);
          await check();if(await checkbox.isChecked()!==wanted)throw new Error('selection-unconfirmed');
        }
        await click(this.page.locator('[data-functional-selector="multi-select-submit-button"]'));
      }else if(before.kind==='order') {
        const cards=this.page.locator('[data-functional-selector^="draggable-jumble-card-"]');
        for(let position=0;position<answer.ids.length;position++) {
          await check();const desired=before.options.find(o=>o.id===answer.ids[position]).text;
          const texts=(await cards.allTextContents()).map(t=>t.replace(/\s+/g,' ').trim()),index=texts.indexOf(desired);
          if(index<position||texts.lastIndexOf(desired)!==index)throw new Error('order-mismatch');
          for(let step=index;step>position;step--){await check();await cards.nth(step).focus({timeout:1000});this.ensure(signal,sid);await this.page.keyboard.press('ArrowUp');}
        }
        await check();
        const final=(await cards.allTextContents()).map(t=>t.replace(/\s+/g,' ').trim());
        if(JSON.stringify(final)!==JSON.stringify(answer.ids.map(id=>before.options.find(o=>o.id===id).text)))throw new Error('order-unconfirmed');
        await click(this.page.locator('[data-functional-selector="jumble-submit-button"]'));
      }else {
        const id=answer.ids[0],option=before.options.find(o=>o.id===id);
        this.notify('choice-target',{sessionId:sid,questionId:command.questionId,id,text:option.text});
        await click(choice(id));
      }
      this.ensure(signal,sid);
      for(let n=0;n<10;n++){const p=await this.read();this.ensure(signal,sid);if(p.answerAcknowledged===true){if(this.current?.id===claimed.id)this.current.submitted=true;return {submitted:true};}await pause(100);}
      throw new Error('submit-unconfirmed');
    }finally{this.executing=false;await this.page?.evaluate(()=>{window.__kahootExecuting=false;}).catch(()=>{});}
  }
  async stop(){this.running=false;this.runAbort?.abort();this.current=null;this.sessionId=null;await Promise.allSettled([...this.searches].map(p=>p.close()));this.searches.clear();}
  async close(){if(this.closing)return this.closing;this.closing=(async()=>{clearInterval(this.timer);await this.stop();const was=this.connected;this.connected=false;const browser=this.browser;this.browser=null;await browser?.close().catch(()=>{});if(was)this.emit('disconnected');})();try{await this.closing;}finally{this.closing=null;}}
}
