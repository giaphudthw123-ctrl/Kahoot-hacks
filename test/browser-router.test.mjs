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
