import { normalizeHotkey, hotkeyLabel, matchesHotkey } from './hotkey.mjs';
const $ = id => document.getElementById(id);
let latest, busy = false, editingHotkey = null;
const currentConfig = () => ({ endpoint: $('endpoint').value, model: $('model').value, apiKey: $('key').value, answerMode: $('answer-mode').value });
function render(state) {
  latest = state;
  const experimental = state.browserMode === 'playwright';
  document.querySelector('.pair').hidden = experimental;
  $('browser-mode').value = state.browserMode ?? 'extension';
  $('browser-mode').disabled = state.running || state.reconnecting || busy;
  $('playwright-controls').hidden = !experimental;
  $('extension-debugger-note').hidden=experimental;
  $('browser-mode').querySelector('[value="mouse"]').disabled = !state.mouseSupported;
  $('extension-debugger-note').textContent = state.browserMode === 'mouse'
    ? 'Đưa cửa sổ Brave và đúng tab Kahoot lên trước. App sẽ di chuyển chuột thật để trả lời.'
    : 'Chế độ debugger hiển thị thanh gỡ lỗi của Brave.';
  $('playwright-open').disabled = busy || state.playwrightOpen;
  $('playwright-close').disabled = busy || !state.playwrightOpen;
  $('accessibility-snapshot').textContent = state.accessibilitySnapshot || 'Chưa có snapshot câu hỏi.';
  $('hotkey-label').textContent = hotkeyLabel(state.hotkey);
  $('app-version').textContent = `v${state.appVersion}`;
  $('pair-code').textContent = state.pairingCode;
  $('pair-expiry').textContent = state.pairingPersistent ? 'Mã cố định · giữ cả khi mở lại app · chỉ đổi khi bạn bấm Đổi mã' : 'Mã không hết hạn trong phiên này; kho bí mật OS chưa sẵn sàng để lưu qua lần mở lại.';
  const connected = state.connected, selected = connected && state.selected;
  $('connection').textContent = state.reconnecting ? 'Đang tự nối lại' : selected ? 'Đã nối app và tab' : connected ? 'Đã nối Brave' : 'Đang chờ Brave';
  $('connection').classList.toggle('ok', selected);
  $('connection-app').textContent = connected ? experimental ? 'App ↔ Playwright: đã nối' : 'App ↔ Brave: đã nối' : 'App ↔ Brave: chưa nối';
  $('connection-app').classList.toggle('ok', connected);
  $('connection-tab').textContent = selected ? `Tab: ${state.selection?.phase === 'lobby' ? 'đã ở trong phòng' : 'đã nhận'}` : 'Tab: chưa nhận';
  $('connection-tab').classList.toggle('ok', selected);
  const mode = state.config.answerMode ?? 'both';
  if (!$('answer-mode').dataset.dirty) $('answer-mode').value = mode;
  $('answer-mode').disabled = state.running || state.reconnecting || busy;
  $('mode-detail').textContent = $('answer-mode').value === 'api' ? 'Chỉ gọi API. Thiếu key hoặc API lỗi: báo và dừng, không mở Google.' : $('answer-mode').value === 'google' ? 'Chỉ tìm Google; không gửi câu hỏi lên API.' : 'Hai nguồn chạy đồng thời; thiếu key hoặc API tạm ngưng thì dùng Google.';
  const parallel = mode === 'both' && state.config.hasKey && !state.apiBlocked;
  $('connection-api').textContent = mode === 'api' ? 'Đáp án: Chỉ API' : parallel ? 'Đáp án: API + Google' : 'Đáp án: Google';
  $('connection-detail').textContent = selected ? `${state.selection?.title || 'Kahoot'}${state.selection?.version ? ` · Extension ${state.selection.version}` : ''}` : connected ? 'Brave đã nối. Mở tab kahoot.it; nếu có nhiều tab hãy chọn Kết nối tab này.' : 'Mở Brave và ghép nối trong extension. Nếu đã ghép, extension sẽ tự nối lại.';
  $('running').textContent = state.reconnecting ? 'Đang nối lại' : state.running ? 'Đang chạy' : 'Đã dừng';
  $('running').classList.toggle('ok', state.running);
  $('message').textContent = state.message;
  $('read-source').textContent = state.reading ? `Nguồn: ${state.reading.source} · ${state.reading.options.length} lựa chọn${state.reading.hasImage ? ' · có ảnh' : ''}` : 'Chưa đọc câu hỏi hiện tại.';
  $('read-question').textContent = state.reading?.prompt ?? '';
  $('read-options').replaceChildren(...(state.reading?.options ?? []).map(option => {
    const li = document.createElement('li'); li.textContent = `${option.id}. ${option.text}`; return li;
  }));
  $('read-reason').textContent = state.reading?.manualReason === 'image-loading' ? 'Đang chờ ảnh câu hỏi' : state.reading?.manualReason ? `Lý do nhường: ${state.reading.manualReason}` : state.readError ? `Lỗi đọc: ${state.readError}` : '';
  const attempt = state.lastAttempt;
  $('attempt-question').textContent = attempt?.prompt ?? 'Chưa có câu hỏi.';
  const status = { 'waiting-image': 'Đang chờ ảnh câu hỏi', solving: 'Đang tìm đáp án', preparing: 'Đang gửi', submitted: 'Đã gửi (chưa xác minh đúng/sai)', cancelled: 'Đã hủy', failed: 'Gửi chưa được xác nhận', skipped: 'Đã bỏ qua', manual: 'Bạn tự trả lời' };
  const source = { google: 'Google', api: 'API', random: 'Ngẫu nhiên vì hết hạn chờ' };
  const selectedAnswer = attempt?.answer?.ids ? attempt.answer.ids.map(id => `${id} → ${attempt.options.find(o => o.id === id)?.text ?? id}`).join(' | ') : attempt?.answer?.text ?? '';
  const reasons = { 'no-image-answer': 'Chưa có đáp án hợp lệ cho ảnh trước hạn', 'phase-waiting': 'Kahoot đã đóng câu khi app còn tìm đáp án', 'connection-lost': 'Kết nối gián đoạn', 'tab-loading': 'Tab Kahoot tải lại', 'deadline-no-valid-answer': 'Chưa có đáp án hợp lệ trước hạn', 'manual-answer': 'Bạn đã thao tác câu này' };
  const submitErrors = { 'mouse-focus-required': 'Đưa tab Kahoot lên trước để dùng chuột thật', 'mouse-target-unavailable': 'Chưa xác nhận được vị trí con trỏ', 'mouse-unavailable': 'Windows SendInput chưa phản hồi', 'order-unconfirmed': 'Thứ tự trên trang chưa khớp', 'text-too-long': 'Đáp án dài hơn giới hạn ô nhập', 'text-unconfirmed': 'Ô nhập chưa chứa đủ nội dung đáp án', 'submit-unconfirmed': 'Kahoot chưa xác nhận gửi đáp án.', 'choice-target-mismatch': 'Vị trí nút không khớp lựa chọn', 'stale-question': 'Câu đã thay đổi trước khi gửi', 'question-unavailable': 'Câu không còn sẵn sàng', obscured: 'Nút bị che', 'not-interactable': 'Nút chưa sẵn sàng' };
  $('attempt-result').textContent = attempt ? [status[attempt.status] ?? attempt.status, source[attempt.source], selectedAnswer, reasons[attempt.reason] ?? attempt.reason, submitErrors[attempt.submitError] ?? attempt.submitError].filter(Boolean).join(' · ') : '';
  const googleStates = { 'lens-loading': 'Đang tìm ảnh bằng Google Lens', 'lens-followup': 'Đang tra câu hỏi theo ảnh đã nhận diện', loading: 'Đang tải', 'no-overview': 'Chưa đọc được AI Overview', ambiguous: 'AI Overview chưa khớp đáp án', matched: 'Đã khớp đáp án', blocked: 'Bị chặn/cần xác minh', closed: 'Tab đã đóng', 'reader-unavailable': 'Bộ đọc chưa đồng bộ' };
  $('attempt-google').textContent = attempt?.googleStatus ? `Google: ${googleStates[attempt.googleStatus] ?? attempt.googleStatus}${attempt.googleReaderVersion ? ` · Bộ đọc ${attempt.googleReaderVersion}` : ''}` : '';
  $('attempt-excerpt').textContent = attempt?.googleExcerpt ?? '';
  $('start').disabled = busy || state.running || state.reconnecting;
  $('stop').disabled = !state.running && !state.reconnecting;
  const inRoom = selected && ['lobby', 'question', 'waiting', 'intro'].includes(state.selection?.phase);
  $('room-status').textContent = inRoom ? 'Đã tham gia phòng trên Brave. Bắt đầu sẽ dùng phòng đang mở, không nhập lại PIN/nickname.' : 'Tự vào phòng Kahoot trong Brave trước, rồi bấm Bắt đầu ở đây.';
  $('start-reason').textContent = state.running ? '' : state.reconnecting ? 'Đang tự nối lại phiên chơi. Bấm Dừng nếu không muốn tiếp tục.' : !connected ? 'Cần nối Brave trước. Bạn vẫn có thể bấm Bắt đầu để xem hướng dẫn lỗi.' : !selected ? 'App sẽ thử nhận tab khi bạn bấm Bắt đầu.' : mode === 'api' ? state.config.hasKey && !state.apiBlocked ? 'Sẵn sàng dùng Chỉ API.' : 'Chỉ API cần key hợp lệ; không tự chuyển Google.' : parallel ? 'Sẵn sàng. Nếu đổi cấu hình, bấm Lưu cấu hình trước.' : state.apiBlocked ? 'API đang tạm ngưng. Vẫn Bắt đầu bằng Google; đổi key hoặc kiểm tra API thành công để bật lại.' : 'Sẵn sàng chơi bằng Google, không cần API key.';
  for (const id of ['endpoint', 'model']) {
    if (document.activeElement !== $(id) && !$(id).dataset.dirty) $(id).value = state.config[id];
  }
  $('key-status').textContent = $('key').value.trim() ? 'Key đang nhập chưa được lưu. Bấm Lưu cấu hình trước.' : state.apiBlocked ? `API tạm ngưng (${state.apiBlocked}); ${mode === 'api' ? 'Chỉ API chưa thể bắt đầu.' : 'Google vẫn hoạt động.'}` :
    state.config.hasKey ? 'Đã lưu key AI; để trống để giữ key. Mã kết nối app là mã riêng ở phía trên.' :
    mode === 'api' ? 'Chưa có API key. Chỉ API chưa thể bắt đầu; nhập key rồi Kiểm tra API.' : 'Chưa có API key AI: app vẫn chơi bằng Google. Nhập key rồi bấm Lưu cấu hình nếu muốn dùng API.';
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
$('config-form').addEventListener('submit', async event => {
  event.preventDefault();
  const result = await action(window.kahootApp.save(currentConfig()));
  if (result) {
    $('key').value = ''; delete $('endpoint').dataset.dirty; delete $('model').dataset.dirty; delete $('answer-mode').dataset.dirty; render(result);
  }
});
$('play-form').addEventListener('submit', async event => {
  event.preventDefault(); busy = true; if (latest) render(latest);
  const result = await action(window.kahootApp.start({ config: currentConfig() }));
  busy = false; await sync();
  if (result !== null && latest?.config.hasKey) $('key').value = '';
});
$('stop').addEventListener('click', () => action(window.kahootApp.stop()));
$('test-api').addEventListener('click', async () => {
  $('test-api').disabled = true;
  const result = await action(window.kahootApp.testApi(currentConfig()));
  if (result) { $('error').textContent = result.message; if (latest?.config.hasKey) $('key').value = ''; }
  $('test-api').disabled = false; await sync();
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

function previewHotkey() {
  editingHotkey = {key:editingHotkey?.key ?? '',ctrl:$('hotkey-ctrl').checked,alt:$('hotkey-alt').checked,shift:$('hotkey-shift').checked};
  $('hotkey-key').value=editingHotkey.key;
  $('hotkey-preview').textContent=editingHotkey.key ? hotkeyLabel(editingHotkey) : 'Chưa chọn phím chính';
}
$('edit-hotkey').addEventListener('click',()=>{
  editingHotkey=latest?.hotkey ? {...latest.hotkey} : {key:'',ctrl:false,alt:false,shift:false};
  for(const name of ['ctrl','alt','shift']) $('hotkey-'+name).checked=editingHotkey[name];
  $('hotkey-error').textContent='';previewHotkey();$('hotkey-dialog').showModal();$('hotkey-key').focus();
});
$('hotkey-key').addEventListener('keydown',event=>{
  if(event.key==='Escape')return;
  event.preventDefault();event.stopPropagation();
  if(['Control','Alt','Shift','Meta'].includes(event.key)||event.repeat)return;
  const key=event.code.startsWith('Key')?event.code.slice(3):event.code.startsWith('Digit')?event.code.slice(5):event.code;
  editingHotkey.key=key;
  for(const name of ['ctrl','alt','shift']) if(event[name+'Key']) $('hotkey-'+name).checked=true;
  previewHotkey();
});
for(const name of ['ctrl','alt','shift']) $('hotkey-'+name).addEventListener('change',previewHotkey);
$('cancel-hotkey').addEventListener('click',()=>$('hotkey-dialog').close());
async function saveHotkey(value) {
  try {
    const normalized=normalizeHotkey(value);
    const result=await window.kahootApp.saveHotkey(normalized);
    if(!result.ok)throw new Error(result.error);
    render(result.value);$('hotkey-dialog').close();
  }catch(error){$('hotkey-error').textContent=error.message;}
}
$('save-hotkey').addEventListener('click',()=>saveHotkey(editingHotkey));
$('clear-hotkey').addEventListener('click',()=>saveHotkey(null));
window.addEventListener('keydown',event=>{
  if(!document.hasFocus()||$('hotkey-dialog').open||event.defaultPrevented||!matchesHotkey(latest?.hotkey,event))return;
  if(event.target.closest('input,select,textarea,[contenteditable="true"]'))return;
  event.preventDefault();
  if(latest.running||latest.reconnecting) $('stop').click();
  else if(!busy) $('play-form').requestSubmit();
});

$('browser-mode').addEventListener('change',async()=>{
  const result=await action(window.kahootApp.browserMode($('browser-mode').value));if(result)render(result);else await sync();
});
$('playwright-open').addEventListener('click',async()=>{busy=true;if(latest)render(latest);const result=await action(window.kahootApp.openPlaywright());busy=false;if(result)render(result);else await sync();});
$('playwright-close').addEventListener('click',async()=>{const result=await action(window.kahootApp.closePlaywright());if(result)render(result);});
