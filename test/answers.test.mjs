import test from 'node:test';
import assert from 'node:assert/strict';
import { isSolvable, validateAnswer, fallbackAnswer } from '../src/core/answers.mjs';
import { question } from './helpers.mjs';

test('AC-04: reject outside IDs, duplicates, extra properties and multiple single answers', () => {
  for (const answer of [{ ids: ['C'] }, { ids: ['A', 'A'] }, { ids: ['A', 'B'] },
    { ids: [] }, { ids: ['A'], script: 'click()' }, { text: 'A' }]) {
    assert.equal(validateAnswer(question(), answer), null);
  }
  assert.deepEqual(validateAnswer(question(), { ids: ['B'] }), { ids: ['B'] });
});

test('AC-04: text is trimmed, nonempty and bounded', () => {
  const q = question({ kind: 'text', options: [] });
  assert.deepEqual(validateAnswer(q, { text: ' Hà Nội ' }), { text: 'Hà Nội' });
  assert.equal(validateAnswer(q, { text: ' ' }), null);
  assert.equal(validateAnswer(q, { text: 'x'.repeat(2001) }), null);
  assert.equal(validateAnswer(q, { text: 'Hà Nội', ids: ['A'] }), null);
});

test('AC-04: order requires a full permutation and multiple honors bounds', () => {
  const order = question({ kind: 'order' });
  assert.equal(validateAnswer(order, { ids: ['B'] }), null);
  assert.deepEqual(validateAnswer(order, { ids: ['B', 'A'] }), { ids: ['B', 'A'] });
  const multi = question({ kind: 'multiple', minSelections: 2, maxSelections: 2 });
  assert.equal(validateAnswer(multi, { ids: ['A'] }), null);
  assert.deepEqual(validateAnswer(multi, { ids: ['A', 'B'] }), { ids: ['A', 'B'] });
});

test('AC-08: incomplete, media, survey and unknown types must be manual', () => {
  for (const patch of [{ prompt: '' }, { hasMedia: true }, { kind: 'survey' },
    { kind: 'unsupported' }, { options: [] }, { expiresAt: NaN },
    { options: [{ id: 'A', text: 'one' }, { id: 'A', text: 'two' }] },
    { kind: 'multiple', minSelections: 3 }, { detectedAt: undefined }]) {
    const q = question(patch);
    assert.equal(isSolvable(q), false);
    assert.equal(fallbackAnswer(q), null);
  }
});

test('AC-06: random fallback remains valid for all selectable types', () => {
  for (const kind of ['single', 'boolean', 'multiple', 'order']) {
    const q = question({ kind });
    for (const value of [0, 0.3, 0.999999]) {
      const result = fallbackAnswer(q, () => value);
      assert.deepEqual(validateAnswer(q, result), result);
    }
  }
  assert.equal(fallbackAnswer(question({ kind: 'text' })), null);
});
