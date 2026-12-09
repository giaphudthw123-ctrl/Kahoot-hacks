import test from 'node:test';
import assert from 'node:assert/strict';
import { SearchTabs } from '../extension/search-window.mjs';
import { deferred } from './helpers.mjs';
function mockChrome() {
  const created=[],removed=[];
  let next=10;
  const chrome={ windows:{create:()=>{throw new Error('must not create windows');}},tabs:{
    get:async id=>({id,windowId:5,url:'https://kahoot.it/gameblock'}),
    create:async data=>{created.push(data);return {id:next++};}, remove:async id=>removed.push(id),
  }};
  return {chrome,created,removed};
}
test('0.1.5: Google tabs use the selected Kahoot window, inactive, with no blank anchor or new window',async()=>{
 const m=mockChrome(),owner=new SearchTabs(m.chrome,7);
 const first=await owner.open('https://www.google.com/search?q=one');await owner.release(first.id);
 const second=await owner.open('https://www.google.com/search?q=two');await owner.close();
 assert.equal(m.created.length,2);
 for(const data of m.created){assert.equal(data.windowId,5);assert.equal(data.openerTabId,7);assert.equal(data.active,false);assert.notEqual(data.url,'about:blank');}
 assert.deepEqual(m.removed,[first.id,second.id]);assert.equal(m.removed.includes(7),false);
});
test('0.1.5: close while tab creation is pending removes only the late app-owned tab',async()=>{
 const m=mockChrome(),started=deferred(),created=deferred();
 m.chrome.tabs.create=()=>{started.resolve();return created.promise;};
 const owner=new SearchTabs(m.chrome,7),opening=owner.open('https://www.google.com/search?q=one');
 const rejected=assert.rejects(opening,/cancelled/);await started.promise;const closing=owner.close();
 created.resolve({id:10});await rejected;await closing;assert.deepEqual(m.removed,[10]);
});
test('0.1.5: abort removes the created tab and rejects tabs whose selected page left Kahoot',async()=>{
 const m=mockChrome(),started=deferred(),created=deferred(),abort=new AbortController();
 m.chrome.tabs.create=()=>{started.resolve();return created.promise;};
 const owner=new SearchTabs(m.chrome,7),opening=owner.open('https://www.google.com/search?q=one',abort.signal);
 const rejected=assert.rejects(opening,/cancelled/);await started.promise;abort.abort();created.resolve({id:10});await rejected;await owner.close();assert.deepEqual(m.removed,[10]);
 const other=mockChrome();other.chrome.tabs.get=async()=>({windowId:6,url:'https://example.test'});
 await assert.rejects(new SearchTabs(other.chrome,7).open('https://www.google.com/search?q=one'),/wrong-tab/);assert.equal(other.created.length,0);
});
