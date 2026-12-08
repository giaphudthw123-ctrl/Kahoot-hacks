import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';
import { WebSocket } from 'ws';

test('Electron UI: preload, state, config validation, code rotation and hide-on-close', { timeout: 30000 }, async t => {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'kahoot-electron-'));
  t.after(() => fs.rm(profile, { force: true, recursive: true }));
  const application = await electron.launch({ args: ['.', '--no-sandbox', '--ozone-platform=headless', '--disable-gpu', '--kahoot-headless-test'],
    env: { ...process.env, KAHOOT_PROFILE_PATH: profile },
  });
  t.after(() => application.close());
  let page;
  for (const candidate of application.windows()) if (candidate.url().endsWith('/index.html')) page = candidate;
  if (!page) page = await application.waitForEvent('window', { predicate: candidate => candidate.url().endsWith('/index.html') });
  await page.waitForSelector('#pair-code');
  await page.waitForFunction(() => document.querySelector('#pair-code').textContent.length > 5);
  assert.equal(await page.title(), 'Kahoot Assistant');
  const state = await page.evaluate(() => window.kahootApp.state());
  assert.equal(state.ok, true); assert.equal('apiKey' in state.value.config, false);
  assert.equal(await page.locator('#start').isDisabled(), false);
  assert.match(await page.locator('#key-status').textContent(), /vẫn chơi bằng Google/);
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
  const ws = new WebSocket('ws://127.0.0.1:43127/bridge', { origin: `chrome-extension://${'a'.repeat(32)}` });
  t.after(() => ws.close());
  ws.on('message', raw => {
    const message = JSON.parse(raw.toString());
    if (message.type === 'authenticated') ws.send(JSON.stringify({ type: 'event', name: 'selected', value: { selected: true, protocol: 2, phase: 'lobby', title: 'Đã vào!', tabId: 7, version: '0.1.1' } }));
    if (message.type === 'request') ws.send(JSON.stringify({ type: 'response', id: message.id, ok: true,
      value: message.method === 'status' ? { selected: true, protocol: 2, phase: 'lobby', title: 'Đã vào!', tabId: 7, version: '0.1.1' } : { started: true } }));
  });
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  ws.send(JSON.stringify({ type: 'auth', code }));
  await page.waitForFunction(() => document.querySelector('#connection-tab').textContent.includes('đã ở trong phòng'));
  assert.equal(await page.locator('#pin').getAttribute('required'), null);
  // Test API reads the CURRENT form; blank key gives a Google-only explanation, not invalid-endpoint.
  await page.locator('#test-api').click();
  await page.waitForFunction(() => document.querySelector('#error').textContent.includes('vẫn có thể Bắt đầu bằng Google'));
  assert.doesNotMatch(await page.locator('#error').textContent(), /invalid-endpoint/);
  await page.locator('#start').click();
  await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đang chạy');
  assert.match(await page.locator('#message').textContent(), /bằng Google/);
  await page.locator('#stop').click();
  await page.waitForFunction(() => document.querySelector('#running').textContent === 'Đã dừng');
  assert.equal(ws.readyState, WebSocket.OPEN);

  assert.equal(await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length), 2);
  await fs.mkdir('release', { recursive: true });
  await page.screenshot({ path: 'release/app-preview.png', fullPage: true });
  await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).close());
  assert.equal(await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).isVisible()), false);
  // Native tray creation is intentionally disabled in this headless check, not validated here.
});
