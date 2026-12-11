import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {BrowserRouter} from '../src/browser/router.mjs';
class Peer extends EventEmitter{connected=true;calls=[];code='pair';port=43127;request(method){this.calls.push(method);return method;}rotateCode(){return 'new';}async close(){this.connected=false;}}
test('browser router isolates inactive transport events and routes commands only to chosen peer',async()=>{
 const extension=new Peer(),playwright=new Peer(),router=new BrowserRouter(extension,playwright),events=[];
 router.on('event',e=>events.push(e));
 assert.equal(router.request('status'),'status');assert.deepEqual(extension.calls,['status']);assert.deepEqual(playwright.calls,[]);
 playwright.emit('event','ignored');extension.emit('event','extension');router.select('playwright');extension.emit('event','ignored');playwright.emit('event','playwright');
 assert.deepEqual(events,['extension','playwright']);assert.equal(router.code,'pair');assert.equal(router.port,43127);
 router.request('submit');assert.deepEqual(playwright.calls,['submit']);assert.throws(()=>router.select('bad'));
 await router.close();assert.equal(extension.connected,false);assert.equal(playwright.connected,false);
});

test('Playwright switch requires a successful extension Stop acknowledgement, and failure preserves current route',async()=>{
 const extension=new Peer(),playwright=new Peer(),router=new BrowserRouter(extension,playwright);
 extension.request=async method=>{extension.calls.push(method);return {stopped:true};};
 await router.switchTo('playwright');assert.equal(router.mode,'playwright');assert.deepEqual(extension.calls,['stop']);
 router.select('extension');extension.request=async()=>({stopped:false});await assert.rejects(router.switchTo('playwright'),/Chưa xác nhận/);assert.equal(router.mode,'extension');
 const calls=[];extension.request=async(method,params,options)=>{calls.push({method,params,options});return {stopped:true};};await router.switchTo('mouse');await router.request('start',{sessionId:'mouse-session'});assert.equal(calls.at(-1).params.inputMode,'mouse');await router.request('submit');assert.equal(calls.at(-1).options.allowMouse,true);router.select('extension');await router.request('start',{sessionId:'debug-session'});assert.equal(calls.at(-1).params.inputMode,'debugger');
});
