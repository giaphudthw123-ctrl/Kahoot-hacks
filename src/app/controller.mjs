import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { isKahootImage } from '../../extension/image-search.mjs';
import { Coordinator } from '../core/coordinator.mjs';
import { createApiProvider } from '../providers/api.mjs';

export class AppController extends EventEmitter {
  constructor(bridge, { apiFactory = createApiProvider, extensionVersion = null } = {}) {
    super(); this.bridge = bridge; this.running = false; this.session = null; this.epoch = 0;
    this.stopping = Promise.resolve();
    this.connectionGeneration = 0; this.selectionRevision = 0; this.wantRunning = false; this.resumePlayer = null;
    this.apiFactory = apiFactory; this.apiBlocked = null; this.extensionVersion = extensionVersion;
    this.state = { connected: Boolean(bridge.connected), selected: false, selection: null, running: false, reconnecting: false, message: 'Chưa kết nối extension.', logs: [] };
    bridge.on('connected', () => {
      if (this.running) this.pauseConnection();
      const generation = ++this.connectionGeneration;
      this.update({ connected: true, selected: false, message: 'Extension đã kết nối. Chọn tab Kahoot trong extension.' });
      void this.syncExtension(generation);
    });
    bridge.on('disconnected', () => { ++this.connectionGeneration; this.pauseConnection(); });
    bridge.on('event', event => this.onEvent(event));
  }
  update(patch) { Object.assign(this.state, patch); this.emit('state', this.publicState()); }
  publicState() { return structuredClone(this.state); }
  recordAttempt(questionId, patch) {
    if (this.state.lastAttempt?.questionId === questionId) this.update({ lastAttempt: { ...this.state.lastAttempt, ...patch } });
  }
  interruptAttempt(reason) {
    const attempt = this.state.lastAttempt;
    if (attempt && ['solving','preparing','waiting-image'].includes(attempt.status)) this.recordAttempt(attempt.questionId, { status: 'cancelled', reason });
  }
  configureApi(config) {
    this.apiBlocked = config.apiBlocked ?? null;
    this.answerMode = ['google','api','both'].includes(config.answerMode) ? config.answerMode : 'both';
    this.update({ answerMode: this.answerMode, apiMode: this.answerMode === 'google' ? 'google' : this.answerMode === 'api' ? 'api' : config.apiKey && !this.apiBlocked ? 'parallel' : 'google', apiBlocked: this.apiBlocked });
  }
  async syncExtension(generation = this.connectionGeneration) {
    const revision = this.selectionRevision;
    try {
      const status = await this.bridge.request('status', {}, { timeoutMs: 4000 });
      if (generation !== this.connectionGeneration || revision !== this.selectionRevision || !this.bridge.connected) return;
      this.acceptStatus(status);
    } catch { /* Keep the authenticated connection; worker also publishes status. */ }
  }
  acceptStatus(status) {
    if (!this.bridge.connected || !status || typeof status.selected !== 'boolean') return;
    if (!status.selected && this.running) {
      this.interruptAttempt('tab-loading');
      ++this.epoch; this.coordinator?.stop('tab-loading'); this.running = false;
      this.update({ running: false, reconnecting: this.wantRunning });
      this.log('Tab Kahoot đang tải lại. Giữ phiên chơi và chờ nhận lại tab.');
    }
    const selection = status.selected ? {
      title: typeof status.title === 'string' ? status.title.slice(0, 200) : 'Kahoot',
      phase: typeof status.phase === 'string' ? status.phase : 'unknown',
      joinField: status.joinField === 'nickname' ? 'nickname' : 'pin',
      tabId: Number.isInteger(status.tabId) ? status.tabId : null,
      version: typeof status.version === 'string' ? status.version : '',
      protocol: Number.isInteger(status.protocol) ? status.protocol : 0,
    } : null;
    this.update({ connected: true, selected: status.selected, selection });
    if (this.wantRunning && !this.running && status.selected) void this.resumeConnection();
  }
  pauseConnection() {
    this.interruptAttempt('connection-lost');
    ++this.epoch; this.coordinator?.stop('connection-lost'); this.running = false;
    this.update({ connected: false, selected: false, selection: null, reading: null, running: false, reconnecting: this.wantRunning });
    this.log(this.wantRunning ? 'Kết nối gián đoạn. Đang tự nối lại; không cần nhập lại mã.' : 'Chưa nối được Brave. Extension sẽ tự kết nối lại bằng mã đã lưu.');
  }
  async resumeConnection() {
    if (this.resuming || !this.wantRunning || !this.session || !this.bridge.connected || !this.state.selected) return;
    this.resuming = true;
    const epoch = this.epoch, session = this.session;
    try {
      await this.stopping;
      if (!this.wantRunning || epoch !== this.epoch) return;
      this.running = true;
      await this.bridge.request('start', { ...this.resumePlayer, sessionId: session, resume: true });
      if (epoch === this.epoch && this.wantRunning) {
        this.update({ running: true, reconnecting: false });
        this.log('Đã nối lại. Tự tiếp tục từ câu mới, không gửi lại câu cũ.');
      }
    } catch (error) {
      if (error.message === 'resume-needs-room') { this.stop('Tab đã rời phòng. Tham gia phòng rồi bấm Bắt đầu lại.'); return; }
      if (epoch === this.epoch) { this.running = false; this.update({ running: false, reconnecting: true }); }
    } finally { this.resuming = false; }
  }
  log(message, toast = false) {
    this.state.logs.unshift({ at: new Date().toISOString(), message });
    this.state.logs = this.state.logs.slice(0, 100);
    this.update({ message, ...(toast ? { toast: { id: randomUUID(), message } } : {}) });
  }
  async start(config) {
    await this.stopping;
    if (this.running) throw new Error('App đang chạy.');
    if (!this.bridge.connected) throw new Error('Chưa kết nối Brave. Mở extension và ghép nối bằng mã trong app.');
    { // Refresh the live form stage even when the app already has a selected tab.
      try { this.acceptStatus(await this.bridge.request('select-active', {}, { timeoutMs: 5000 })); } catch { /* Explain below. */ }
    }
    if (!this.state.selected) throw new Error('Chưa nhận được tab Kahoot. Mở tab kahoot.it rồi bấm Kết nối tab này trong extension.');
    if (this.state.selection?.protocol !== 2) throw new Error('Extension đang dùng bản cũ. Cập nhật extension đi kèm app, tải lại tab Kahoot rồi kết nối lại.');
    if (this.extensionVersion && this.state.selection?.version !== this.extensionVersion) throw new Error(`App ${this.extensionVersion} và extension ${this.state.selection?.version || 'không rõ'} chưa đồng bộ. Nạp extension đi kèm app và tải lại tab Kahoot.`);
    const inRoom = ['lobby', 'question', 'waiting', 'intro'].includes(this.state.selection?.phase);
    if (!inRoom) throw new Error('Tự vào phòng Kahoot trên Brave trước rồi bấm Bắt đầu. App không nhập PIN hoặc nickname.');
    this.configureApi(config);
    const mode = this.answerMode;
    if (mode === 'api' && (!config.apiKey || this.apiBlocked)) throw new Error(this.apiBlocked ? 'API đang tạm ngưng. Kiểm tra API thành công hoặc đổi key trước khi dùng Chỉ API.' : 'Chế độ Chỉ API cần API key. Nhập key rồi Kiểm tra API.');
    const api = mode !== 'google' && config.apiKey && !this.apiBlocked ? this.apiFactory(config) : null;
    this.visionAvailable = Boolean(api);
    const session = randomUUID(), epoch = ++this.epoch;
    this.session = session; this.running = true; this.wantRunning = true;
    this.resumePlayer = { pin: '', nickname: '', answerMode: mode };
    this.coordinator = new Coordinator({
      providers: {
        api: async (q, context) => {
          if (!api || this.apiBlocked) return null;
          try { return await api(q, context); }
          catch (error) {
            if (!context.signal.aborted) {
              const code = error.code ?? 'request-error';
              const detail = { 'request-timeout': 'API vượt giới hạn 15 giây', 'service-busy': 'Máy chủ API đang bận', 'connection-error': 'Kết nối API bị lỗi' }[code] ?? `API lỗi (${code})`;
              if (q.imageUrl && ['image-unavailable', 'http-400', 'http-415', 'http-422'].includes(code)) {
                this.log('Không đọc được ảnh hoặc model API chưa nhận ảnh.', true);
                return null;
              }
              if (['http-401', 'http-402', 'http-403', 'http-403-html', 'http-429', 'quota-exceeded', 'invalid-api-key', 'model-access-denied'].includes(code)) {
                this.apiBlocked = code;
                this.update({ apiMode: mode === 'api' ? 'api' : 'google', apiBlocked: code });
                this.emit('api-blocked', code);
                if (mode !== 'api') this.log(`API tạm ngưng (${code}). Tiếp tục bằng Google; chỉ bật lại khi đổi key hoặc kiểm tra API thành công.`, true);
              } else if (mode !== 'api') this.log(`${detail}; Google vẫn tiếp tục.`);
              if (mode === 'api') this.stop(`${detail}. Đã dừng chế độ Chỉ API; không mở Google.`);
            }
            return null;
          }
        },
        google: async (q, { signal }) => {
          if (mode === 'api') return null;
          try {
            return await this.bridge.request('search', {
              sessionId: q.sessionId, questionId: q.questionId, kind: q.kind,
              prompt: q.prompt, options: q.options, imageUrl: q.imageUrl,
            }, { signal, timeoutMs: 120000 });
          }
          catch (error) {
            if (!signal.aborted) {
              if (q.imageUrl) this.log('Google Lens chưa xử lý được ảnh câu này.');
              else if (mode === 'google') this.stop(`Google chưa chạy được (${error.message}). Kiểm tra cửa sổ tìm kiếm rồi Bắt đầu lại.`);
              else this.log('Google chưa chạy được; API vẫn tiếp tục.');
            }
            return null;
          }
        },
      },
      submit: async (command, { signal }) => {
        if (!this.running || command.sessionId !== this.session) throw new Error('stopped');
        this.recordAttempt(command.questionId, { status: 'preparing', source: command.source, answer: command.answer });
        let result;
        try {
          result = await this.bridge.request('submit', {
            ...command, transactionId: `${session}:${command.questionId}:${command.generation}`,
          }, { signal, timeoutMs: 5000 });
        } catch (error) {
          this.recordAttempt(command.questionId, { submitError: /^[a-z-]{1,60}$/.test(error.message) ? error.message : 'submit-error' });
          throw error;
        }
        if (result?.submitted !== true) throw new Error('submit-unconfirmed');
      },
    });
    this.update({ running: true, reconnecting: false });
    try {
      await this.bridge.request('start', { sessionId: session, ...this.resumePlayer });
      if (epoch === this.epoch) this.log(mode === 'api' ? 'Đã bắt đầu Chỉ API. Không mở Google.' : api ? 'Đã bắt đầu với API và Google. Đang chờ câu hỏi.' : 'Đã bắt đầu bằng Google. Không cần API key; đang chờ câu hỏi.');
    } catch {
      if (epoch === this.epoch) this.stop('Không khởi động được. Kiểm tra tab và chế độ trình duyệt đã chọn.');
      throw new Error('Không khởi động được. Kiểm tra tab và chế độ trình duyệt đã chọn.');
    }
  }
  stop(reason = 'Đã dừng.') {
    this.interruptAttempt(reason);
    ++this.epoch; this.wantRunning = false; this.running = false; this.coordinator?.stop(); this.session = null; this.resumePlayer = null;
    this.update({ running: false, reconnecting: false, reading: null, readError: null }); this.log(reason);
    if (this.bridge.connected) this.stopping = this.bridge.request('stop', {}, { timeoutMs: 2000 }).then(result => { if(result?.debuggerAttached) this.log('Chưa gỡ được debugger. Bấm Hủy trên thanh Brave hoặc tải lại extension.'); }).catch(() => {});
  }
  async onEvent({ name, value }) {
    if (name === 'status') { this.acceptStatus(value); return; }
    if (name === 'selected') {
      if (!this.bridge.connected) return;
      ++this.selectionRevision;
      if (this.running && value?.tabId != null && this.state.selection?.tabId != null && value.tabId !== this.state.selection.tabId) this.stop('Tab được kết nối đã thay đổi.');
      this.acceptStatus({ ...value, selected: true }); this.log('Đã nhận tab Kahoot trong app.'); return;
    }
    if (name === 'stopped') { this.stop('Đã dừng từ extension.'); return; }
    if (name === 'disconnected') { this.stop('Tab đã đóng hoặc mất kết nối.'); this.update({ selected: false }); return; }
    if (!this.running || !value || value.sessionId !== this.session) return;
    if (name === 'join-status') {
      if (value.stage === 'ready' && this.state.reading) return;
      const stages = { 'typing-pin': 'Đang nhập PIN trong Brave.', 'pin-submitted': 'Đã gửi PIN, chờ bước nickname.',
        'typing-nickname': 'Đang nhập nickname trong Brave.', 'nickname-submitted': 'Đã gửi nickname, chờ Kahoot xác nhận vào phòng.', 'ready': 'Đã xác nhận vào phòng. Đang chờ câu hỏi.' };
      if (stages[value.stage]) this.log(stages[value.stage]); return;
    }
    if (name === 'join-error') {
      const limit = Number.isInteger(value.maxLength) && value.maxLength > 0 && value.maxLength < 1000 ? ` (${value.maxLength} ký tự)` : '';
      const messages = { 'nickname-too-long': `Tên dài hơn giới hạn Kahoot${limit}. Sửa tên trực tiếp trên Brave rồi Bắt đầu lại.`,
        'join-input-unconfirmed': 'Chưa điền được ô nhập trong Brave. Kiểm tra tab và thử lại.',
        'join-rejected': 'Kahoot chưa chấp nhận PIN/nickname sau khi gửi. Kiểm tra lỗi trên trang hoặc đổi nickname.',
        'join-timeout': 'Hết thời gian chờ vào phòng. Kiểm tra PIN/nickname trong Brave.' };
      this.stop(messages[value.code] ?? 'Chưa hoàn tất nhập PIN/nickname. Kết nối app vẫn còn; kiểm tra tab rồi thử lại.'); return;
    }
    if (name === 'search-status') {
      if (value.questionId !== this.state.reading?.questionId) return;
      const messages = { 'lens-loading': 'Đang mở Google Lens với ảnh câu hỏi.', 'lens-followup': 'Đang tra câu hỏi trong phiên ảnh Google Lens.', loading: 'Đang tải Google.', 'no-overview': 'Chưa đọc được AI Overview; đang chờ kết quả rõ.', ambiguous: 'Đã đọc AI Overview nhưng chưa khớp được một đáp án duy nhất.', matched: 'Google đã khớp đáp án.', blocked: 'Google yêu cầu xác minh/đồng ý hoặc không truy cập được.', closed: 'Tab Google đã đóng trước khi có đáp án.', 'reader-unavailable': 'Bộ đọc Google chưa đồng bộ với extension; cập nhật extension rồi thử lại.' };
      if (!messages[value.stage]) return;
      const previous = this.state.lastAttempt?.googleStatus;
      this.recordAttempt(value.questionId, { googleStatus: value.stage, googleExcerpt: typeof value.excerpt === 'string' ? value.excerpt.slice(0,800) : '', googleReaderVersion: typeof value.readerVersion === 'string' ? value.readerVersion.slice(0,30) : null });
      if (previous !== value.stage) this.log(messages[value.stage]); return;
    }
    if (name === 'search-evidence' || name === 'choice-target') {
      if (value.questionId !== this.state.reading?.questionId) return;
      this.recordAttempt(value.questionId, name === 'choice-target' ? { target: { id: value.id, text: value.text } } : { googleStatus: 'matched', googleExcerpt: typeof value.excerpt === 'string' ? value.excerpt.slice(0,800) : '', googleIds: value.ids });
      const texts = name === 'choice-target' ? [`${value.id} → ${value.text}`] : typeof value.text === 'string' ? [value.text] : (value.ids ?? []).map((id,i) => `${id} → ${value.texts?.[i] ?? ''}`);
      this.log(`${name === 'choice-target' ? 'Nút chuẩn bị bấm' : value.kind === 'ai-overview' ? 'Google AI Overview trả' : 'Kết quả Google thường trả'}: ${texts.join(' | ').slice(0,1000)}`); return;
    }
    if (name === 'manual') { this.interruptAttempt('manual-answer'); this.coordinator.manualAnswer(); this.log('Bạn đã thao tác; nhường câu hiện tại cho bạn.'); return; }
    if (name === 'notice') { this.log(value?.code === 'history-cleanup-failed' ? 'Chưa xóa được lịch sử tìm kiếm của app. Kiểm tra quyền history của extension.' : 'Câu này cần bạn tự trả lời.', true); return; }
    if (name === 'question-time') {
      const transit = Date.now() - value.emittedWallMs;
      if (value.questionId !== this.state.reading?.questionId || !Number.isFinite(value.remainingMs) || value.remainingMs < 0 || value.remainingMs > 3600000 || !Number.isFinite(transit) || transit < -500) return;
      this.coordinator.updateDeadline({ sessionId: this.session, questionId: value.questionId, expiresAt: performance.now() + value.remainingMs - Math.max(0,transit) }); return;
    }
    if (name === 'read-error') {
      this.interruptAttempt(value.code);
      this.coordinator.stop('inspector-read-error');
      this.update({ reading: null });
      if (this.state.readError !== value.code) this.log(value.code === 'content-dom-unavailable' ? 'Chưa đọc được DOM từ extension. Tải lại tab Kahoot rồi kết nối lại.' : value.code === 'playwright-read-failed' ? 'Chưa đọc được DOM trong cửa sổ Playwright. Kiểm tra tab Kahoot của chế độ thử.' : value.code === 'inspector-mismatch' ? 'Inspector và bộ ánh xạ nút chưa khớp; chờ đọc lại, chưa bấm đáp án.' : 'Chưa đọc được DOM qua Inspector. Kiểm tra quyền debugger và tab Kahoot.');
      this.update({ readError: value.code }); return;
    }
    if (name === 'phase') {
      if (value.phase === 'unknown' && this.state.reading) return;
      if (value.phase !== 'question' && (value.phase !== 'waiting' || ['solving','waiting-image'].includes(this.state.lastAttempt?.status))) this.interruptAttempt(`phase-${value.phase}`);
      if (['ended', 'removed', 'lost'].includes(value.phase)) this.stop('Trận đã kết thúc hoặc không còn kết nối phòng.');
      else if (value.phase !== 'question') this.coordinator.phaseChanged(value.phase);
      if (value.phase !== 'question') this.update({ reading: null, readError: null });
      return;
    }
    if (name !== 'snapshot' || typeof value.questionId !== 'string' || value.questionId.length > 300) return;
    const now = performance.now();
    // Same Windows machine, but convert wall timestamps to the core's monotonic domain.
    const age = Date.now() - value.detectedWallMs;
    const transit = Date.now() - value.emittedWallMs;
    if (!Number.isFinite(age) || age < -500 || age > 120000 || !Number.isFinite(transit) || transit < -500) return;
    const imageUrl = isKahootImage(value.imageUrl) ? value.imageUrl : null;
    const imageAvailable = Boolean(imageUrl && (this.answerMode !== 'api' || (this.visionAvailable && !this.apiBlocked)));
    const manualReason = value.imageUrl && !imageAvailable ?
      (imageUrl ? 'image-needs-api' : 'image-unavailable') : value.manualReason;
    const q = {
      sessionId: this.session, questionId: value.questionId, kind: value.kind,
      prompt: typeof value.prompt === 'string' ? value.prompt.slice(0, 12000) : '',
      options: Array.isArray(value.options) ? value.options.slice(0, 20).map(o => ({
        id: typeof o?.id === 'string' ? o.id.slice(0, 20) : '',
        text: typeof o?.text === 'string' ? o.text.slice(0, 3000) : '',
      })) : [],
      hasMedia: value.hasMedia === true || Boolean(value.imageUrl && !imageAvailable),
      ...(imageAvailable ? { imageUrl } : {}), detectedAt: now - Math.max(0, age),
      expiresAt: Number.isFinite(value.remainingMs) && value.remainingMs >= 0 ?
        now + value.remainingMs - Math.max(0, transit) : null,
      minSelections: value.minSelections, maxSelections: value.maxSelections,
    };
    this.update({ readError: null, reading: { questionId: q.questionId, prompt: q.prompt, options: q.options, hasImage: imageAvailable, source: value.source === 'playwright' ? 'Playwright DOM + snapshot' : value.source === 'inspector' ? 'Inspector / CDP' : value.source === 'mouse' ? 'Brave · chuột thật' : 'Content DOM', manualReason: manualReason ?? null } });
    if (this.state.lastAttempt?.questionId !== q.questionId) this.update({ lastAttempt: { questionId: q.questionId, prompt: q.prompt, options: q.options, status: 'solving', source: null, googleStatus: null, googleExcerpt: '' } });
    if (manualReason === 'image-loading') {
      this.coordinator.stop('image-loading');
      this.recordAttempt(q.questionId, { status: 'waiting-image' });
      this.log('Đang chờ ảnh câu hỏi tải xong.');
      return;
    }
    this.log(`Đã đọc câu hỏi (${q.options.length} lựa chọn${imageAvailable ? ', có ảnh cần phân tích' : ''}). ${q.expiresAt == null ? 'Chờ tối đa 15 giây vì chưa đọc được đồng hồ.' : 'Chờ theo đồng hồ Kahoot.'} Đang tìm đáp án.`);
    const epoch = this.epoch;
    try {
      const result = await this.coordinator.begin(q);
      if (epoch !== this.epoch || result.status === 'duplicate' || result.status === 'cancelled') return;
      this.recordAttempt(q.questionId, { status: result.status, source: result.source ?? this.state.lastAttempt?.source, answer: result.answer ?? this.state.lastAttempt?.answer, reason: result.source === 'random' ? 'deadline-no-valid-answer' : result.reason ?? null });
      if (result.status === 'manual') {
        const reasons = { 'opinion-question': 'Đây là câu khảo sát/ý kiến: bạn tự chọn.',
          'missing-question-text': 'Tab người chơi chưa hiển thị câu hỏi. Nếu chỉ thấy nút hình, host cần bật Show questions on devices.',
          'missing-answer-text': 'Chưa đọc đủ chữ của các lựa chọn: bạn tự trả lời câu này.',
          'image-needs-api': 'Câu này cần đọc ảnh. Chọn chế độ có API và cấu hình model hỗ trợ ảnh.',
          'image-unavailable': 'Chưa đọc được ảnh câu hỏi từ nguồn Kahoot.',
          'media-required': 'Chưa đọc được nội dung ảnh, video hoặc âm thanh của câu này.' };
        this.log(reasons[manualReason] ?? 'Câu này chưa được nhận diện đầy đủ: bạn tự trả lời.', true);
      }
      else if (result.status === 'submitted') this.log(`Đã gửi đáp án từ ${result.source === 'random' ? 'lựa chọn ngẫu nhiên' : result.source}: ${result.answer.ids ? result.answer.ids.map(id => `${id} → ${q.options.find(o => o.id === id)?.text ?? id}`).join(' | ') : result.answer.text}.`);
      else if (result.reason === 'no-image-answer') this.log('Chưa có đáp án hợp lệ cho câu ảnh trước hạn.');
      else this.log(`Xử lý câu: ${result.reason ?? result.status}.`);
    } catch { this.log('Không đọc được câu hiện tại; bạn tự trả lời câu này.', true); }
  }
}
