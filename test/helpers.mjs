export const question = (overrides = {}) => ({
  sessionId: 'session-1', questionId: 'q-1', kind: 'single',
  prompt: 'Thủ đô Việt Nam là gì?',
  options: [{ id: 'A', text: 'Huế' }, { id: 'B', text: 'Hà Nội' }],
  detectedAt: 0, expiresAt: null, hasMedia: false, ...overrides,
});

export const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

export async function flush() {
  // Drain provider, validation and submission microtasks without wall-clock sleeps.
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

export function fakeClock() {
  let now = 0;
  let id = 0;
  const tasks = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) { const key = ++id; tasks.set(key, { fn, due: now + ms }); return key; },
    clearTimeout(key) { tasks.delete(key); },
    pending: () => tasks.size,
    tick(ms) {
      now += ms;
      for (const [key, task] of [...tasks]) {
        if (task.due <= now && tasks.delete(key)) task.fn();
      }
    },
  };
}
