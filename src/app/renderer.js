const $ = id => document.getElementById(id);
let latest, busy = false;
const currentConfig = () => ({ endpoint: $('endpoint').value, model: $('model').value, apiKey: $('key').value, answerMode: $('answer-mode').value });
function render(state) {
  latest = state;
  $('app-version').textContent = `v${state.appVersion}`;
  $('pair-code').textContent = state.pairingCode;
  $('pair-expiry').textContent = state.pairingPersistent ? 'Mã cố định · giữ cả khi mở lại app · chỉ đổi khi bạn bấm Đổi mã' : 'Mã không hết hạn trong phiên này; kho bí mật OS chưa sẵn sàng để lưu qua lần mở lại.';
  const connected = state.connected, selected = connected && state.selected;
  $('connection').textContent = state.reconnecting ? 'Đang tự nối lại' : selected ? 'Đã nối app và tab' : connected ? 'Đã nối Brave' : 'Đang chờ Brave';
  $('connection').classList.toggle('ok', selected);
  $('connection-app').textContent = connected ? 'App ↔ Brave: đã nối' : 'App ↔ Brave: chưa nối';
  $('connection-app').classList.toggle('ok', connected);
  $('connection-tab').textContent = selected ? `Tab: ${state.selection?.phase === 'lobby' ? 'đã ở trong phòng' : 'đã nhận'}` : 'Tab: chưa nhận';
  $('connection-tab').classList.toggle('ok', selected);
  const mode = state.config.answerMode ?? 'both';
  if (!$('answer-mode').dataset.dirty) $('answer-mode').value = mode;
  $('answer-mode').disabled = state.running || state.reconnecting || busy;
  $('hms-preset').disabled = state.running || state.reconnecting || busy;
  $('mode-detail').textContent = $('answer-mode').value === 'api' ? 'Chỉ gọi API. Thiếu key hoặc API lỗi: báo và dừng, không mở Google.' : $('answer-mode').value === 'google' ? 'Chỉ tìm Google; không gửi câu hỏi lên API.' : 'Hai nguồn chạy đồng thời; thiếu key hoặc API tạm ngưng thì dùng Google.';
  const parallel = mode === 'both' && state.config.hasKey && !state.apiBlocked;
  $('connection-api').textContent = mode === 'api' ? 'Đáp án: Chỉ API' : parallel ? 'Đáp án: API + Google' : 'Đáp án: Google';
  $('connection-detail').textContent = selected ? `${state.selection?.title || 'Kahoot'}${state.selection?.version ? ` · Extension ${state.selection.version}` : ''}` : connected ? 'Brave đã nối. Mở tab kahoot.it; nếu có nhiều tab hãy chọn Kết nối tab này.' : 'Mở Brave và ghép nối trong extension. Nếu đã ghép, extension sẽ tự nối lại.';
  $('running').textContent = state.reconnecting ? 'Đang nối lại' : state.running ? 'Đang chạy' : 'Đã dừng';
  $('running').classList.toggle('ok', state.running);
  $('message').textContent = state.message;
  $('read-source').textContent = state.reading ? `Nguồn: ${state.reading.source} · ${state.reading.options.length} lựa chọn` : 'Chưa đọc câu hỏi hiện tại.';
  $('read-question').textContent = state.reading?.prompt ?? '';
  $('read-options').replaceChildren(...(state.reading?.options ?? []).map(option => {
    const li = document.createElement('li'); li.textContent = `${option.id}. ${option.text}`; return li;
  }));
  $('read-reason').textContent = state.reading?.manualReason ? `Lý do nhường: ${state.reading.manualReason}` : state.readError ? `Lỗi đọc: ${state.readError}` : '';
  const attempt = state.lastAttempt;
  $('attempt-question').textContent = attempt?.prompt ?? 'Chưa có câu hỏi.';
  const status = { solving: 'Đang tìm đáp án', preparing: 'Đang gửi', submitted: 'Đã gửi (chưa xác minh đúng/sai)', cancelled: 'Đã hủy', failed: 'Gửi chưa được xác nhận', skipped: 'Đã bỏ qua', manual: 'Bạn tự trả lời' };
  const source = { google: 'Google', api: 'API', random: 'Ngẫu nhiên vì hết hạn chờ' };
  const selectedAnswer = attempt?.answer?.ids ? attempt.options.filter(o => attempt.answer.ids.includes(o.id)).map(o => `${o.id} → ${o.text}`).join(' | ') : attempt?.answer?.text ?? '';
  const reasons = { 'phase-waiting': 'Kahoot đã đóng câu khi app còn tìm đáp án', 'connection-lost': 'Kết nối gián đoạn', 'tab-loading': 'Tab Kahoot tải lại', 'deadline-no-valid-answer': 'Chưa có đáp án hợp lệ trước hạn', 'manual-answer': 'Bạn đã thao tác câu này' };
  const submitErrors = { 'choice-target-mismatch': 'Vị trí nút không khớp lựa chọn', 'stale-question': 'Câu đã thay đổi trước khi gửi', 'question-unavailable': 'Câu không còn sẵn sàng', obscured: 'Nút bị che', 'not-interactable': 'Nút chưa sẵn sàng' };
  $('attempt-result').textContent = attempt ? [status[attempt.status] ?? attempt.status, source[attempt.source], selectedAnswer, reasons[attempt.reason] ?? attempt.reason, submitErrors[attempt.submitError] ?? attempt.submitError].filter(Boolean).join(' · ') : '';
  const googleStates = { loading: 'Đang tải', 'no-overview': 'Chưa đọc được AI Overview', ambiguous: 'AI Overview chưa khớp đáp án', matched: 'Đã khớp đáp án', blocked: 'Bị chặn/cần xác minh', closed: 'Tab đã đóng', 'reader-unavailable': 'Bộ đọc chưa đồng bộ' };
  $('attempt-google').textContent = attempt?.googleStatus ? `Google: ${googleStates[attempt.googleStatus] ?? attempt.googleStatus}${attempt.googleReaderVersion ? ` · Bộ đọc ${attempt.googleReaderVersion}` : ''}` : '';
  $('attempt-excerpt').textContent = attempt?.googleExcerpt ?? '';
  $('start').disabled = busy || state.running || state.reconnecting;
  $('stop').disabled = !state.running && !state.reconnecting;
  const inRoom = selected && ['lobby', 'question', 'waiting', 'intro'].includes(state.selection?.phase);
  $('pin').required = !inRoom && state.selection?.joinField !== 'nickname'; $('nickname').required = !inRoom;
  $('room-status').textContent = inRoom ? 'Đã tham gia phòng trên Brave. Bắt đầu sẽ dùng phòng đang mở, không nhập lại PIN/nickname.' : 'Nếu chưa vào phòng, nhập PIN và nickname; nếu đã vào, app dùng phòng đang mở.';
  $('start-reason').textContent = state.running ? '' : state.reconnecting ? 'Đang tự nối lại phiên chơi. Bấm Dừng nếu không muốn tiếp tục.' : !connected ? 'Cần nối Brave trước. Bạn vẫn có thể bấm Bắt đầu để xem hướng dẫn lỗi.' : !selected ? 'App sẽ thử nhận tab khi bạn bấm Bắt đầu.' : mode === 'api' ? state.config.hasKey && !state.apiBlocked ? 'Sẵn sàng dùng Chỉ API.' : 'Chỉ API cần key hợp lệ; không tự chuyển Google.' : parallel ? 'Sẵn sàng. Cấu hình đang nhập sẽ được lưu khi Bắt đầu.' : state.apiBlocked ? 'API đang tạm ngưng. Vẫn Bắt đầu bằng Google; đổi key hoặc kiểm tra API thành công để bật lại.' : 'Sẵn sàng chơi bằng Google, không cần API key.';
  for (const id of ['endpoint', 'model']) {
    if (document.activeElement !== $(id) && !$(id).dataset.dirty) $(id).value = state.config[id];
  }
  $('key-status').textContent = $('key').value.trim() ? 'Key đang nhập: app sẽ tự lưu khi bạn bấm Kiểm tra API hoặc Bắt đầu.' : state.apiBlocked ? `API tạm ngưng (${state.apiBlocked}); ${mode === 'api' ? 'Chỉ API chưa thể bắt đầu.' : 'Google vẫn hoạt động.'}` :
    state.config.hasKey ? 'Đã lưu key AI; để trống để giữ key. Mã kết nối app là mã riêng ở phía trên.' :
    mode === 'api' ? 'Chưa có API key. Chỉ API chưa thể bắt đầu; nhập key rồi Kiểm tra API.' : 'Chưa có API key AI: app vẫn chơi bằng Google. Nếu nhập key, app tự lưu trước khi Kiểm tra API hoặc Bắt đầu.';
  $('logs').replaceChildren(...state.logs.map(item => {
    const li = document.createElement('li'), time = document.createElement('time');
    time.textContent = new Date(item.at).toLocaleTimeString('vi-VN');
    li.append(time, document.createTextNode(item.message)); return li;
  }));
}
async function action(promise) {
  $('error').textContent = '';
  try {
    const result = await promise;
    if (!result.ok) { $('error').textContent = result.error; return null; }
    return result.value;
  } catch { $('error').textContent = 'Không liên lạc được với ứng dụng.'; return null; }
}
async function sync() {
  try { const result = await window.kahootApp.state(); if (result.ok) render(result.value); } catch {}
}
$('answer-mode').addEventListener('change', () => { $('answer-mode').dataset.dirty = '1'; if (latest) render(latest); });
for (const id of ['endpoint', 'model']) $(id).addEventListener('input', () => { $(id).dataset.dirty = '1'; });
$('key').addEventListener('input', () => { if (latest) render(latest); });
$('hms-preset').addEventListener('click', () => {
  if (!latest?.apiPreset || latest.running || latest.reconnecting) return;
  for (const id of ['endpoint','model']) { $(id).value = latest.apiPreset[id]; $(id).dataset.dirty = '1'; }
  $('error').textContent = 'Đã điền endpoint/model HMS mới. Nhập key HMS của bạn rồi Lưu hoặc Kiểm tra API.';
});
$('config-form').addEventListener('submit', async event => {
  event.preventDefault();
  const result = await action(window.kahootApp.save(currentConfig()));
  if (result) {
    $('key').value = ''; delete $('endpoint').dataset.dirty; delete $('model').dataset.dirty; delete $('answer-mode').dataset.dirty; render(result);
  }
});
$('play-form').addEventListener('submit', async event => {
  event.preventDefault(); busy = true; if (latest) render(latest);
  const result = await action(window.kahootApp.start({ pin: $('pin').value.trim(), nickname: $('nickname').value.trim(), config: currentConfig() }));
  busy = false; delete $('answer-mode').dataset.dirty; await sync();
  if (result !== null && latest?.config.hasKey) $('key').value = '';
});
$('stop').addEventListener('click', () => action(window.kahootApp.stop()));
$('test-api').addEventListener('click', async () => {
  $('test-api').disabled = true;
  const result = await action(window.kahootApp.testApi(currentConfig()));
  if (result) { $('error').textContent = result.message; if (latest?.config.hasKey) $('key').value = ''; }
  $('test-api').disabled = false; delete $('answer-mode').dataset.dirty; await sync();
});
$('copy-code').addEventListener('click', async () => {
  if (await action(window.kahootApp.copyPairingCode())) {
    $('copy-code').textContent = 'Đã sao chép'; setTimeout(() => { $('copy-code').textContent = 'Sao chép mã'; }, 1800);
  }
});
$('refresh').addEventListener('click', async () => { const result = await action(window.kahootApp.pairingCode()); if (result) render(result); });
window.kahootApp.onState(render);
window.addEventListener('focus', sync);
setInterval(sync, 2000);
void sync();
