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
