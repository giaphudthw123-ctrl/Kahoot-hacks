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

test('Google typed answers preserve negative/decimal numbers and remove formatting, without requesting option labels',()=>{
 const q={kind:'text',prompt:'Nhập kết quả tính toán',options:[]};
 for(const [text,expected]of [['Đáp án đúng là: **Hà Nội**','Hà Nội'],['✅ **-12.34**','-12.34'],['Đáp án đúng là -5','-5'],['-5','-5'],['0.25','0.25']])assert.deepEqual(matchPlaywrightEvidence(q,[{kind:'ai-overview',text}]),{text:expected});
 const query=new URL(playwrightSearchUrl(q)).searchParams.get('q');assert.match(query,/nội dung đáp án/);assert.doesNotMatch(query,/A, B, C, D/);
});

test('typed-answer parser does not send an AI request for missing A/B/C/D choices as the answer',()=>{
 assert.equal(matchPlaywrightEvidence({kind:'text',prompt:'Điền chữ',options:[]},[{kind:'ai-overview',text:'Bạn chưa cung cấp các đáp án A, B, C, D.'}]),null);
});

test('Google maps a Vietnamese true/false verdict to the actual option IDs', () => {
 const q = { kind: 'boolean', prompt: 'Mệnh đề về Keith Haring', options: [{id:'A',text:'Sai'}, {id:'B',text:'Đúng'}] };
 const overview = text => ({ kind: 'ai-overview', text });
 for (const text of ['AI Overview\nMệnh đề này là **đúng**.', 'Nhận định này là Đúng.\nGiải thích: ...', 'Kết luận: True']) {
  assert.deepEqual(matchPlaywrightEvidence(q, [overview(text)]), {ids:['B']});
 }
 for (const text of ['Mệnh đề này là đúng hoặc sai.', 'Có thể đúng.', 'A. Đúng']) {
  assert.equal(matchPlaywrightEvidence(q, [overview(text)]), null);
 }
 assert.equal(matchPlaywrightEvidence(q, [overview('Kết luận: True'), overview('Kết luận: False')]), null);
 assert.match(new URL(playwrightSearchUrl(q)).searchParams.get('q'), /chỉ trả về Đúng hoặc Sai/i);
});

test('Google accepts a short typed answer after an explicit heading on its own line', () => {
 const q = { kind: 'text', prompt: 'Nhập tên thành phố', options: [] };
 const overview = text => ({kind:'ai-overview',text});
 assert.deepEqual(matchPlaywrightEvidence(q,[overview('AI Overview\n**Đáp án:**\n**Hà Nội**\nGiải thích: Việt Nam.')]),{text:'Hà Nội'});
 assert.equal(matchPlaywrightEvidence(q,[overview('Đáp án:\nGiải thích: Chưa rõ')]),null);
});

test('Google typed answers use one primary answer and preserve meaningful parentheses', () => {
 const q = { kind: 'text', prompt: 'Bức họa huyền thoại này có tên là gì?', options: [] };
 const answer = text => matchPlaywrightEvidence(q, [{ kind: 'ai-overview', text }]);
 assert.deepEqual(answer('Thông tin tổng quan do AI tạo\nMona Lisa (hoặc La Gioconda).\nĐang tải...'), {text:'Mona Lisa'});
 assert.deepEqual(answer('**Mona Lisa** (also known as La Gioconda).'), {text:'Mona Lisa'});
 assert.deepEqual(answer('Fury (2014).'), {text:'Fury (2014)'});
 assert.equal(answer('Mona Lisa hoặc The Last Supper'), null);
 const query = new URL(playwrightSearchUrl(q)).searchParams.get('q');
 assert.match(query, /Chỉ trả về đúng một đáp án/);
 assert.match(query, /tên gọi khác/);
 assert.match(query.split('\n').at(-1), /^Chỉ trả về/);
});

test('Google order accepts a complete sequence of labels and keeps the stated order', () => {
 const q = {kind:'order', prompt:'Xếp theo thứ tự', options:[...options, {id:'D',text:'Four'}]};
 const overview = text => ({kind:'ai-overview',text});
 for (const text of ['Thứ tự đúng là: **d**, **b**, **a**, **c**.', 'Correct order: D B A C', 'D-B-A-C', 'DBAC', 'Kết quả:\nD → B → A → C']) {
  assert.deepEqual(matchPlaywrightEvidence(q,[overview(text)]),{ids:['D','B','A','C']},text);
 }
 for (const text of ['D, D, A, C','D B A','D B A Z','Chọn D, sau đó B, A, C','D, B, A, C hoặc A, B, C, D']) {
  assert.equal(matchPlaywrightEvidence(q,[overview(text)]),null,text);
 }
 assert.equal(matchPlaywrightEvidence(q,[overview('D B A C'),overview('A B C D')]),null);
 const query=new URL(playwrightSearchUrl(q)).searchParams.get('q');
 assert.match(query,/Chỉ trả về ký tự A B C D theo thứ tự đúng/);
 assert.match(query,/mỗi ký tự đúng một lần/i);
});

test('Google puzzle reads the first sequence before additional overview prose', () => {
 const q = {kind:'order', prompt:'Jean-Michel ______.', options:['BA','SQUA','I','AT'].map((text,index)=>({id:'ABCD'[index],text}))};
 const blocks = [{kind:'ai-overview', text:'Thông tin tổng quan do AI tạo\nA, B, C, D\nNếu muốn tìm hiểu thêm về Jean-Michel Basquiat, bạn có thể cho mình biết:'}];
 assert.deepEqual(matchPlaywrightEvidence(q,blocks),{ids:['A','B','C','D']});
});

test('Lens identification requires a unique label or an explicit answer', async () => {
 const {matchLensAnswer} = await import('../extension/google-answers.mjs');
 const {lensSearchUrl, lensPromptUrl} = await import('../extension/image-search.mjs');
 const q={kind:'text',prompt:'Bức họa huyền thoại này có tên là gì?',options:[]};
 assert.deepEqual(matchLensAnswer(q,[],['Mona Lisa']),{text:'Mona Lisa'});
 assert.equal(matchLensAnswer(q,[],['Mona Lisa','The Last Supper']),null);
 const compare={kind:'boolean',prompt:'Nhìn ảnh. Đây đúng là tranh của Leonardo?',options:[{id:'A',text:'Đúng'},{id:'B',text:'Sai'}]};
 assert.equal(matchLensAnswer(compare,[],['Mona Lisa']),null);
 const prompt = 'Câu hỏi\nChỉ trả về Đúng hoặc Sai.';
 const result = new URL(lensPromptUrl('https://www.google.com/search?vsrid=example&lns_surface=4',prompt));
 assert.equal(result.searchParams.get('vsrid'),'example');
 assert.equal(result.searchParams.get('lns_surface'),'4');
 assert.equal(result.searchParams.get('q'),prompt);
 assert.equal(lensPromptUrl('https://www.google.com/search',prompt),null);
 const url=new URL(lensSearchUrl('https://media.kahoot.it/image.png',q.prompt));
 assert.equal(url.origin,'https://lens.google.com');
 assert.equal(url.searchParams.get('url'),'https://media.kahoot.it/image.png');
 assert.throws(()=>lensSearchUrl('http://127.0.0.1/test'),/image-unavailable/);
});
