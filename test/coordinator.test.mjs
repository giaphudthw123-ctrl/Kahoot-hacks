import test from 'node:test';
import assert from 'node:assert/strict';
import { Coordinator } from '../src/core/coordinator.mjs';
import { question, deferred, fakeClock, flush } from './helpers.mjs';

function setup(submitOverride) {
  const api = deferred(), google = deferred(), clock = fakeClock(), calls = [], signals = {};
  const coordinator = new Coordinator({
    clock, random: () => 0,
    providers: Object.fromEntries(Object.entries({ api, google }).map(([name, d]) =>
      [name, (_q, { signal }) => { signals[name] = signal; return d.promise; }])),
    submit: async (command, context) => {
      calls.push({ command, context });
      if (submitOverride) await submitOverride(command, context);
    },
  });
  return { api, google, clock, calls, signals, coordinator };
}

for (const winner of ['api', 'google']) {
  test(`AC-03: ${winner} wins; late loser cannot submit twice`, async () => {
    const s = setup();
    const result = s.coordinator.begin(question());
    await flush();
    assert.deepEqual(Object.keys(s.signals), ['api', 'google']);
    s[winner].resolve({ ids: ['B'] });
    await flush();
    assert.equal((await result).source, winner);
    assert.equal(s.calls.length, 1);
    assert.equal(s.calls[0].context.signal.aborted, false);
    assert.equal(s.signals.api.aborted, true);
    s[winner === 'api' ? 'google' : 'api'].resolve({ ids: ['A'] });
    s.clock.tick(8000);
    await flush();
    assert.equal(s.calls.length, 1);
    assert.equal(s.clock.pending(), 0);
  });
}

test('AC-03: simultaneous results lock a single submission even while submit is pending', async () => {
  const submit = deferred(), s = setup(() => submit.promise);
  const result = s.coordinator.begin(question());
  await flush();
  s.api.resolve({ ids: ['A'] }); s.google.resolve({ ids: ['B'] });
  await flush();
  s.clock.tick(5000);
  assert.equal(s.calls.length, 1);
  submit.resolve(); await flush();
  assert.equal((await result).status, 'submitted');
});

test('AC-04: invalid or unknown result does not beat a later valid result', async () => {
  const s = setup(), result = s.coordinator.begin(question());
  s.google.resolve({ ids: ['Z'] }); await flush();
  assert.equal(s.calls.length, 0);
  s.api.resolve({ ids: ['B'] }); await flush();
  assert.equal((await result).source, 'api');
});

test('AC-05/06: no timer uses 4 seconds from detection, not provider start', async () => {
  const s = setup(); s.clock.tick(1000);
  const result = s.coordinator.begin(question());
  await flush(); s.clock.tick(2999); await flush();
  assert.equal(s.calls.length, 0);
  s.clock.tick(1); await flush();
  assert.equal((await result).source, 'random');
});

test('AC-05: known 5 second timer reserves a second; longer timers are not capped at 4 seconds', async () => {
  for (const expiresAt of [5000, 20000]) {
    const s = setup(), result = s.coordinator.begin(question({ expiresAt }));
    await flush(); s.clock.tick(expiresAt - 1001); await flush();
    assert.equal(s.calls.length, 0);
    s.clock.tick(1); await flush();
    assert.equal((await result).source, 'random');
  }
});

test('AC-06: both failed providers wait until deadline; raw errors are not returned', async () => {
  const s = setup(), result = s.coordinator.begin(question());
  s.api.reject(new Error('secret-request-body')); s.google.reject(new Error('blocked'));
  await flush(); assert.equal(s.calls.length, 0);
  s.clock.tick(4000); await flush();
  assert.deepEqual(await result, { status: 'submitted', source: 'random', answer: { ids: ['A'] } });
});

test('AC-06: no random text answer; expired questions never submit', async () => {
  const s = setup(), result = s.coordinator.begin(question({ kind: 'text' }));
  await flush(); s.clock.tick(4000);
  assert.equal((await result).reason, 'no-text-fallback');
  const expired = await s.coordinator.begin(question({ questionId: 'q2', expiresAt: 3000 }));
  assert.equal(expired.reason, 'deadline-passed');
  assert.equal(s.calls.length, 0);
});

test('AC-06: delayed event loop cannot submit after known expiry', async () => {
  const s = setup(), result = s.coordinator.begin(question({ expiresAt: 5000 }));
  await flush(); s.clock.tick(6000); await flush();
  assert.equal((await result).reason, 'expired');
  assert.equal(s.calls.length, 0);
});

for (const action of ['stop', 'manualAnswer']) {
  test(`AC-07: ${action} ignores providers that do not honor abort`, async () => {
    const s = setup(), result = s.coordinator.begin(question());
    await flush(); s.coordinator[action]();
    s.api.resolve({ ids: ['B'] }); s.google.resolve({ ids: ['A'] });
    s.clock.tick(5000); await flush();
    assert.equal((await result).status, 'cancelled');
    assert.equal(s.calls.length, 0);
    assert.equal(s.clock.pending(), 0);
  });
}

test('AC-07: stopping during submission aborts the transaction without retry', async () => {
  const submit = deferred(), s = setup(() => submit.promise);
  const result = s.coordinator.begin(question());
  s.api.resolve({ ids: ['B'] }); await flush();
  s.coordinator.stop();
  assert.equal(s.calls[0].context.signal.aborted, true);
  submit.resolve(); await flush();
  assert.equal((await result).status, 'cancelled');
  assert.equal(s.calls.length, 1);
});

test('AC-07: new question cancels old one; old provider result cannot answer the new question', async () => {
  const s = setup(), first = s.coordinator.begin(question());
  await flush();
  const second = s.coordinator.begin(question({ questionId: 'q2', hasMedia: true }));
  s.api.resolve({ ids: ['B'] }); await flush();
  assert.equal((await first).status, 'cancelled');
  assert.equal((await second).status, 'manual');
  assert.equal(s.calls.length, 0);
});

test('AC-07: repeated snapshot cannot restart a completed question or extend deadline', async () => {
  const s = setup(), first = s.coordinator.begin(question());
  await flush(); s.clock.tick(3000);
  assert.equal((await s.coordinator.begin(question({ detectedAt: 3000 }))).status, 'duplicate');
  s.clock.tick(1000); await flush(); await first;
  assert.equal((await s.coordinator.begin(question())).status, 'duplicate');
  assert.equal(s.calls.length, 1);
});

test('AC-07: caller mutation cannot replace question choices while providers run', async () => {
  const s = setup(), q = question(), result = s.coordinator.begin(q);
  q.options[1].id = 'Z'; q.questionId = 'changed';
  s.api.resolve({ ids: ['B'] }); await flush();
  assert.equal((await result).status, 'submitted');
  assert.equal(s.calls[0].command.questionId, 'q-1');
});

test('AC-07: uncertain submit failure is reported and not retried', async () => {
  const s = setup(() => { throw new Error('unconfirmed'); });
  const result = s.coordinator.begin(question());
  s.api.resolve({ ids: ['B'] }); await flush();
  s.google.resolve({ ids: ['A'] }); s.clock.tick(6000); await flush();
  assert.equal((await result).reason, 'submit-unconfirmed');
  assert.equal(s.calls.length, 1);
});
