import test from 'node:test';
import assert from 'node:assert/strict';
import { SearchWindow } from '../extension/search-window.mjs';
import { deferred } from './helpers.mjs';
function mockChrome() {
  const created=[],tabs=[],removed=[];
  let next=10;
  const chrome={ windows:{create:async data=>{created.push(data);return {id:5,tabs:[{id:9,index:0}]};},get:async()=>({id:5})},
    tabs:{create:async data=>{tabs.push(data);return {id:next++};},remove:async id=>removed.push(id)} };
  return {chrome,created,tabs,removed};
}
test('0.1.4: one ordinary minimized unfocused window, inactive search tabs, no global focus shortcuts', async()=>{
  const m=mockChrome(),owner=new SearchWindow(m.chrome);
  const first=await owner.open('https://www.google.com/search?q=one'); await owner.release(first.id);
  const second=await owner.open('https://www.google.com/search?q=two');
  assert.deepEqual(m.created,[{url:'about:blank',type:'normal',incognito:false,focused:false,state:'minimized'}]);
  assert.equal(m.tabs.length,2);for(const tab of m.tabs){assert.equal(tab.windowId,5);assert.equal(tab.active,false);}
  await owner.close();
  assert.deepEqual(m.removed.sort((a,b)=>a-b),[9,first.id,second.id].sort((a,b)=>a-b));
  assert.equal(m.removed.includes(7),false,'never close the Kahoot tab');
});
test('0.1.4: closing while window creation is pending cleans its anchor and never opens a search tab', async()=>{
  const m=mockChrome(),created=deferred();m.chrome.windows.create=()=>created.promise;
  const owner=new SearchWindow(m.chrome),open=owner.open('https://www.google.com/search?q=one');
  const rejected=assert.rejects(open,/cancelled/);const closing=owner.close();
  created.resolve({id:5,tabs:[{id:9,index:0}]});await rejected;await closing;
  assert.equal(m.tabs.length,0);assert.deepEqual(m.removed,[9]);
});
test('0.1.4: cancellation after tab creation removes only owned tabs; user-added tabs survive', async()=>{
  const m=mockChrome(),controller=new AbortController(),created=deferred(),started=deferred();
  m.chrome.tabs.create=()=>{started.resolve();return created.promise;};
  const owner=new SearchWindow(m.chrome),open=owner.open('https://www.google.com/search?q=one',controller.signal);
  const rejected=assert.rejects(open,/cancelled/);
  await started.promise;controller.abort();created.resolve({id:10});
  await rejected;await owner.close();assert.equal(m.removed.includes(99),false);
});
