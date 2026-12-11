import test from 'node:test';
import assert from 'node:assert/strict';
import { matchEvidence, searchUrl } from '../extension/search.mjs';
import { question } from './helpers.mjs';

test('FR-04: search query contains question/labels without room identifiers or keys', () => {
  const q = { ...question(), pin: 'secret-pin', apiKey: 'secret-key', nickname: 'secret-name' };
  const url = new URL(searchUrl(q));
  assert.equal(url.origin, 'https://www.google.com');
  assert.match(url.searchParams.get('q'), /B\. Hà Nội/);
  for (const word of ['secret-pin', 'secret-key', 'secret-name']) assert.equal(url.href.includes(word), false);
});
test('FR-04: direct answer text maps to option ID, not a letter scraped from a page', () => {
  assert.deepEqual(matchEvidence(question(), [{ kind: 'direct', text: 'Hà Nội là thủ đô Việt Nam.' }]), { ids: ['B'] });
});
test('FR-04: an ordinary snippet requires an explicit answer cue', () => {
  assert.equal(matchEvidence(question(), [{ kind: 'snippet', text: 'Hà Nội và những điều thú vị' }]), null);
  assert.deepEqual(matchEvidence(question(), [{ kind: 'snippet', text: 'Thủ đô Việt Nam là gì? Đáp án đúng là: Hà Nội.' }]), { ids: ['B'] });
});
test('FR-04: conflicts, all choices and unsupported reasoning remain unknown', () => {
  assert.equal(matchEvidence(question(), [{ kind: 'direct', text: 'Huế hay Hà Nội?' }]), null);
  assert.equal(matchEvidence(question(), [{ kind: 'direct', text: 'Huế' }, { kind: 'direct', text: 'Hà Nội' }]), null);
  for (const kind of ['multiple', 'text', 'order', 'survey']) assert.equal(matchEvidence(question({ kind }), [{ kind: 'direct', text: 'Hà Nội' }]), null);
});
test('FR-04: negation requires reasoning; do not treat a matching word as the answer', () => {
  assert.equal(matchEvidence(question({ prompt: 'Which is not a capital?' }), [{ kind: 'direct', text: 'Hà Nội' }]), null);
  assert.equal(matchEvidence(question(), [{ kind: 'direct', text: 'Huế không phải thủ đô.' }]), null);
});

test('0.1.2: AI Overview maps explicit text or letter with matching text to prefixed options', () => {
  const q = question({ prompt: 'She _____ to school every morning at 7 a.m.', options: [
    { id: 'A', text: 'A. go' }, { id: 'B', text: 'B. goes' }, { id: 'C', text: 'C. is going' }, { id: 'D', text: 'D. going' },
  ] });
  for (const text of ['Đáp án đúng là: B. goes.', 'The correct answer is goes.', 'Thông tin tổng quan do AI tạo\ngoes.\nShe is singular.']) {
    assert.deepEqual(matchEvidence(q, [{ kind: 'ai-overview', text }]), { ids: ['B'] });
  }
  for (const text of ['A. go B. goes C. is going D. going', 'Đáp án đúng là: A. goes.', 'Đáp án đúng là: B. goes hoặc D. going.', 'Có thể chọn goes.']) {
    assert.equal(matchEvidence(q, [{ kind: 'ai-overview', text }]), null);
  }
  assert.equal(matchEvidence(q, [{ kind: 'ai-overview', text: 'Đáp án đúng là: B. goes.' }, { kind: 'ai-overview', text: 'Đáp án đúng là: D. going.' }]), null);
});

test('0.1.2: boolean AI answer requires an answer statement or exact first answer sentence', () => {
  const q = question({ kind: 'boolean', options: [{ id: 'A', text: 'Đúng' }, { id: 'B', text: 'Sai' }] });
  assert.deepEqual(matchEvidence(q, [{ kind: 'ai-overview', text: 'Đáp án đúng là Đúng.' }]), { ids: ['A'] });
  assert.deepEqual(matchEvidence(q, [{ kind: 'ai-overview', text: 'Sai.\nGiải thích bên dưới.' }]), { ids: ['B'] });
  assert.equal(matchEvidence(q, [{ kind: 'ai-overview', text: 'Câu hỏi gồm hai lựa chọn đúng hoặc sai.' }]), null);
});

const musicQuestion = () => question({ prompt: '7. _____ she _____ to music every evening?', options: [
  { id: 'A', text: 'A. Does, listen' }, { id: 'B', text: 'B. Do, listen' },
  { id: 'C', text: 'C. Is, listening' }, { id: 'D', text: 'D. Are, listening' },
] });
test('0.1.3 regression: Google AI A must beat an unrelated direct snippet D', () => {
  const blocks = [{kind:'direct',text:'Are, listening'}, {kind:'ai-overview',text:'Thông tin tổng quan do AI tạo\nĐáp án đúng là A. Does, listen.\nCâu hoàn chỉnh: Does she listen to music every evening?'}];
  assert.deepEqual(matchEvidence(musicQuestion(),blocks),{ids:['A']});
});
test('0.1.3 regression: an isolated direct snippet D cannot answer the music question before AI loads', () => {
  assert.equal(matchEvidence(musicQuestion(),[{kind:'direct',text:'Are, listening'}]),null);
});

test('0.1.6 regression: explicit C is running must not be rejected because D running is a substring',()=>{
 const q=question({prompt:'14. Look! The dog _____ after the cat!',options:[{id:'A',text:'A. run'},{id:'B',text:'B. runs'},{id:'C',text:'C. is running'},{id:'D',text:'D. running'}]});
 const overview='Thông tin tổng quan do AI tạo\n✅ Đáp án đúng là: C. is running\nGiải thích: Look! diễn tả hành động hiện tại.';
 assert.deepEqual(matchEvidence(q,[{kind:'ai-overview',text:overview}]),{ids:['C']});
});
test('0.1.6: nested option text uses longest complete leading answer, without ignoring conflicts',()=>{
 const q=question({options:[{id:'A',text:'run'},{id:'B',text:'runs'},{id:'C',text:'is running'},{id:'D',text:'running'}]});
 for(const text of ['Đáp án đúng là C. is running','Đáp án đúng là is running','Đáp án đúng là D. running']){
  assert.deepEqual(matchEvidence(q,[{kind:'ai-overview',text}]),{ids:[text.includes('D.')?'D':'C']});
 }
 for(const text of ['Đáp án đúng là D. is running','Đáp án đúng là C. is running hoặc D. running','Đáp án đúng là có thể C. is running'])assert.equal(matchEvidence(q,[{kind:'ai-overview',text}]),null);
});
test('0.1.6 regression: bare emoji D label disambiguates is, cleaning from is cleaning',()=>{
 const q=question({prompt:'16. She _____ not _____ her room at the moment.',options:[{id:'A',text:'A. clean'},{id:'B',text:'B. cleans'},{id:'C',text:'C. is cleaning'},{id:'D',text:'D. is, cleaning'}]});
 for(const text of ['Thông tin tổng quan do AI tạo\n✅ D. is, cleaning\nGiải thích: at the moment.', '✅ Đáp án đúng là: D. is, cleaning', '✅ d. is, cleaning'])assert.deepEqual(matchEvidence(q,[{kind:'ai-overview',text}]),{ids:['D']});
 assert.equal(matchEvidence(q,[{kind:'ai-overview',text:'Đáp án đúng là is cleaning'}]),null,'unlabeled identical normalized options remain ambiguous');
 assert.equal(matchEvidence(q,[{kind:'ai-overview',text:'✅ B. is, cleaning'}]),null,'wrong label/content must not be accepted');
});

test('0.1.7: exact markdown AI labels retain A and B, contradictory content is rejected',()=>{
 assert.deepEqual(matchEvidence(musicQuestion(),[{kind:'ai-overview',text:'✅ **A. Does, listen**'}]),{ids:['A']});
 const q=question({prompt:'5. The sun ______ in the east.',options:[{id:'A',text:'A. rise'},{id:'B',text:'B. rises'},{id:'C',text:'C. is rising'},{id:'D',text:'D. rising'}]});
 assert.deepEqual(matchEvidence(q,[{kind:'ai-overview',text:'✅ **B. rises**'}]),{ids:['B']});
 assert.equal(matchEvidence(q,[{kind:'ai-overview',text:'✅ **A. rises**'}]),null);
});

const coffeeQuestion=()=>question({prompt:'3. _____ you _____ coffee every day?',options:[{id:'A',text:'A. Do, drink'},{id:'B',text:'B. Does, drink'},{id:'C',text:'C. Are, drinking'},{id:'D',text:'D. Is, drinking'}]});
const highlightedCoffee='Thông tin tổng quan do AI tạo\n✅\n[Bắt đầu phần được đánh dấu]\nA. Do, drink\n[Kết thúc phần được đánh dấu]\nGiải thích:\nDấu hiệu nhận biết: Cụm từ "every day" diễn tả thói quen.\nCâu hoàn chỉnh: Do you drink coffee every day?\nTrung Tâm Anh Ngữ ILA';
test('0.1.8: screenshot highlighted wrappers do not hide the leading answer A',()=>{
 assert.deepEqual(matchEvidence(coffeeQuestion(),[{kind:'ai-overview',text:highlightedCoffee}]),{ids:['A']});
});
test('0.1.8: isolated check mark and highlight accessibility labels are skipped, not answer text',()=>{
 const q=coffeeQuestion();
 for(const text of ['AI Overview\n✅\n[Start of highlighted text]\nA. Do, drink\n[End of highlighted text]\nExplanation: repeated habit.', 'Thông tin tổng quan do AI tạo\n✅\nA. Do, drink\nGiải thích: Do là trợ động từ.'])assert.deepEqual(matchEvidence(q,[{kind:'ai-overview',text}]),{ids:['A']});
 for(const text of ['Thông tin tổng quan do AI tạo\n✅\n[Bắt đầu phần được đánh dấu]\n[Kết thúc phần được đánh dấu]', 'Thông tin tổng quan do AI tạo\nGiải thích:\nA. Do, drink', '✅\n[Bắt đầu phần được đánh dấu]\nB. Do, drink\n[Kết thúc phần được đánh dấu]'])assert.equal(matchEvidence(q,[{kind:'ai-overview',text}]),null);
});


test('0.1.8: search requests only the answer label and accepts bare highlighted B',()=>{
 const q=question({prompt:'8. I ______ not ______ to school today because I’m sick.',options:[{id:'A',text:'A. go'},{id:'B',text:'B. am, going'},{id:'C',text:'C. goes'},{id:'D',text:'D. am, go'}]});
 const query=new URL(searchUrl(q)).searchParams.get('q');
 assert.equal(query,`${q.prompt} | A. go | B. am, going | C. goes | D. am, go\nChọn đáp án đúng.\nChỉ trả về một ký tự trong A B C D.`);
 assert.deepEqual(matchEvidence(q,[{kind:'ai-overview',text:'Thông tin tổng quan do AI tạo\n✅\n[Bắt đầu phần được đánh dấu]\nB\n[Kết thúc phần được đánh dấu]'}]),{ids:['B']});
});
