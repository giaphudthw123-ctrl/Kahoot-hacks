import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { Coordinator } from '../core/coordinator.mjs';
import { createApiProvider } from '../providers/api.mjs';

export class AppController extends EventEmitter {
  constructor(bridge) {
    super(); this.bridge = bridge; this.running = false; this.session = null; this.epoch = 0;
    this.stopping = Promise.resolve();
    this.state = { connected: false, selected: false, running: false, message: 'Chưa kết nối extension.', logs: [] };
    bridge.on('connected', () => {
      if (this.running) this.stop('Kết nối extension đã thay đổi.');
      this.update({ connected: true, selected: false, message: 'Extension đã kết nối. Chọn tab Kahoot trong extension.' });
    });
    bridge.on('disconnected', () => { this.stop('Mất kết nối extension.'); this.update({ connected: false, selected: false }); });
    bridge.on('event', event => this.onEvent(event));
  }
  update(patch) { Object.assign(this.state, patch); this.emit('state', this.publicState()); }
  publicState() { return structuredClone(this.state); }
  log(message, toast = false) {
    this.state.logs.unshift({ at: new Date().toISOString(), message });
    this.state.logs = this.state.logs.slice(0, 100);
    this.update({ message, ...(toast ? { toast: { id: randomUUID(), message } } : {}) });
  }
  async start(config, { pin, nickname }) {
    await this.stopping;
    if (this.running || !this.bridge.connected || !this.state.selected) throw new Error('Hãy kết nối tab Kahoot trước.');
    if (typeof pin !== 'string' || !/^\d{4,12}$/.test(pin) || typeof nickname !== 'string' ||
        !nickname.trim() || nickname.length > 50) throw new Error('Kiểm tra PIN và nickname.');
    const api = createApiProvider(config);
    const session = randomUUID(), epoch = ++this.epoch;
    this.session = session; this.running = true;
    this.coordinator = new Coordinator({
      providers: {
        api: async (q, context) => {
          try { return await api(q, context); }
          catch (error) { if (!context.signal.aborted) this.log(`API: ${error.code ?? 'request-error'}`); return null; }
        },
        google: (q, { signal }) => this.bridge.request('search', {
          sessionId: q.sessionId, questionId: q.questionId, kind: q.kind,
          prompt: q.prompt, options: q.options,
        }, { signal, timeoutMs: 120000 }),
      },
      submit: async (command, { signal }) => {
        if (!this.running || command.sessionId !== this.session) throw new Error('stopped');
        const result = await this.bridge.request('submit', {
          ...command, transactionId: `${session}:${command.questionId}:${command.generation}`,
        }, { signal, timeoutMs: 5000 });
        if (result?.submitted !== true) throw new Error('submit-unconfirmed');
      },
    });
    this.update({ running: true });
    try {
      await this.bridge.request('start', { sessionId: session, pin, nickname: nickname.trim() });
      if (epoch === this.epoch) this.log('Đã bắt đầu. Đang chờ câu hỏi.');
    } catch {
      if (epoch === this.epoch) this.stop('Không khởi động được. Kiểm tra tab và quyền debugger.');
      throw new Error('Không khởi động được. Kiểm tra tab và quyền debugger.');
    }
  }
  stop(reason = 'Đã dừng.') {
    ++this.epoch; this.running = false; this.coordinator?.stop(); this.session = null;
    this.update({ running: false }); this.log(reason);
    if (this.bridge.connected) this.stopping = this.bridge.request('stop', {}, { timeoutMs: 2000 }).catch(() => {});
  }
  async onEvent({ name, value }) {
    if (name === 'selected') {
      if (this.running) this.stop('Tab được kết nối đã thay đổi.');
      this.update({ selected: true }); this.log('Đã chọn tab Kahoot.'); return;
    }
    if (name === 'disconnected') { this.stop('Tab đã đóng hoặc mất kết nối.'); this.update({ selected: false }); return; }
    if (!this.running || !value || value.sessionId !== this.session) return;
    if (name === 'manual') { this.coordinator.manualAnswer(); this.log('Bạn đã thao tác; nhường câu hiện tại cho bạn.'); return; }
    if (name === 'notice') { this.log('Câu này cần bạn tự trả lời.', true); return; }
    if (name === 'phase') {
      if (['ended', 'removed', 'lost'].includes(value.phase)) this.stop('Trận đã kết thúc hoặc không còn kết nối phòng.');
      else if (value.phase !== 'question') this.coordinator.stop('phase-changed');
      return;
    }
    if (name !== 'snapshot' || typeof value.questionId !== 'string' || value.questionId.length > 300) return;
    const now = performance.now();
    // Same Windows machine, but convert wall timestamps to the core's monotonic domain.
    const age = Date.now() - value.detectedWallMs;
    const transit = Date.now() - value.emittedWallMs;
    if (!Number.isFinite(age) || age < -500 || age > 120000 || !Number.isFinite(transit) || transit < -500) return;
    const q = {
      sessionId: this.session, questionId: value.questionId, kind: value.kind,
      prompt: typeof value.prompt === 'string' ? value.prompt.slice(0, 12000) : '',
      options: Array.isArray(value.options) ? value.options.slice(0, 20).map(o => ({
        id: typeof o?.id === 'string' ? o.id.slice(0, 20) : '',
        text: typeof o?.text === 'string' ? o.text.slice(0, 3000) : '',
      })) : [],
      hasMedia: value.hasMedia === true, detectedAt: now - Math.max(0, age),
      expiresAt: Number.isFinite(value.remainingMs) && value.remainingMs >= 0 ?
        now + value.remainingMs - Math.max(0, transit) : null,
      minSelections: value.minSelections, maxSelections: value.maxSelections,
    };
    const epoch = this.epoch;
    try {
      const result = await this.coordinator.begin(q);
      if (epoch !== this.epoch || result.status === 'duplicate' || result.status === 'cancelled') return;
      if (result.status === 'manual') this.log('Câu này cần bạn tự trả lời (thiếu chữ, đa phương tiện hoặc chưa hỗ trợ).', true);
      else if (result.status === 'submitted') this.log(`Đã gửi đáp án từ ${result.source === 'random' ? 'lựa chọn ngẫu nhiên' : result.source}.`);
      else this.log(`Xử lý câu: ${result.reason ?? result.status}.`);
    } catch { this.log('Không đọc được câu hiện tại; bạn tự trả lời câu này.', true); }
  }
}
