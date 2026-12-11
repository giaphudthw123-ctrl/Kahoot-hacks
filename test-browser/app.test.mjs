import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';
import { WebSocket } from 'ws';

test('Electron UI: preload, state, config validation, code rotation and hide-on-close', { timeout: 30000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'kahoot-electron-'));
  let application, ws, sessionId;
  t.after(async () => { ws?.terminate(); if (application) await application.close(); await fs.rm(profile, { force: true, recursive: true, maxRetries: 5, retryDelay: 200 }); });
  const args = ['.', '--no-sandbox', '--disable-gpu'];
  if (process.platform === 'linux') args.push('--ozone-platform=headless', '--kahoot-headless-test');
  application = await electron.launch({ args,
    env: { ...process.env, KAHOOT_PROFILE_PATH: profile },
  });
  let page;
  const windowDeadline = Date.now() + 15000;
  while (!page && Date.now() < windowDeadline) {
    page = application.windows().find(candidate => candidate.url().endsWith('/index.html'));
    if (!page) await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.ok(page, 'main window must navigate to index.html');
  await page.waitForSelector('#pair-code');
  await page.waitForFunction(() => document.querySelector('#pair-code').textContent.length > 5);
  assert.equal(await page.title(), 'Kahoot Assistant');
  const state = await page.evaluate(() => window.kahootApp.state());
  await page.selectOption('#browser-mode','playwright');await page.waitForFunction(()=>!document.querySelector('#playwright-controls').hidden);
  assert.equal((await page.evaluate(()=>window.kahootApp.state())).value.browserMode,'playwright');
  await page.selectOption('#browser-mode','extension');await page.waitForFunction(()=>document.querySelector('#playwright-controls').hidden);
  assert.equal(state.ok, true); assert.equal('apiKey' in state.value.config, false);
  assert.equal(await page.locator('#start').isDisabled(), false);
  assert.match(await page.locator('#key-status').textContent(), /vẫn chơi bằng Google/);
  for (const mode of ['google','api','both']) {
    await page.selectOption('#answer-mode',mode);
    await page.locator('#config-form button[type=submit]').click();
    await page.waitForFunction(mode=>document.querySelector('#answer-mode').value===mode&&!document.querySelector('#answer-mode').dataset.dirty,mode);
    assert.equal((await page.evaluate(()=>window.kahootApp.state())).value.config.answerMode,mode);
  }
  assert.equal(await page.locator('#endpoint').inputValue(),'');
  assert.equal(await page.locator('#model').inputValue(),'');
  assert.equal(await page.locator('#endpoint').getAttribute('placeholder'),'Nhập endpoint API của bạn');
  assert.equal(await page.locator('#model').getAttribute('placeholder'),'Nhập tên model');
  assert.equal(await page.locator('#hms-preset').count(),0);
  await page.locator('#edit-hotkey').click();
  await page.locator('#hotkey-key').press('K');await page.locator('#hotkey-ctrl').check();
  await page.locator('#save-hotkey').click();
  await page.waitForFunction(()=>!document.querySelector('#hotkey-dialog').open);
  assert.match(await page.locator('#hotkey-label').textContent(),/Ctrl \+ K/);
  await page.locator('#edit-hotkey').click();await page.locator('#hotkey-key').press('J');await page.locator('#cancel-hotkey').click();
  assert.match(await page.locator('#hotkey-label').textContent(),/Ctrl \+ K/);
  const draft=await page.evaluate(()=>window.kahootApp.testApi({endpoint:'https://example.test/v1',model:'draft',apiKey:'',answerMode:'both'}));
  assert.equal(draft.ok,false);assert.match(draft.error,/Lưu cấu hình/);
  assert.equal((await page.evaluate(()=>window.kahootApp.state())).value.config.endpoint,'');
  const first = await page.locator('#pair-code').textContent();
  await page.locator('#refresh').click();
  await page.waitForFunction(first => document.querySelector('#pair-code').textContent !== first, first);
  const invalid = await page.evaluate(() => window.kahootApp.save({ endpoint: 'http://bad.test', model: 'x', apiKey: 'placeholder' }));
  assert.equal(invalid.ok, false);
  assert.match(invalid.error, /Endpoint không hợp lệ/);
  await page.locator('#copy-code').click();
  const code = await page.locator('#pair-code').textContent();
  assert.equal(await application.evaluate(({ clipboard }) => clipboard.readText()), code);
  // A real local socket simulates the extension protocol, not a fake UI connection flag.
  ws = new WebSocket('ws://127.0.0.1:43127/bridge', { origin: `chrome-extension://${'a'.repeat(32)}` });
  ws.on('message', raw => {
    const message = JSON.parse(raw.toString());
    if (message.type === 'authenticated') ws.send(JSON.stringify({ type: 'event', name: 'selected', value: { selected: true, protocol: 2, phase: 'lobby', title: 'Đã vào!', tabId: 7, version: state.value.appVersion } }));
    if (message.type === 'request' && message.method === 'start') sessionId = message.params.sessionId;
    if (message.type === 'request') ws.send(JSON.stringify({ type: 'response', id: message.id, ok: true,
      value: message.method === 'status' ? { selected: true, protocol: 2, phase: 'lobby', title: 'Đã vào!', tabId: 7, version: state.value.appVersion } : message.method === 'stop' ? {stopped:true} : { started: true } }));
  });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  ws.send(JSON.stringify({ type: 'auth', code }));
  await page.waitForFunction(() => document.querySelector('#connection-tab').textContent.includes('đã ở trong phòng'));
  assert.equal(await page.locator('#pin').count(),0);assert.equal(await page.locator('#nickname').count(),0);
  // Test API reads the CURRENT form; blank key gives a Google-only explanation, not invalid-endpoint.
  await page.locator('#test-api').click();
  await page.waitForFunction(() => document.querySelector('#error').textContent.includes('vẫn có thể Bắt đầu bằng Google'));
  assert.doesNotMatch(await page.locator('#error').textContent(), /invalid-endpoint/);
  await page.locator('#edit-hotkey').focus();await page.keyboard.press('Control+k');
  await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đang chạy');
  assert.match(await page.locator('#message').textContent(), /bằng Google/);
  const now=Date.now();
  ws.send(JSON.stringify({type:'event',name:'snapshot',value:{sessionId,questionId:'ui-evidence',kind:'single',prompt:'Evidence remains after result',options:[{id:'A',text:'One'},{id:'B',text:'Two'}],hasMedia:false,source:'inspector',detectedWallMs:now,emittedWallMs:now,remainingMs:5000}}));
  await page.waitForFunction(()=>document.querySelector('#attempt-question').textContent==='Evidence remains after result');
  ws.send(JSON.stringify({type:'event',name:'search-status',value:{sessionId,questionId:'ui-evidence',stage:'ambiguous',excerpt:'AI answer not uniquely matched'}}));
  await page.waitForFunction(()=>document.querySelector('#attempt-excerpt').textContent==='AI answer not uniquely matched');
  ws.send(JSON.stringify({type:'event',name:'phase',value:{sessionId,phase:'waiting'}}));
  await page.waitForFunction(()=>document.querySelector('#read-question').textContent==='');
  assert.equal(await page.locator('#attempt-question').textContent(),'Evidence remains after result');
  assert.match(await page.locator('#attempt-result').textContent(),/Kahoot đã đóng câu/);
  await page.keyboard.press('Control+k');
  await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đã dừng');
  assert.equal(ws.readyState, WebSocket.OPEN);
  await page.locator('#use-dom').click();
  await page.waitForFunction(()=>document.querySelector('#browser-mode').value==='extension-dom');
  assert.equal((await page.evaluate(()=>window.kahootApp.state())).value.browserMode,'extension-dom');


  assert.equal(await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length), 2);
  await fs.mkdir('release', { recursive: true });
  await page.screenshot({ path: 'release/app-preview.png', fullPage: true });
  await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).close());
  assert.equal(await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).isVisible()), false);
  // Linux disables native tray in headless mode. Windows creates the real tray; clicking the shell tray menu is not exercised.
});
