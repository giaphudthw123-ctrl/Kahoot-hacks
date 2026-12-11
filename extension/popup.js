const $ = id => document.getElementById(id);
function render(state) {
  if (!state) return;
  $('app-state').textContent = state.connected ? 'App ↔ Brave: đã kết nối' : 'App ↔ Brave: đang chờ / tự nối lại';
  $('tab-state').textContent = state.connected && state.selected ? `Tab đã nhận: ${state.title || 'Kahoot'} · ${state.running ? 'đang chơi' : state.phase} · ${state.running?(state.inputMode==='mouse'?'Chuột thật (SendInput) — không debugger':'Extension debugger'):'đã dừng'}` : 'Tab Kahoot: chưa nhận';
  $('version').textContent = `v${state.version}`;
}
async function send(type, data = {}) {
  try {
    const result = await chrome.runtime.sendMessage({ type, ...data });
    render(result?.state);
    $('status').textContent = result?.message ?? (result?.ok ? 'Đã thực hiện.' : 'Chưa thực hiện được.');
    if (result?.ok && type === 'pair') $('code').value = '';
  } catch { $('status').textContent = 'Extension chưa sẵn sàng. Thử tải lại extension.'; }
}
$('pair').onclick = () => send('pair', { code: $('code').value.trim() });
$('reconnect').onclick = () => send('reconnect');
$('select').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await send('select', { tabId: tab?.id });
};
$('stop').onclick = () => send('user-stop');
send('status');
setInterval(async () => { try { render((await chrome.runtime.sendMessage({ type: 'status' }))?.state); } catch {} }, 2000);
