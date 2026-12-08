import { searchUrl, matchEvidence } from './search.mjs';

let socket, authenticated = false, selectedTab = null, sessionId = null, running = false, runAbort;
let attached = false, joined = false;
let stoppingTask = null;
const requests = new Map(), ownedTabs = new Set();
const pause = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) { reject(new Error('cancelled')); return; }
  const cleanup = () => signal?.removeEventListener('abort', abort);
  const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
  const abort = () => { clearTimeout(timer); cleanup(); reject(new Error('cancelled')); };
  signal?.addEventListener('abort', abort, { once: true });
});
function event(name, value) {
  if (authenticated && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'event', name, value }));
}
function ensure(signal, sid = sessionId) {
  if (!running || !authenticated || signal?.aborted || sid !== sessionId) throw new Error('not-running');
}
async function page(message) {
  if (!Number.isInteger(selectedTab)) throw new Error('no-tab');
  const response = await chrome.tabs.sendMessage(selectedTab, message);
  if (response?.ok !== true) throw new Error('page-unavailable');
  return response.value;
}
async function input(method, params, signal, sid) {
  ensure(signal, sid);
  if (!attached) throw new Error('debugger-unavailable');
  await chrome.debugger.sendCommand({ tabId: selectedTab }, method, params);
  ensure(signal, sid);
}
async function click(point, signal, sid) {
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) throw new Error('invalid-point');
  await input('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point }, signal, sid);
  await input('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 }, signal, sid);
  // Always release even if cancelled after a press; never leave a mouse button held.
  try { await input('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 }, signal, sid); }
  catch (error) {
    if (attached) await chrome.debugger.sendCommand({ tabId: selectedTab }, 'Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 }).catch(() => {});
    throw error;
  }
}
async function key(name, signal, sid, modifiers = 0) {
  const codes = { ArrowUp: 38, ArrowDown: 40, a: 65 };
  const params = { key: name, code: name === 'a' ? 'KeyA' : name, windowsVirtualKeyCode: codes[name], modifiers };
  await input('Input.dispatchKeyEvent', { type: 'keyDown', ...params }, signal, sid);
  await input('Input.dispatchKeyEvent', { type: 'keyUp', ...params }, signal, sid);
}
async function typeText(point, value, signal, sid) {
  await click(point, signal, sid); await key('a', signal, sid, 2);
  await input('Input.insertText', { text: value }, signal, sid);
}
async function stop() {
  if (stoppingTask) return stoppingTask;
  stoppingTask = (async () => {
    running = false; joined = false; sessionId = null; runAbort?.abort();
    for (const job of requests.values()) if (job.method !== 'stop') job.abort.abort();
    if (selectedTab != null) await page({ type: 'deactivate' }).catch(() => {});
    if (attached) {
      attached = false; await chrome.debugger.detach({ tabId: selectedTab }).catch(() => {});
    }
    await Promise.all([...ownedTabs].map(id => chrome.tabs.remove(id).catch(() => {})));
    ownedTabs.clear();
  })().finally(() => { stoppingTask = null; });
  return stoppingTask;
}
async function joinRoom(params, signal) {
  const sid = params.sessionId, deadline = Date.now() + 30000;
  let previous = '';
  while (Date.now() < deadline) {
    ensure(signal, sid);
    const step = await page({ type: 'join-step', pin: params.pin, nickname: params.nickname });
    if (!step) {
      const state = await page({ type: 'inspect' });
      if (state.phase !== 'unknown' && state.phase !== 'join') { joined = true; return; }
      await pause(250, signal); continue;
    }
    if (step.field === previous) { await pause(250, signal); continue; }
    previous = step.field;
    await typeText(step.point, step.value, signal, sid);
    await pause(80, signal);
    const refreshed = await page({ type: 'join-step', pin: params.pin, nickname: params.nickname });
    if (!refreshed || refreshed.field !== step.field) throw new Error('join-changed');
    await click(refreshed.submit, signal, sid);
    await pause(250, signal);
  }
  throw new Error('join-timeout');
}
async function start(params, signal) {
  if (stoppingTask) await stoppingTask;
  signal?.throwIfAborted();
  if (!authenticated || selectedTab == null || running || typeof params.sessionId !== 'string' ||
      !/^\d{4,12}$/.test(params.pin ?? '') || typeof params.nickname !== 'string') throw new Error('invalid-start');
  const tab = await chrome.tabs.get(selectedTab);
  if (new URL(tab.url).origin !== 'https://kahoot.it') throw new Error('wrong-tab');
  runAbort = new AbortController();
  const sid = params.sessionId; sessionId = sid; running = true;
  try {
    await chrome.debugger.attach({ tabId: selectedTab }, '1.3'); attached = true;
    ensure(signal, sid);
    await page({ type: 'activate', sessionId: sid });
    void joinRoom(params, runAbort.signal).catch(async () => {
      if (sessionId !== sid || !running) return;
      event('disconnected', { sessionId: sid }); await stop();
    });
    return { started: true };
  } catch (error) { await stop(); throw error; }
}
async function search(q, signal) {
  const sid = q.sessionId; ensure(signal, sid);
  if (typeof q.prompt !== 'string' || q.prompt.length > 12000 || !Array.isArray(q.options)) throw new Error('invalid-search');
  const tab = await chrome.tabs.create({ url: searchUrl(q), active: false });
  ownedTabs.add(tab.id);
  try {
    ensure(signal, sid);
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      ensure(signal, sid);
      try {
        const data = await chrome.tabs.sendMessage(tab.id, { type: 'read-search' });
        if (data?.blocked) return null;
        if (Array.isArray(data?.blocks)) {
          const answer = matchEvidence(q, data.blocks);
          if (answer) return answer;
        }
      } catch {
        const current = await chrome.tabs.get(tab.id).catch(() => null);
        if (!current) return null;
        const url = new URL(current.url || 'https://www.google.com');
        if (url.hostname !== 'www.google.com' || url.pathname.startsWith('/sorry')) return null;
      }
      await pause(200, signal);
    }
    return null;
  } finally { ownedTabs.delete(tab.id); await chrome.tabs.remove(tab.id).catch(() => {}); }
}
async function submit(command, signal) {
  const sid = command.sessionId; ensure(signal, sid);
  if (!command.transactionId || typeof command.questionId !== 'string') throw new Error('invalid-submit');
  const base = { sessionId: sid, questionId: command.questionId, transactionId: command.transactionId, answer: command.answer };
  await page({ type: 'claim', ...base });
  try {
    const inspect = await page({ type: 'inspect' });
    const prepare = async (operation, part) => {
      ensure(signal, sid);
      return page({ type: 'prepare', ...base, operation, part });
    };
    if (inspect.kind === 'text') {
      const action = await prepare('text');
      await typeText(action.point, action.value, signal, sid);
      await pause(50, signal);
      await click((await prepare('submit')).point, signal, sid);
    } else if (inspect.kind === 'order') {
      for (let position = 0; position < command.answer.ids.length; position++) {
        const action = await prepare('order', { position, ids: command.answer.ids });
        for (let n = 0; n < action.moves; n++) { await key('ArrowUp', signal, sid); await pause(30, signal); }
      }
      // Re-read the final DOM order, not just the requested move count.
      const verified = await page({ type: 'verify-order', ...base });
      if (verified !== true) throw new Error('order-unconfirmed');
      await click((await prepare('submit')).point, signal, sid);
    } else if (inspect.kind === 'multiple') {
      const all = await page({ type: 'choice-ids', ...base });
      for (const id of all) {
        const action = await prepare('choice', { id, selected: command.answer.ids.includes(id) });
        if (!action.skip) { await click(action.point, signal, sid); await pause(25, signal); }
      }
      await click((await prepare('submit')).point, signal, sid);
    } else {
      const action = await prepare('choice', { id: command.answer.ids[0] });
      await click(action.point, signal, sid);
    }
    const confirmUntil = Date.now() + 1000;
    while (Date.now() < confirmUntil) {
      ensure(signal, sid);
      if (await page({ type: 'confirm', ...base })) return { submitted: true };
      await pause(50, signal);
    }
    throw new Error('submit-unconfirmed');
  } finally { await page({ type: 'release', ...base }).catch(() => {}); }
}

async function dispatch(message) {
  if (message.type === 'cancel') { requests.get(message.id)?.abort.abort(); return; }
  if (message.type !== 'request' || typeof message.id !== 'string' || requests.has(message.id)) return;
  const abort = new AbortController(); requests.set(message.id, { abort, method: message.method });
  const signal = runAbort && message.method !== 'start' && message.method !== 'stop' ?
    AbortSignal.any([abort.signal, runAbort.signal]) : abort.signal;
  try {
    let value;
    if (message.method === 'start') value = await start(message.params, signal);
    else if (message.method === 'stop') { await stop(); value = { stopped: true }; }
    else if (message.method === 'search') value = await search(message.params, signal);
    else if (message.method === 'submit') value = await submit(message.params, signal);
    else throw new Error('unknown-method');
    if (authenticated) socket.send(JSON.stringify({ type: 'response', id: message.id, ok: true, value }));
  } catch {
    if (authenticated && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'response', id: message.id, ok: false }));
  } finally { requests.delete(message.id); }
}
async function connect(code) {
  if (socket) { const old = socket; socket = null; authenticated = false; old.close(); await stop(); }
  const { token } = await chrome.storage.local.get('token');
  if (!code && !token) throw new Error('Chưa ghép nối. Nhập mã từ app.');
  const ws = new WebSocket('ws://127.0.0.1:43127/bridge'); socket = ws;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.close(); reject(new Error('Không kết nối được app. Kiểm tra app đang chạy.')); }, 8000);
    ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', ...(code ? { code } : { token }) }));
    ws.onmessage = async eventMessage => {
      let message; try { message = JSON.parse(eventMessage.data); } catch { return; }
      if (socket !== ws) return;
      if (message.type === 'authenticated') {
        clearTimeout(timer); authenticated = true;
        if (message.token) await chrome.storage.local.set({ token: message.token });
        if (selectedTab != null) event('selected', {});
        resolve();
      } else if (authenticated) void dispatch(message);
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      clearTimeout(timer);
      if (socket === ws) { socket = null; authenticated = false; void stop(); }
      reject(new Error('Kết nối đóng. Kiểm tra mã ghép nối và app.'));
    };
  });
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (sender.tab) {
    if (sender.tab.id !== selectedTab || message.type !== 'page-event' || !running ||
        !message.value || message.value.sessionId !== sessionId) return;
    if (message.name === 'phase' && joined && message.value.phase === 'join') {
      event('disconnected', { sessionId }); void stop(); return;
    }
    event(message.name, message.value); return;
  }
  (async () => {
    if (message.type === 'pair' || message.type === 'reconnect') {
      if (message.type === 'pair' && (typeof message.code !== 'string' || message.code.length > 100)) throw new Error('Mã không hợp lệ.');
      await connect(message.type === 'pair' ? message.code : undefined);
      return 'Đã ghép nối app.';
    }
    if (message.type === 'select') {
      if (!authenticated) throw new Error('Ghép nối app trước.');
      const tab = await chrome.tabs.get(message.tabId);
      if (new URL(tab.url).origin !== 'https://kahoot.it') throw new Error('Hãy chọn tab https://kahoot.it.');
      await stop(); selectedTab = tab.id;
      await page({ type: 'inspect' }); // Require content script ready, otherwise ask reload.
      event('selected', {}); return 'Đã kết nối tab này. Bắt đầu trong app.';
    }
    if (message.type === 'user-stop') { event('disconnected', { sessionId }); await stop(); return 'Đã dừng. Chọn lại tab để chạy tiếp.'; }
    if (message.type === 'status') return authenticated ? 'Đã kết nối app.' : 'Chưa kết nối app.';
    throw new Error('Lệnh không hợp lệ.');
  })().then(message => respond({ ok: true, message })).catch(error => respond({ ok: false, message: error.message.includes('Receiving end') ? 'Tải lại tab Kahoot rồi kết nối lại.' : error.message }));
  return true;
});
chrome.tabs.onRemoved.addListener(id => {
  ownedTabs.delete(id);
  if (id === selectedTab) { event('disconnected', { sessionId }); void stop(); selectedTab = null; }
});
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id !== selectedTab) return;
  if (change.status === 'loading' && running) { event('disconnected', { sessionId }); void stop(); }
});
chrome.debugger.onDetach.addListener(source => {
  if (source.tabId === selectedTab && attached) { attached = false; event('disconnected', { sessionId }); void stop(); }
});
