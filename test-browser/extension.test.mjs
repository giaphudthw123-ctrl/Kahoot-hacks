import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { chromium } from 'playwright';
import { Bridge } from '../src/bridge/server.mjs';
import { Coordinator } from '../src/core/coordinator.mjs';

test('MV3 integration: pair → choose tab → join → trusted answers → stop and clean Google tabs', { timeout: 90000 }, async t => {
  const bridge = await new Bridge().listen(); t.after(() => bridge.close());
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'kahoot-extension-test-'));
  t.after(() => fs.rm(profile, { recursive: true, force: true }));
  const extension = path.resolve('extension');
  const browser = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', headless: true,
    ignoreDefaultArgs: ['--disable-extensions'],
    args: ['--enable-unsafe-extension-debugging', '--no-sandbox'],
  });
  t.after(() => browser.close());
  try {
    const cdp = await browser.browser().newBrowserCDPSession();
    await cdp.send('Extensions.loadUnpacked', { path: extension });
    await cdp.detach();
  } catch (error) {
    if (/disabled by the administrator/i.test(error.message)) {
      t.skip('Managed Chromium policy prohibits unpacked extensions. Full MV3 integration requires an allowed local Brave environment.');
      return;
    }
    throw error;
  }
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker');
  const extensionId = new URL(worker.url()).host;
  const fixture = await fs.readFile('test-browser/fixture.html', 'utf8');
  await browser.route('https://kahoot.it/**', route => route.fulfill({ body: fixture, contentType: 'text/html' }));
  await browser.route('https://www.google.com/**', route => route.fulfill({
    body: '<html><body><div class="ILfuVd">Hà Nội là thủ đô Việt Nam.</div></body></html>', contentType: 'text/html',
  }));
  const popup = await browser.newPage(); await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const call = (type, data = {}) => popup.evaluate(payload => chrome.runtime.sendMessage(payload), { type, ...data });
  assert.equal((await call('pair', { code: bridge.code })).ok, true);
  const tab = await browser.newPage(); await tab.goto('https://kahoot.it/');
  const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ url: 'https://kahoot.it/*' }))[0].id);
  assert.equal((await call('select', { tabId })).ok, true);
  const sid = 'integration-session';
  await bridge.request('start', { sessionId: sid, pin: '123456', nickname: 'Player' });
  await tab.waitForFunction(() => window.joined.length === 2);
  assert.deepEqual(await tab.evaluate(() => window.joined.map(j => j.value)), ['123456', 'Player']);
  assert.equal(await tab.evaluate(() => window.joined.every(j => j.trusted)), true);
  let lastSnapshot, coordinator;
  bridge.on('event', ({ name, value }) => {
    if (name === 'snapshot') lastSnapshot = value;
    if (name === 'manual') coordinator?.manualAnswer();
  });
  for (const [kind, answer] of [
    ['single', { ids: ['B'] }], ['boolean', { ids: ['B'] }], ['multiple', { ids: ['A', 'C'] }],
    ['text', { text: 'Hà Nội' }], ['order', { ids: ['B', 'A', 'C'] }],
  ]) {
    lastSnapshot = null;
    const expected = (await tab.evaluate(() => window.results.length)) + 1;
    await tab.evaluate(kind => window.setQuestion(kind, 20), kind);
    await waitFor(() => lastSnapshot);
    const q = lastSnapshot;
    assert.equal(q.kind, kind);
    await bridge.request('submit', { sessionId: sid, questionId: q.questionId, transactionId: `tx-${kind}`, answer });
    await tab.waitForFunction(n => window.results.length === n, expected);
    const result = await tab.evaluate(() => window.results.at(-1));
    assert.equal(result.trusted, true);
    assert.deepEqual(result.ids, kind === 'text' ? ['Hà Nội'] : kind === 'order' ? ['Hà Nội', 'Huế', 'Đà Nẵng'] : answer.ids);
  }
  // Exercise actual Coordinator + bridge + Google background content script.
  lastSnapshot = null;
  await tab.evaluate(() => window.setQuestion('single', 20));
  await waitFor(() => lastSnapshot);
  const q = lastSnapshot;
  coordinator = new Coordinator({ providers: {
    api: () => new Promise(() => {}),
    google: (snapshot, { signal }) => bridge.request('search', snapshot, { signal }),
  }, submit: (command, { signal }) => bridge.request('submit', { ...command, transactionId: 'tx-google' }, { signal }) });
  const result = await coordinator.begin({ ...q, detectedAt: performance.now(), expiresAt: performance.now() + 20000 });
  assert.equal(result.status, 'submitted'); assert.equal(result.source, 'google');
  await waitFor(async () => (await browser.pages()).filter(p => p.url().startsWith('https://www.google.com')).length === 0);
  await bridge.request('stop');
  await assert.rejects(bridge.request('submit', { sessionId: sid, questionId: q.questionId, transactionId: 'after-stop', answer: { ids: ['B'] } }));
});

async function waitFor(fn) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) { if (await fn()) return; await new Promise(resolve => setTimeout(resolve, 30)); }
  throw new Error('Timed out waiting for extension event');
}
