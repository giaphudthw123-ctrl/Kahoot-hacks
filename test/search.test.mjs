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
  assert.deepEqual(matchEvidence(question(), [{ kind: 'snippet', text: 'Câu hỏi về Huế. Đáp án đúng là: Hà Nội.' }]), { ids: ['B'] });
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
