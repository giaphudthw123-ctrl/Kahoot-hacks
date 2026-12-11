import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';
import { WebSocket } from 'ws';

const testAppVersion = JSON.parse(await fs.readFile('package.json','utf8')).version;

// Runs the real Electron process, UI, IPC, vault and bridge on Windows.
// The extension peer and API response are controlled fixtures, not live services.
test('Windows desktop: unsaved API form, encrypted persistence, answers, reconnect, quota and app restart',
  { skip: process.platform !== 'win32', timeout: 120000 }, async t => {
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'kahoot-windows-native-'));
    let application, peer, lastPage;
    t.after(async () => {
      peer?.close();
      if (application && lastPage && !lastPage.isClosed()) {
        await fs.mkdir('release', { recursive: true });
        await lastPage.screenshot({ path: 'release/windows-desktop-final.png', fullPage: true }).catch(() => {});
      }
      if (application) await application.close();
      await fs.rm(profile, { force: true, recursive: true, maxRetries: 8, retryDelay: 250 });
    });

    async function launch() {
      const executablePath = process.env.KAHOOT_ELECTRON_PATH;
      application = await electron.launch({ executablePath, args: executablePath ? ['--disable-gpu'] : ['.', '--disable-gpu'],
        env: { ...process.env, KAHOOT_PROFILE_PATH: profile }, timeout: 30000 });
      let page;
      await until(() => {
        page = application.windows().find(w => w.url().endsWith('/index.html'));
        return Boolean(page);
      });
      await page.waitForFunction(() => document.getElementById('pair-code').textContent.length >= 16);
      lastPage = page;
      // Only this isolated test process sees the mock; no real key is used.
      await application.evaluate(() => {
        globalThis.__testApiMode = 'ok';
        globalThis.__testApiRequests = [];
        globalThis.fetch = async (url, options) => {
          globalThis.__testApiRequests.push({ url, body: JSON.parse(options.body) });
          if (globalThis.__testApiMode === 'quota') return new Response('{}', { status: 429 });
          const data = { choices: [{ index: 0, delta: { content: '{"ids":["B"]}' }, finish_reason: 'stop' }] };
          return new Response(`data: ${JSON.stringify(data)}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } });
        };
      });
      return page;
    }
    const readState = async page => (await page.evaluate(() => window.kahootApp.state())).value;
    let page = await launch();
    let state = await readState(page);
    await page.selectOption('#browser-mode','playwright');await page.waitForFunction(()=>!document.querySelector('#playwright-controls').hidden);
    await page.selectOption('#browser-mode','extension');await page.waitForFunction(()=>document.querySelector('#playwright-controls').hidden);
    assert.equal(state.secureStorage, true, 'Windows credential encryption must actually be available');
    assert.equal(state.pairingPersistent, true);
    const code = state.pairingCode;
    await page.locator('#edit-hotkey').click();await page.locator('#hotkey-key').press('K');await page.locator('#hotkey-ctrl').check();await page.locator('#save-hotkey').click();
    await page.waitForFunction(()=>!document.querySelector('#hotkey-dialog').open);

    await page.locator('#copy-code').click();
    assert.equal(await application.evaluate(({ clipboard }) => clipboard.readText()), code);

    // Changed fields must not be persisted or sent before explicit Save.
    const dummyKey = 'ci-placeholder-never-a-real-api-key';
    await page.locator('#endpoint').fill('https://api.example.test/custom/v1');
    await page.locator('#model').fill('fixture-model');
    await page.locator('#key').fill(dummyKey);
    await page.locator('#test-api').click();
    await page.waitForFunction(() => document.querySelector('#error').textContent.includes('Lưu cấu hình'));
    assert.equal((await readState(page)).config.endpoint,'');
    assert.equal(await application.evaluate(()=>globalThis.__testApiRequests.length),0);
    await page.locator('#config-form button[type=submit]').click();
    await page.waitForFunction(()=>document.querySelector('#key').value==='');
    await page.locator('#test-api').click();
    await page.waitForFunction(() => document.querySelector('#error').textContent.includes('Đáp án câu mẫu đúng'));
    state = await readState(page);
    assert.equal(state.config.hasKey, true);
    const requests = await application.evaluate(() => globalThis.__testApiRequests);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'https://api.example.test/custom/v1/chat/completions');
    assert.equal(requests[0].body.model, 'fixture-model');

    peer = new ControlledExtensionPeer();
    await peer.connect({ code });
    await page.waitForFunction(() => document.querySelector('#connection-tab').textContent.includes('đã ở trong phòng'));
    assert.equal(await page.locator('#pin').count(),0);assert.equal(await page.locator('#nickname').count(),0);
    await page.locator('#start').click();
    await until(() => peer.starts.length === 1);
    await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đang chạy');
    const session = peer.starts[0].sessionId;
    peer.question('native-q1');
    await until(() => peer.submissions.length === 1);
    assert.deepEqual(peer.submissions[0].answer, { ids: ['B'] });
    assert.equal(peer.submissions[0].source, 'api');

    peer.drop();
    await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đang nối lại');
    await peer.connect({ token: peer.token });
    await until(() => peer.starts.length === 2);
    assert.equal(peer.starts[1].sessionId, session);
    peer.question('native-q1'); // Old question must never be sent twice.
    peer.question('native-q2');
    await until(() => peer.submissions.length === 2);
    assert.deepEqual(peer.submissions.map(s => s.questionId), ['native-q1', 'native-q2']);

    await application.evaluate(() => { globalThis.__testApiMode = 'quota'; });
    peer.question('native-q3');
    await until(() => peer.submissions.length === 3);
    state = await readState(page);
    assert.equal(state.apiBlocked, 'http-429');
    assert.equal(peer.submissions[2].source, 'google');
    const quotaCount = await application.evaluate(() => globalThis.__testApiRequests.length);
    peer.question('native-q4');
    await until(() => peer.submissions.length === 4);
    assert.equal(await application.evaluate(() => globalThis.__testApiRequests.length), quotaCount);

    await page.locator('#stop').click();
    await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đã dừng');
    await page.selectOption('#answer-mode','google');
    await page.locator('#config-form button[type=submit]').click();
    await page.waitForFunction(()=>!document.querySelector('#answer-mode').dataset.dirty);
    peer.close();
    await application.close(); application = null;
    page = await launch();
    state = await readState(page);
    assert.equal(state.hotkey.key,'K');assert.equal(state.hotkey.ctrl,true);
    assert.equal(state.pairingCode, code, 'code must survive a real Windows process restart');
    assert.equal(state.config.hasKey, true, 'key must decrypt correctly after restart');
    assert.equal(state.config.answerMode,'google','answer source must survive Windows restart');
    assert.equal(await page.locator('#answer-mode').inputValue(),'google');
    assert.equal(state.apiBlocked, 'http-429', 'quota pause must survive restart');
    assert.equal(state.running, false, 'closing the app must not auto-start a new game');
    await peer.connect({ token: peer.token });
    await page.waitForFunction(() => document.querySelector('#connection-tab').textContent.includes('đã ở trong phòng'));
    await page.locator('#start').click();
    await until(() => peer.starts.length === 3);
    peer.question('native-q5');
    await until(() => peer.submissions.length === 5);
    assert.equal(peer.submissions[4].source, 'google');
    await until(async()=> (await readState(page)).lastAttempt?.status === 'submitted');
    assert.equal((await readState(page)).lastAttempt.source,'google');
    assert.equal(await application.evaluate(() => globalThis.__testApiRequests.length), 0);
    await page.locator('#stop').click();
    await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đã dừng');
    assert.equal((await readState(page)).lastAttempt?.questionId,'native-q5','last attempt survives Stop');
    await page.locator('#test-api').click();
    await page.waitForFunction(() => document.querySelector('#error').textContent.includes('Đáp án câu mẫu đúng'));
    assert.equal((await readState(page)).apiBlocked, null);

    const switched=await page.evaluate(()=>window.kahootApp.save({endpoint:'https://other.example.test/v1',model:'fixture-model',apiKey:'',answerMode:'google'}));
    assert.equal(switched.ok,false);assert.match(switched.error,/Endpoint đã đổi/);
    assert.equal((await readState(page)).config.endpoint,'https://api.example.test/custom/v1');

    const vault = await fs.readFile(path.join(profile, 'vault.json'), 'utf8');
    assert.equal(vault.includes(dummyKey), false);
    assert.equal(vault.includes(code), false);
    assert.equal(typeof JSON.parse(vault).encrypted, 'string');
    await page.locator('#use-dom').click();await page.waitForFunction(()=>document.querySelector('#browser-mode').value==='extension-dom');
    await application.close();application=null;page=await launch();assert.equal((await readState(page)).browserMode,'extension-dom');
    await page.selectOption('#browser-mode','extension');await page.waitForFunction(()=>document.querySelector('#browser-mode').value==='extension');
    const legacyVault=await application.evaluate(({safeStorage},vault)=>{
      const raw=JSON.parse(vault),config=JSON.parse(safeStorage.decryptString(Buffer.from(raw.encrypted,'base64')));
      delete config.providerFieldsResetV110;config.endpoint='https://legacy.example.test/v1';config.model='legacy';config.answerMode='both';
      return JSON.stringify({version:1,encrypted:safeStorage.encryptString(JSON.stringify(config)).toString('base64')});
    },vault);
    peer.close();await application.close();application=null;
    await fs.writeFile(path.join(profile,'vault.json'),legacyVault);
    page=await launch();state=await readState(page);
    assert.equal(state.config.endpoint,'');assert.equal(state.config.model,'');assert.equal(state.config.answerMode,'google');assert.equal(state.config.hasKey,true);assert.equal(state.pairingCode,code);
    const explicit=await page.evaluate(key=>window.kahootApp.save({endpoint:'https://explicit.example.test/v1',model:'explicit',apiKey:key,answerMode:'google'}),dummyKey);
    assert.equal(explicit.ok,true);
    await application.close();application=null;page=await launch();state=await readState(page);
    assert.equal(state.config.endpoint,'https://explicit.example.test/v1');assert.equal(state.config.model,'explicit');
    await page.evaluate(key=>window.kahootApp.save({endpoint:'',model:'',apiKey:key,answerMode:'google'}),dummyKey);
    // Native close/hide behavior; clicking the Windows shell tray itself is not simulated.
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).close());
    assert.equal(await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).isVisible()), false);
    await application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).show());
    await fs.mkdir('release', { recursive: true });
    await page.screenshot({ path: 'release/windows-desktop-preview.png', fullPage: true });
    await fs.writeFile('release/windows-desktop-verification.json', JSON.stringify({
      platform: process.platform, packaged: Boolean(process.env.KAHOOT_ELECTRON_PATH), status: 'passed',
      real: ['Electron Windows process', 'UI/preload/IPC', 'Windows safeStorage encrypt/decrypt after restart', 'clipboard', 'WebSocket bridge', 'main-process provider/arbiter'],
      fixtures: ['API responses', 'extension protocol peer', 'question snapshots', 'Google answer candidates'],
      checked: ['browser mode persists and extension stop acknowledged', 'legacy provider fields cleared once', 'later explicit provider save survives restart', 'playwright mode UI and runtime dependency', 'explicit save required', 'hotkey persistence', 'fixed code after process restart', 'Start in lobby without PIN', 'API answer', 'resume without duplicate', 'quota fallback', 'quota persistence', 'manual API re-enable', 'answer mode persistence', 'last attempt retained', 'endpoint key binding', 'close hides window'],
      unverified: ['Brave MV3 extension installed on a user computer', 'real Kahoot room DOM', 'live Google Search', 'live user API', 'clicking Windows shell tray menu'],
    }, null, 2));
  });

async function until(fn) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) { if (await fn()) return; await new Promise(resolve => setTimeout(resolve, 25)); }
  throw new Error('Desktop scenario did not reach expected state');
}

class ControlledExtensionPeer {
  starts = []; submissions = []; token = null; timers = new Map();
  status() { return { selected: true, protocol: 2, phase: 'lobby', title: 'Controlled Windows test room', tabId: 7, version: testAppVersion }; }
  connect(auth) {
    const ws = new WebSocket('ws://127.0.0.1:43127/bridge', { origin: `chrome-extension://${'a'.repeat(32)}` });
    this.ws = ws;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { ws.terminate(); reject(new Error('Controlled extension peer could not authenticate')); }, 12000);
      ws.on('error', reject);
      ws.on('close', code => { clearTimeout(timer); reject(new Error(`Controlled extension peer closed (${code})`)); });
      ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', ...auth })));
      ws.on('message', raw => {
        const message = JSON.parse(raw.toString());
        if (message.type === 'authenticated') {
          clearTimeout(timer);
          this.token = message.token ?? this.token;
          this.send({ type: 'event', name: 'selected', value: this.status() }); resolve();
        } else if (message.type === 'cancel') {
          clearTimeout(this.timers.get(message.id)); this.timers.delete(message.id);
        } else if (message.type === 'request') {
          const reply = value => this.send({ type: 'response', id: message.id, ok: true, value });
          if (message.method === 'status' || message.method === 'select-active') reply(this.status());
          else if (message.method === 'start') { this.starts.push(message.params); reply({ started: true }); }
          else if (message.method === 'submit') { this.submissions.push(message.params); reply({ submitted: true }); }
          else if (message.method === 'search') this.timers.set(message.id, setTimeout(() => { this.timers.delete(message.id); reply({ ids: ['A'] }); }, 150));
          else reply({ stopped: true });
        }
      });
    });
  }
  question(id) {
    this.send({ type: 'event', name: 'snapshot', value: {
      sessionId: this.starts.at(-1).sessionId, questionId: id, kind: 'single',
      prompt: 'Controlled fixture question', options: [{ id: 'A', text: 'Fixture answer A' }, { id: 'B', text: 'Fixture answer B' }],
      detectedWallMs: Date.now(), emittedWallMs: Date.now(), remainingMs: 15000,
    } });
  }
  send(message) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message)); }
  drop() { this.close(); }
  close() { for (const timer of this.timers.values()) clearTimeout(timer); this.timers.clear(); this.ws?.terminate(); }
}
