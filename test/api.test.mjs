import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessages, createApiProvider } from '../src/providers/api.mjs';
import { question } from './helpers.mjs';

const config = { endpoint: 'https://example.test/v1', model: 'test-model', apiKey: 'test-placeholder' };
const completion = answer => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }));

test('FR-03: request contains only quiz data; redirects disabled; structured answer validated', async () => {
  let request;
  const provider = createApiProvider({ ...config, fetchImpl: async (url, options) => {
    request = { url, options }; return completion({ ids: ['B'] });
  } });
  const q = question(); q.pin = 'not-for-provider'; q.nickname = 'private-name';
  assert.deepEqual(await provider(q), { ids: ['B'] });
  assert.equal(request.url, 'https://example.test/v1/chat/completions');
  assert.equal(request.options.redirect, 'error');
  assert.equal(request.options.body.includes('not-for-provider'), false);
  assert.equal(request.options.body.includes('private-name'), false);
  assert.equal(request.options.body.includes('session-1'), false);
  assert.equal(request.options.body.includes(config.apiKey), false);
});

test('FR-03: prompts distinguish answer formats and preserve multiple selection limits', () => {
  const text = buildMessages(question({ kind: 'text' }));
  assert.match(text[0].content, /\{"text":"answer"\}/);
  const multi = buildMessages(question({ kind: 'multiple', minSelections: 2 }));
  assert.equal(JSON.parse(multi[1].content).minSelections, 2);
});

test('AC-04: do not interpret prose, markdown or unknown IDs as an answer', async () => {
  for (const content of ['B', '```json\n{"ids":["B"]}\n```', '{"ids":["Z"]}']) {
    const provider = createApiProvider({ ...config, fetchImpl: async () => new Response(JSON.stringify({
      choices: [{ message: { content } }],
    })) });
    await assert.rejects(provider(question()), error =>
      ['invalid-answer', 'request-or-format-error'].includes(error.code));
  }
});

test('AC-12: reject insecure or credential-bearing endpoint config', () => {
  for (const endpoint of ['http://example.test/v1', 'https://user:secret@example.test/v1',
    'https://example.test/v1?key=secret', 'not-a-url']) {
    assert.throws(() => createApiProvider({ ...config, endpoint }), /invalid-endpoint/);
  }
});

test('AC-12: raw network errors never escape', async () => {
  const provider = createApiProvider({ ...config, fetchImpl: async () => {
    throw new Error('raw-secret-and-request-body');
  } });
  await assert.rejects(provider(question()), error => {
    assert.equal(error.message.includes('raw-secret'), false);
    return error.code === 'request-or-format-error';
  });
});

test('FR-03: HTTP errors and oversized responses return safe error codes', async () => {
  const blocked = createApiProvider({ ...config, fetchImpl: async () => new Response('blocked', { status: 403 }) });
  await assert.rejects(blocked(question()), { code: 'http-403' });
  const oversized = createApiProvider({ ...config, fetchImpl: async () => new Response('x'.repeat(65537)) });
  await assert.rejects(oversized(question()), { code: 'response-too-large' });
});

test('AC-07: already aborted request never calls fetch', async () => {
  let calls = 0;
  const provider = createApiProvider({ ...config, fetchImpl: async () => { calls++; return completion({ ids: ['B'] }); } });
  await assert.rejects(provider(question(), { signal: AbortSignal.abort() }), { code: 'cancelled' });
  assert.equal(calls, 0);
});
test('0.1.1: a provider quota error inside HTTP 200 is recognized without exposing the body', async () => {
  const provider = createApiProvider({ ...config, fetchImpl: async () => new Response(JSON.stringify({ error: { code: 'insufficient_quota', message: 'private body' } })) });
  await assert.rejects(provider(question()), error => error.code === 'quota-exceeded' && !error.message.includes('private body'));
});
