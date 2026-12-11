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

test('history: delete only the newly tagged search URL, before closing the tab',async()=>{
 const m=mockChrome(),order=[],errors=[];
 m.chrome.history={deleteUrl:async value=>order.push(['history',value.url])};
 m.chrome.tabs.remove=async id=>order.push(['close',id]);
 const owner=new SearchTabs(m.chrome,7,()=>errors.push(true));
 const original='https://www.google.com/search?q=Do+you+drink';
 const tab=await owner.open(original),tagged=m.created[0].url;
 assert.notEqual(tagged,original);assert.equal(new URL(tagged).searchParams.get('q'),'Do you drink');
 const final=new URL(tagged);final.searchParams.set('source','hp');m.chrome.tabs.get=async()=>({url:final.href});
 await owner.release(tab.id);await owner.release(tab.id);
 assert.deepEqual(order,[['history',tagged],['history',final.href],['close',tab.id]]);
 assert.equal(order.some(x=>x[1]===original),false);assert.deepEqual(errors,[]);
});
test('history: cleanup failure still closes tab and never deletes unrelated redirect/history',async()=>{
 const m=mockChrome(),deleted=[],errors=[];
 m.chrome.history={deleteUrl:async({url})=>{deleted.push(url);throw new Error('denied');}};
 const owner=new SearchTabs(m.chrome,7,()=>errors.push(true));
 const tab=await owner.open('https://www.google.com/search?q=test');
 m.chrome.tabs.get=async()=>({url:'https://www.google.com/search?q=personal'});
 await owner.release(tab.id);
 assert.deepEqual(deleted,[m.created[0].url]);assert.deepEqual(errors,[true]);assert.deepEqual(m.removed,[tab.id]);
});

test('Lens uses the owned tab and cleans both stages without touching a later personal search', async () => {
 const m=mockChrome(), deleted=[], updated=[];
 const lens='https://lens.google.com/uploadbyurl?url=https%3A%2F%2Fmedia.kahoot.it%2Fportrait.png';
 const context='https://www.google.com/search?vsrid=image-data';
 const prompt=context+'&q=Name+the+painting';
 let current=context;
 m.chrome.tabs.get=async id=>id===7?{id,windowId:5,url:'https://kahoot.it/gameblock'}:{id,url:current};
 m.chrome.tabs.update=async (id,{url})=>{updated.push({id,url});current=url;};
 m.chrome.history={deleteUrl:async({url})=>deleted.push(url)};
 const owner=new SearchTabs(m.chrome,7);
 const tab=await owner.open(lens);
 await owner.track(tab.id);
 await owner.navigate(tab.id,prompt);
 current='https://www.google.com/search?q=personal';
 await owner.release(tab.id);
 assert.deepEqual(updated,[{id:tab.id,url:prompt}]);
 assert.deepEqual(deleted,[m.created[0].url,context,prompt]);
 assert.deepEqual(m.removed,[tab.id]);
});
