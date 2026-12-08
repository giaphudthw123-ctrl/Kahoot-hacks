const $ = id => document.getElementById(id);
let latest;
function render(state) {
  latest = state;
  $('pair-code').textContent = state.pairingCode;
  $('pair-expiry').textContent = Date.now() < state.pairingExpires ? 'Mã dùng một lần · hết hạn sau tối đa 2 phút' : 'Mã đã dùng hoặc hết hạn. Tạo mã mới nếu cần ghép nối.';
  $('connection').textContent = state.selected && state.connected ? 'Đã kết nối tab' : state.connected ? 'Chưa chọn tab' : 'Chưa kết nối';
  $('connection').classList.toggle('ok', state.connected && state.selected);
  $('running').textContent = state.running ? 'Đang chạy' : 'Đã dừng';
  $('running').classList.toggle('ok', state.running);
  $('message').textContent = state.message;
  $('start').disabled = state.running || !state.connected || !state.selected || !state.config.hasKey;
  $('stop').disabled = !state.running;
  for (const id of ['endpoint', 'model']) {
    if (document.activeElement !== $(id) && !$(id).dataset.dirty) $(id).value = state.config[id];
  }
  $('key-status').textContent = !state.secureStorage ? 'Kho bí mật hệ điều hành chưa sẵn sàng.' :
    state.config.hasKey ? 'Đã lưu key bằng kho bí mật hệ điều hành. Để trống để giữ key.' : 'Chưa có key. Nhập key mới và lưu cấu hình.';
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
for (const id of ['endpoint', 'model']) $(id).addEventListener('input', () => { $(id).dataset.dirty = '1'; });
$('config-form').addEventListener('submit', async event => {
  event.preventDefault();
  const result = await action(window.kahootApp.save({ endpoint: $('endpoint').value, model: $('model').value, apiKey: $('key').value }));
  if (result) {
    $('key').value = '';
    delete $('endpoint').dataset.dirty; delete $('model').dataset.dirty; render(result);
  }
});
$('play-form').addEventListener('submit', async event => {
  event.preventDefault();
  await action(window.kahootApp.start({ pin: $('pin').value.trim(), nickname: $('nickname').value.trim() }));
});
$('stop').addEventListener('click', () => action(window.kahootApp.stop()));
$('test-api').addEventListener('click', async () => {
  $('test-api').disabled = true;
  const result = await action(window.kahootApp.testApi());
  if (result) $('error').textContent = result.message;
  $('test-api').disabled = false;
});
$('refresh').addEventListener('click', async () => { const result = await action(window.kahootApp.pairingCode()); if (result) render(result); });
window.kahootApp.onState(render);
action(window.kahootApp.state()).then(state => { if (state) render(state); });
