import test from 'node:test';
import assert from 'node:assert/strict';
import {matchPlaywrightEvidence,playwrightSearchUrl} from '../src/browser/google-answers.mjs';
const options=[{id:'A',text:'A. One'},{id:'B',text:'B. Two'},{id:'C',text:'C. Three'}];
test('Playwright Google: explicit multi/order labels and short text, with conflicts and malformed lists rejected',()=>{
 const answer=(kind,text)=>matchPlaywrightEvidence({kind,prompt:'Question',options},[{kind:'ai-overview',text}]);
 assert.deepEqual(answer('multiple','AI Overview\n✅\nA, C'),{ids:['A','C']});
 assert.deepEqual(answer('order','Đáp án đúng là C → A → B'),{ids:['C','A','B']});
 assert.deepEqual(answer('text','Thông tin tổng quan do AI tạo\nHà Nội'),{text:'Hà Nội'});
 for(const [kind,text]of [['multiple','A, Z'],['multiple','A, A'],['order','A, B'],['order','A, A, B'],['text','Có thể Hà Nội'],['multiple','A, C hoặc B']])assert.equal(answer(kind,text),null);
 assert.equal(matchPlaywrightEvidence({kind:'text',prompt:'Question',options:[]},[{kind:'ai-overview',text:'Hà Nội'},{kind:'ai-overview',text:'Huế'}]),null);
 assert.match(new URL(playwrightSearchUrl({kind:'multiple',prompt:'Question',options})).searchParams.get('q'),/tất cả đáp án/);
});
