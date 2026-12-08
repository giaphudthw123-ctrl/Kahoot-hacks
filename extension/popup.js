const $ = id => document.getElementById(id);
async function send(type, data = {}) {
  try {
    const result = await chrome.runtime.sendMessage({ type, ...data });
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
