import { Coordinator } from '../src/core/coordinator.mjs';

console.log('DEMO MÔ PHỎNG — không kết nối Kahoot, Google hoặc API thật.');
const simulate = (ms, answer) => (_question, { signal }) => new Promise(resolve => {
  const timer = setTimeout(() => resolve(answer), ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); resolve(null); }, { once: true });
});
const coordinator = new Coordinator({
  providers: { api: simulate(80, { ids: ['B'] }), google: simulate(150, { ids: ['B'] }) },
  submit: async command => console.log('Giao dịch giả lập:', command),
});
console.log(await coordinator.begin({
  sessionId: 'demo', questionId: 'demo-1', kind: 'single',
  prompt: 'Thủ đô Việt Nam là gì?',
  options: [{ id: 'A', text: 'Huế' }, { id: 'B', text: 'Hà Nội' }],
  detectedAt: performance.now(), expiresAt: null,
}));
