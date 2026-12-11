import { isSolvable, validateAnswer, fallbackAnswer } from './answers.mjs';

const defaultClock = {
  now: () => performance.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: id => clearTimeout(id),
};

// Providers return an answer candidate or null (unknown). They must honor signal
// to release external resources, but stale results are ignored even if they do not.
export class Coordinator {
  #providers; #submit; #clock; #random; #current = null; #generation = 0;
  #seen = new Set(); #session = null;

  constructor({ providers, submit, clock = defaultClock, random = Math.random }) {
    if (typeof providers?.api !== 'function' || typeof providers?.google !== 'function' ||
        typeof submit !== 'function') throw new TypeError('API, Google and submit are required');
    this.#providers = providers;
    this.#submit = submit;
    this.#clock = clock;
    this.#random = random;
  }

  stop(reason = 'stopped') {
    const job = this.#current;
    if (!job) return;
    job.lifecycle.abort();
    this.#finish(job, { status: 'cancelled', reason });
  }

  manualAnswer() { this.stop('manual-answer'); }

  phaseChanged(phase) {
    // Kahoot can show "answer sent" before the debugger transaction confirms it.
    if (phase === 'waiting' && this.#current?.state === 'committing') return;
    this.stop('phase-changed');
  }

  updateDeadline({ sessionId, questionId, expiresAt }) {
    const job = this.#current;
    if (!job || !this.#isLive(job) || job.state !== 'solving' || job.q.sessionId !== sessionId ||
        job.q.questionId !== questionId || !Number.isFinite(expiresAt)) return;
    // A clock first rendered late replaces the fallback. Later updates may shorten,
    // but must never extend an already observed room deadline.
    job.q.expiresAt = job.q.expiresAt == null ? expiresAt : Math.min(job.q.expiresAt, expiresAt);
    job.deadline = job.q.expiresAt - 1000;
    this.#armDeadline(job);
  }

  begin(input) {
    // Callers create a fresh sessionId on reconnect; ordinary DOM updates retain it.
    const key = JSON.stringify([input?.sessionId, input?.questionId]);
    if (this.#session === input?.sessionId && this.#seen.has(key)) {
      return Promise.resolve({ status: 'duplicate' });
    }
    this.stop('question-changed');
    if (!isSolvable(input)) return Promise.resolve({ status: 'manual', reason: 'unsupported-or-incomplete' });
    if (this.#session !== input.sessionId) {
      this.#seen.clear();
      this.#session = input.sessionId;
    }
    this.#seen.add(key);
    // Detach the snapshot from caller mutations during a pending request.
    const q = structuredClone(input);
    const deadline = q.expiresAt == null ? q.detectedAt + 15000 : q.expiresAt - 1000;
    if (deadline <= this.#clock.now()) return Promise.resolve({ status: 'skipped', reason: 'deadline-passed' });
    let resolve;
    const result = new Promise(done => { resolve = done; });
    const job = {
      q, generation: ++this.#generation, lifecycle: new AbortController(),
      work: new AbortController(), state: 'solving', timer: null, resolve, done: false,
      deadline,
    };
    this.#current = job;
    this.#armDeadline(job);
    for (const source of ['api', 'google']) {
      Promise.resolve().then(() => {
        if (!this.#isLive(job) || job.work.signal.aborted) return null;
        return this.#providers[source](structuredClone(q), { signal: job.work.signal });
      }).then(candidate => {
        if (!this.#isLive(job) || job.state !== 'solving' || this.#clock.now() >= job.deadline) return;
        const answer = validateAnswer(q, candidate);
        if (answer) void this.#commit(job, answer, source);
      }).catch(() => {
        // Deliberately do not expose raw errors: provider errors may contain keys
        // or request bodies. A failed branch leaves the other branch/deadline active.
      });
    }
    return result;
  }

  #isLive(job) { return this.#current === job && !job.done && !job.lifecycle.signal.aborted; }

  #armDeadline(job) {
    this.#clock.clearTimeout(job.timer);
    job.timer = this.#clock.setTimeout(() => {
      if (!this.#isLive(job) || job.state !== 'solving') return;
      const answer = fallbackAnswer(job.q, this.#random);
      if (!answer) this.#finish(job, { status: 'skipped', reason: job.q.imageUrl ? 'no-image-answer' : 'no-text-fallback' });
      else void this.#commit(job, answer, 'random');
    }, Math.max(0, job.deadline - this.#clock.now()));
  }

  async #commit(job, answer, source) {
    if (!this.#isLive(job) || job.state !== 'solving') return;
    if (job.q.expiresAt != null && this.#clock.now() >= job.q.expiresAt) {
      this.#finish(job, { status: 'skipped', reason: 'expired' });
      return;
    }
    job.state = 'committing'; // Lock before any await: only one transaction per question.
    this.#clock.clearTimeout(job.timer);
    job.work.abort();
    try {
      await this.#submit({
        sessionId: job.q.sessionId, questionId: job.q.questionId,
        generation: job.generation, answer, source,
      }, { signal: job.lifecycle.signal });
      if (this.#isLive(job)) this.#finish(job, { status: 'submitted', source, answer });
    } catch {
      if (this.#isLive(job)) this.#finish(job, { status: 'failed', reason: 'submit-unconfirmed' });
    }
  }

  #finish(job, outcome) {
    if (job.done) return;
    job.done = true;
    this.#clock.clearTimeout(job.timer);
    job.work.abort();
    if (this.#current === job) this.#current = null;
    job.resolve(outcome);
  }
}
