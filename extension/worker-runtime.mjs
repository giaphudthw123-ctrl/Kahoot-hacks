import { answerSearchUrl as searchUrl, matchGoogleAnswer as matchEvidence, matchLensAnswer } from './google-answers.mjs';
import { isGoogleSearchPage, lensPromptUrl, lensSearchUrl, matchesLensPrompt } from './image-search.mjs';
import { inspectorExpression } from './adapter.mjs';
import { SearchTabs } from './search-window.mjs';

export function startWorker(chrome, WebSocket, options = {}) {

let socket, authenticated = false, selectedTab = null, sessionId = null, running = false, runAbort;
let attached = false, detaching = false, joined = false, readRevision = 0, searchWindow = null, answerMode = 'both', inputMode = 'debugger';
let stoppingTask = null, connectTask = null, selectionTask = null, reconnectTimer = null, heartbeatTimer = null;
let selectedInfo = null, reconnectAttempt = 0, disposed = false, authBlocked = false;
const reconnectDelays = options.reconnectDelays ?? [1000, 2000, 5000, 10000, 30000];
const heartbeatMs = options.heartbeatMs ?? 20000;
function statusSnapshot() {
  return { connected: authenticated && socket?.readyState === WebSocket.OPEN,
    selected: Number.isInteger(selectedTab) && Boolean(selectedInfo), tabId: selectedTab,
    title: selectedInfo?.title ?? '', phase: selectedInfo?.phase ?? 'unknown', joinField: selectedInfo?.joinField,
    running, inputMode, debuggerAttached: attached, protocol: 2, version: chrome.runtime.getManifest().version };
}
function scheduleReconnect() {
  if (disposed || authBlocked || reconnectTimer) return;
  const delay = reconnectDelays[Math.min(reconnectAttempt++, reconnectDelays.length - 1)];
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null; void connect().catch(() => {});
  }, delay);
}
async function inspectTab(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: 'inspect' });
    if (response?.ok && response.value?.contentVersion === chrome.runtime.getManifest().version) return response.value;
  } catch { /* A tab opened before installing/updating may not yet have the content script. */ }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  for (let i = 0; i < 10; i++) {
    try { const response = await chrome.tabs.sendMessage(tabId, { type: 'inspect' }); if (response?.ok && response.value?.contentVersion === chrome.runtime.getManifest().version) return response.value; } catch {}
    await pause(50);
  }
  throw new Error('reload-tab');
}
async function selectTab(tabId) {
  if (selectionTask) return selectionTask;
  selectionTask = (async () => {
    if (!authenticated) throw new Error('not-connected');
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url || new URL(tab.url).origin !== 'https://kahoot.it') throw new Error('wrong-tab');
    if (running && selectedTab !== tabId) await stop();
    const inspected = await inspectTab(tabId);
    selectedTab = tabId;
    selectedInfo = { title: tab.title ?? 'Kahoot', phase: inspected.phase, joinField: inspected.joinField };
    await chrome.storage.session?.set({ selectedTab: tabId });
    const status = statusSnapshot(); event('selected', status); return status;
  })().finally(() => { selectionTask = null; });
  return selectionTask;
}
async function selectActive() {
  if (running && selectedTab != null) return statusSnapshot();
  const active = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const activeKahoot = active.find(tab => tab.url && new URL(tab.url).origin === 'https://kahoot.it');
  if (activeKahoot) return selectTab(activeKahoot.id);
  if (selectedTab != null) {
    try { return await selectTab(selectedTab); } catch { selectedTab = null; selectedInfo = null; }
  }
  const tabs = await chrome.tabs.query({ url: 'https://kahoot.it/*' });
  if (tabs.length === 1) return selectTab(tabs[0].id);
  return statusSnapshot();
}
const requests = new Map(), mouseReplies = new Map();
let mouseSerial = 0;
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
  if (response?.ok !== true) throw new Error(/^[a-z-]{1,60}$/.test(response?.error) ? response.error : 'page-unavailable');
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
    running = false; joined = false; sessionId = null; ++readRevision; runAbort?.abort();
    for (const job of requests.values()) if (job.method !== 'stop') job.abort.abort();
    if (selectedTab != null) await page({ type: 'deactivate' }).catch(() => {});
    if (attached) {
      detaching=true;
      try{await chrome.debugger.detach({tabId:selectedTab});attached=false;}catch(error){if(/not attached/i.test(error.message??''))attached=false;}finally{detaching=false;}
    }
    const owner = searchWindow; searchWindow = null;
    await owner?.close();
  })().finally(() => { stoppingTask = null; });
  return stoppingTask;
}
async function joinRoom(params, signal) {
  const sid = params.sessionId, deadline = Date.now() + 30000;
  let previous = '', attempts = 0, submittedAt = 0;
  while (Date.now() < deadline) {
    ensure(signal, sid);
    const step = await page({ type: 'join-step', pin: params.pin, nickname: params.nickname });
    if (step?.error) { const error = new Error(step.error); error.maxLength = step.maxLength; throw error; }
    if (!step) {
      const state = await page({ type: 'inspect' });
      if (['lobby', 'question', 'waiting', 'intro'].includes(state.phase)) {
        joined = true;
        if (selectedInfo) selectedInfo.phase = state.phase;
        event('join-status', { sessionId: sid, stage: 'ready' }); event('status', statusSnapshot()); return;
      }
      await pause(250, signal); continue;
    }
    if (step.field !== previous) { previous = step.field; attempts = 0; submittedAt = 0; }
    if (submittedAt) {
      if (Date.now() - submittedAt > 8000) throw new Error('join-rejected');
      await pause(100, signal); continue;
    }
    if (step.currentValue !== step.value) {
      if (++attempts > 2) throw new Error('join-input-unconfirmed');
      event('join-status', { sessionId: sid, stage: step.field === 'pin' ? 'typing-pin' : 'typing-nickname' });
      await click(step.point, signal, sid);
      await page({ type: 'select-join-input', field: step.field, sessionId: sid });
      await input('Input.insertText', { text: step.value }, signal, sid);
      await pause(80, signal); continue;
    }
    if (!step.submit) { await pause(100, signal); continue; }
    ensure(signal, sid);
    await click(step.submit, signal, sid);
    submittedAt = Date.now();
    event('join-status', { sessionId: sid, stage: step.field === 'pin' ? 'pin-submitted' : 'nickname-submitted' });
    await pause(100, signal);
  }
  throw new Error('join-timeout');
}
async function start(params, signal) {
  if (stoppingTask) await stoppingTask;
  signal?.throwIfAborted();
  if(attached)throw new Error('debugger-detach-failed');
  if (!authenticated || selectedTab == null || running || typeof params.sessionId !== 'string' ||
      typeof params.pin !== 'string' || typeof params.nickname !== 'string') throw new Error('invalid-start');
  const tab = await chrome.tabs.get(selectedTab);
  if (new URL(tab.url).origin !== 'https://kahoot.it') throw new Error('wrong-tab');
  const initial = await inspectTab(selectedTab);
  const inRoom = ['lobby', 'question', 'waiting', 'intro'].includes(initial.phase);
  if (params.resume && !inRoom) throw new Error('resume-needs-room');
  if (!inRoom && ((initial.joinField !== 'nickname' && !/^\d{4,12}$/.test(params.pin)) || !params.nickname.trim())) throw new Error('invalid-player');
  selectedInfo = { title: tab.title ?? 'Kahoot', phase: initial.phase, joinField: initial.joinField };
  inputMode = params.inputMode === 'mouse' ? 'mouse' : 'debugger';
  if(inputMode==='mouse'&&!inRoom)throw new Error('resume-needs-room');
  answerMode = ['google','api','both'].includes(params.answerMode) ? params.answerMode : 'both';
  searchWindow = answerMode === 'api' ? null : new SearchTabs(chrome, selectedTab, () => event('notice', { sessionId: params.sessionId, code: 'history-cleanup-failed' }));
  runAbort = new AbortController();
  const sid = params.sessionId; sessionId = sid; running = true;
  try {
    if(inputMode!=='mouse'){await chrome.debugger.attach({ tabId: selectedTab }, '1.3'); attached = true;}
    ensure(signal, sid);
    await page({ type: 'activate', sessionId: sid });
    void joinRoom(params, runAbort.signal).catch(async error => {
      if (sessionId !== sid || !running) return;
      event('join-error', { sessionId: sid, code: /^[a-z-]{1,60}$/.test(error.message) ? error.message : 'join-failed', maxLength: error.maxLength }); await stop();
    });
    return { started: true };
  } catch (error) { await stop(); throw error; }
}
async function search(q, signal) {
  const sid = q.sessionId; ensure(signal, sid);
  if (typeof q.prompt !== 'string' || q.prompt.length > 12000 || !Array.isArray(q.options)) throw new Error('invalid-search');
  if (answerMode === 'api') throw new Error('google-disabled');
  const owner = searchWindow;
  let tab, lensContext;
  const lens = Boolean(q.imageUrl);
  const textSearch = searchUrl(q);
  const prompt = new URL(textSearch).searchParams.get('q');
  try { tab = await owner.open(lens ? lensSearchUrl(q.imageUrl) : textSearch, signal); }
  catch { ensure(signal,sid); throw new Error('google-tab-unavailable'); }
  try {
    ensure(signal, sid);
    const deadline = Date.now() + 120000;
    let previousStage = '', lastExcerpt = '', lastReport = 0, readerVersion = null, injectedUrl = null;
    const report = (stage, blocks = []) => {
      const excerpt = (blocks.find(b => b.kind === 'ai-overview')?.text ?? '').slice(0,800);
      if (stage === previousStage && (excerpt === lastExcerpt || Date.now() - lastReport < 1000)) return;
      previousStage = stage; lastExcerpt = excerpt; lastReport = Date.now();
      event('search-status', { sessionId: sid, questionId: q.questionId, stage, excerpt, readerVersion });
    };
    report(lens ? 'lens-loading' : 'loading');
    while (Date.now() < deadline) {
      ensure(signal, sid);
      try {
        const data = await chrome.tabs.sendMessage(tab.id, { type: 'read-search', lens });
        ensure(signal,sid);
        readerVersion = data?.readerVersion ?? null;
        if (data && readerVersion !== chrome.runtime.getManifest().version) { report('reader-unavailable'); throw new Error('google-reader-outdated'); }
        if (lens) await owner.track(tab.id);
        if (data?.blocked) { report('blocked'); return null; }
        if (lens) {
          if (data?.currentUrl && !lensContext) {
            const next = lensPromptUrl(data.currentUrl, prompt);
            if (next) {
              await owner.navigate(tab.id, next, signal);
              lensContext = new URL(next).searchParams.get('vsrid');
              report('lens-followup');
            }
            await pause(200, signal); continue;
          }
          if (!lensContext || !data?.currentUrl || !matchesLensPrompt(data.currentUrl, lensContext, prompt)) {
            await pause(200, signal); continue;
          }
        }
        if (Array.isArray(data?.blocks)) {
          // Ordinary snippets can render before AI Overview and echo a distractor.
          // Do not let that early text win the answer race for this question.
          const overviews = data.blocks.filter(b => b?.kind === 'ai-overview');
          const labels = Array.isArray(data.labels) ? data.labels : [];
          const answer = lens ? matchLensAnswer(q, overviews, labels) : matchEvidence(q, overviews);
          report(answer ? 'matched' : data.blocks.some(b => b.kind === 'ai-overview') ? 'ambiguous' : 'no-overview', data.blocks);
          if (answer) {
            event('search-evidence', { sessionId: sid, questionId: q.questionId,
              kind: lens ? 'lens' : 'ai-overview',
              ids: answer.ids, text: answer.text, texts: answer.ids ? answer.ids.map(id => q.options.find(o => o.id === id)?.text ?? id) : [answer.text],
              excerpt: (lens && labels[0]) || overviews.find(b => JSON.stringify(matchEvidence(q,[b])) === JSON.stringify(answer))?.text.slice(0,800) || '' });
            return answer;
          }
        }
      } catch (error) {
        if (error.message === 'google-reader-outdated') throw error;
        ensure(signal,sid);
        const current = await owner.track(tab.id);
        if (current === null) { report('closed'); return null; }
        const url = current?.url;
        if (!url || url === 'about:blank' || current.status === 'loading' ||
            (current.pendingUrl && current.pendingUrl !== url)) {
          await pause(200, signal);
          continue;
        }
        if (!isGoogleSearchPage(new URL(url))) { report('blocked'); return null; }
        if (injectedUrl !== url) {
          injectedUrl = url;
          await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['google.js'] }).catch(() => {});
        }
      }
      await pause(200, signal);
    }
    return null;
  } finally { await owner.release(tab.id); }
}
function requestMouse(id, action, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const actionId = String(++mouseSerial);
    const finish = (error, value) => {
      clearTimeout(timer); signal.removeEventListener('abort', abort); mouseReplies.delete(actionId);
      if (error) reject(error); else resolve(value);
    };
    const abort = () => finish(new Error('cancelled'));
    const timer = setTimeout(() => finish(new Error('mouse-unavailable')), 5200);
    signal.addEventListener('abort', abort, { once: true });
    mouseReplies.set(actionId, message => finish(message.ok ? null : new Error(message.error || 'mouse-unavailable'), message.value));
    try { socket.send(JSON.stringify({ type: 'mouse-input', id, actionId, action })); }
    catch { finish(new Error('mouse-unavailable')); }
  });
}

function nativeActions(base, requestId, signal, sid) {
  let window;
  const send = async (type, fields = {}) => {
    ensure(signal, sid);
    const tab = await chrome.tabs.get(selectedTab);
    if (!tab.active || !(await chrome.windows.get(tab.windowId)).focused) throw new Error('mouse-focus-required');
    ensure(signal, sid);
    const result = await requestMouse(requestId, { type, window, ...fields }, signal);
    ensure(signal, sid);
    return result;
  };
  const position = () => page({ type: 'mouse-position', ...base });
  const near = (a, b) => a && b && Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
  return {
    async click(prepare) {
      const initial = await prepare();
      const point = initial.point;
      const layout = await position(), zoom = await chrome.tabs.getZoom(selectedTab);
      if (!Number.isFinite(zoom) || zoom <= 0) throw new Error('mouse-target-unavailable');
      const side = Math.max(0, (layout.outerWidth - layout.innerWidth * zoom) / 2);
      let x = layout.screenX + side + point.x * zoom;
      let y = layout.screenY + Math.max(0, layout.outerHeight - layout.innerHeight * zoom - side) + point.y * zoom;
      if (near(layout.pointer, point)) y += point.y + 5 < layout.innerHeight ? 5 * zoom : -5 * zoom;
      // Calibrate the browser viewport from a trusted pointer event before clicking.
      for (let attempt = 0; attempt < 3; attempt++) {
        const time = Date.now();
        window = await send('move', { x: Math.round(x), y: Math.round(y) });
        let observed;
        for (let wait = 0; wait < 5; wait++) {
          await pause(20, signal);
          observed = (await position()).pointer;
          if (observed?.time >= time) break;
        }
        if (observed?.time >= time && near(observed, point) && near((await prepare()).point, point)) {
          await send('click');
          return initial;
        }
        if (!observed || observed.time < time) throw new Error('mouse-target-unavailable');
        x += (point.x - observed.x) * zoom;
        y += (point.y - observed.y) * zoom;
      }
      throw new Error('mouse-target-unavailable');
    },
    async key(key) { await position(); await send('key', { key }); },
    async text(text) { await position(); await send('text', { text }); },
  };
}

async function submit(command, signal, requestId) {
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
    const native = inputMode === 'mouse' ? nativeActions(base, requestId, signal, sid) : null;
    const activate = async (operation, part, initial) => {
      if (native) return native.click(() => prepare(operation, part));
      const action = initial ?? await prepare(operation, part);
      await click(action.point, signal, sid);
      return action;
    };
    if (inspect.kind === 'text') {
      const action = await prepare('text');
      if (native) {
        await activate('text');
        await native.key('SelectAll');
        await native.text(action.value);
      } else await typeText(action.point, action.value, signal, sid);
      await pause(50, signal);
      if (!await page({ type: 'verify-text', ...base })) throw new Error('text-unconfirmed');
      await activate('submit');
    } else if (inspect.kind === 'order') {
      for (let position = 0; position < command.answer.ids.length; position++) {
        const part = { position, ids: command.answer.ids, mouse: Boolean(native) };
        const action = await prepare('order', part);
        if (native && action.moves) await activate('order', part);
        for (let expected = action.moves; expected > 0; expected--) {
          if ((await prepare('order', part)).moves !== expected) throw new Error('order-unconfirmed');
          if (native) await native.key('ArrowUp'); else await key('ArrowUp', signal, sid);
          await pause(30, signal);
        }
      }
      if (await page({ type: 'verify-order', ...base }) !== true) throw new Error('order-unconfirmed');
      await activate('submit');
    } else if (inspect.kind === 'multiple') {
      const all = await page({ type: 'choice-ids', ...base });
      for (const id of all) {
        const part = { id, selected: command.answer.ids.includes(id) };
        const action = await prepare('choice', part);
        if (!action.skip) {
          await activate('choice', part, action);
          await pause(25, signal);
          if (!(await prepare('choice', part)).skip) throw new Error('selection-unconfirmed');
        }
      }
      await activate('submit');
    } else {
      const part = { id: command.answer.ids[0] };
      const action = await prepare('choice', part);
      if (action.target?.id !== command.answer.ids[0]) throw new Error('choice-target-mismatch');
      await page({ type: 'verify-choice-point', ...base, ...action.target, point: action.point });
      event('choice-target', { sessionId: sid, questionId: command.questionId, id: action.target.id, text: action.target.text });
      await activate('choice', part, action);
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
  const signal = runAbort && ['search', 'submit'].includes(message.method) ?
    AbortSignal.any([abort.signal, runAbort.signal]) : abort.signal;
  try {
    let value;
    if (message.method === 'status') value = statusSnapshot();
    else if (message.method === 'select-active') value = await selectActive();
    else if (message.method === 'start') value = await start(message.params, signal);
    else if (message.method === 'stop') { await stop(); value = { stopped: !attached, debuggerAttached: attached }; }
    else if (message.method === 'search') value = await search(message.params, signal);
    else if (message.method === 'submit') value = await submit(message.params, signal, message.id);
    else throw new Error('unknown-method');
    if (authenticated) socket.send(JSON.stringify({ type: 'response', id: message.id, ok: true, value }));
  } catch (error) {
    const code = /^[a-z-]{1,60}$/.test(error.message) ? error.message : 'extension-command-failed';
    if (authenticated && socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'response', id: message.id, ok: false, error: code }));
  } finally { requests.delete(message.id); }
}
async function connect(code) {
  if (disposed) throw new Error('disposed');
  if (authBlocked && !code) throw new Error('Mã đã đổi. Nhập lại mã cố định trong app.');
  if (authenticated && !code) { await selectActive(); return; }
  if (connectTask) return connectTask;
  connectTask = connectOnce(code).finally(() => { connectTask = null; });
  return connectTask;
}
async function connectOnce(code) {
  if (code) authBlocked = false;
  clearTimeout(reconnectTimer); reconnectTimer = null;
  clearInterval(heartbeatTimer);
  if (socket) { const old = socket; socket = null; authenticated = false; old.close(); await stop(); }
  const { token } = await chrome.storage.local.get('token');
  if (!code && !token) throw new Error('Chưa ghép nối. Nhập mã cố định từ app.');
  const ws = new WebSocket(options.bridgeUrl ?? 'ws://127.0.0.1:43127/bridge'); socket = ws;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.close(); reject(new Error('Không kết nối được app. Kiểm tra app đang chạy.')); }, 8000);
    ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', ...(code ? { code } : { token }) }));
    ws.onmessage = async eventMessage => {
      let message; try { message = JSON.parse(eventMessage.data); } catch { return; }
      if (socket !== ws) return;
      if (message.type === 'mouse-result') { mouseReplies.get(message.actionId)?.(message); return; }
      if (message.type === 'authenticated') {
        if (disposed) { ws.close(); reject(new Error('disposed')); return; }
        clearTimeout(timer); authenticated = true; reconnectAttempt = 0; authBlocked = false;
        if (message.token) await chrome.storage.local.set({ token: message.token });
        clearInterval(heartbeatTimer);
        // WebSocket control ping/pong alone does not extend the MV3 worker idle timer.
        heartbeatTimer = setInterval(() => {
          if (authenticated && socket === ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'heartbeat', state: statusSnapshot() }));
          }
        }, heartbeatMs);
        try { await selectActive(); } catch { event('status', statusSnapshot()); }
        resolve();
      } else if (authenticated && message.type !== 'heartbeat-ack') void dispatch(message);
    };
    ws.onerror = () => {};
    ws.onclose = closeEvent => {
      clearTimeout(timer);
      if (socket === ws) {
        socket = null; authenticated = false; clearInterval(heartbeatTimer);
        void stop();
        if (closeEvent.code === 1008) authBlocked = true;
        scheduleReconnect();
      }
      reject(new Error(closeEvent.code === 1008 ? 'Mã đã đổi hoặc token không hợp lệ. Ghép lại bằng mã trong app.' : 'Đang tự nối lại app; không cần nhập lại mã.'));
    };
  });
}
async function forwardSnapshot(value) {
  const sid = sessionId, tabId = selectedTab, revision = ++readRevision;
  try {
    ensure(runAbort?.signal, sid);
    if(inputMode==='mouse'){
      ensure(runAbort?.signal,sid);
      if(selectedTab===tabId&&revision===readRevision)event('snapshot',{...value,source:'mouse',emittedWallMs:Date.now()});
      return;
    }
    const result = await chrome.debugger.sendCommand({ tabId }, 'Runtime.evaluate', {
      expression: inspectorExpression(), returnByValue: true,
    });
    ensure(runAbort?.signal, sid);
    if (selectedTab !== tabId || revision !== readRevision) return;
    const p = result?.result?.value;
    // A transition between the isolated DOM scan and Inspector must not submit an old control.
    if (p?.phase !== 'question' || p.fingerprint !== value.fingerprint) {
      event('read-error', { sessionId: sid, code: 'inspector-mismatch' });
      await page({ type: 'retry-inspector', sessionId: sid, fingerprint: value.fingerprint }); return;
    }
    event('snapshot', { ...value, ...p, source: 'inspector', emittedWallMs: Date.now() });
  } catch {
    if (running && sid === sessionId && revision === readRevision) {
      event('read-error', { sessionId: sid, code: inputMode==='mouse'?'mouse-read-unavailable':'inspector-unavailable' });
      await page({ type: 'retry-inspector', sessionId: sid, fingerprint: value.fingerprint }).catch(() => {});
    }
  }
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (sender.tab) {
    if (sender.tab.id !== selectedTab || message.type !== 'page-event' || !running ||
        !message.value || message.value.sessionId !== sessionId) return;
    if (message.name === 'phase' && joined && message.value.phase === 'join') {
      event('disconnected', { sessionId }); void stop(); return;
    }
    if (message.name === 'phase' && selectedInfo) { selectedInfo.phase = message.value.phase; ++readRevision; }
    if (message.name === 'snapshot') { void forwardSnapshot(message.value); return; }
    event(message.name, message.value); return;
  }
  (async () => {
    if (message.type === 'pair' || message.type === 'reconnect') {
      if (message.type === 'pair' && (typeof message.code !== 'string' || message.code.length > 100)) throw new Error('Mã không hợp lệ.');
      await connect(message.type === 'pair' ? message.code : undefined);
      return 'Đã ghép nối app.';
    }
    if (message.type === 'select') {
      await selectTab(message.tabId); return 'Đã kết nối tab Kahoot, app đã nhận trạng thái.';
    }
    if (message.type === 'user-stop') { event('stopped', {}); await stop(); if(attached)throw new Error('Chưa gỡ được debugger. Bấm Hủy trên thanh Brave hoặc tải lại extension.'); return 'Đã dừng chơi; kết nối app vẫn được giữ.'; }
    if (message.type === 'status') {
      if (!authenticated) { try { await connect(); } catch {} }
      return authenticated ? (selectedInfo ? 'Đã nối app và tab Kahoot.' : 'Đã nối app, chưa chọn tab Kahoot.') :
        authBlocked ? 'Mã đã đổi. Nhập lại mã cố định trong app.' : 'Chưa nối được app; đang thử kết nối lại.';
    }
    throw new Error('Lệnh không hợp lệ.');
  })().then(message => respond({ ok: true, message, state: statusSnapshot() })).catch(error => respond({ ok: false, state: statusSnapshot(), message: error.message.includes('Receiving end') || error.message === 'reload-tab' ? 'Tải lại tab Kahoot rồi kết nối lại.' : error.message }));
  return true;
});
chrome.tabs.onRemoved.addListener(id => {
  if (id === selectedTab) { event('disconnected', { sessionId }); void stop(); selectedTab = null; selectedInfo = null; }
});
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id !== selectedTab) return;
  if (change.status === 'loading') {
    selectedInfo = null; event('status', statusSnapshot()); void stop();
  } else if (change.status === 'complete' && authenticated) {
    void selectTab(id).catch(() => { event('disconnected', { sessionId }); });
  }
});
chrome.debugger.onDetach.addListener(source => {
  if (source.tabId === selectedTab && attached) { attached = false; if(!detaching){event('disconnected', { sessionId }); void stop();} }
});

chrome.alarms?.onAlarm.addListener(alarm => {
  if (alarm.name === 'kahoot-reconnect' && !authenticated && !authBlocked) void connect().catch(() => {});
});
void chrome.alarms?.create('kahoot-reconnect', { periodInMinutes: 1 });
void (async () => {
  const state = await chrome.storage.session?.get('selectedTab');
  if (state && Number.isInteger(state.selectedTab)) selectedTab = state.selectedTab;
  try { await connect(); } catch {}
})();
return {
  status: statusSnapshot,
  async dispose() {
    disposed = true; clearTimeout(reconnectTimer); clearInterval(heartbeatTimer);
    await stop(); authenticated = false; socket?.close();
  },
};

}
