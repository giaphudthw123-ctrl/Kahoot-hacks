import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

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
  assert.equal(await page.locator('#start').isDisabled(), true);
  const first = await page.locator('#pair-code').textContent();
  await page.locator('#refresh').click();
  await page.waitForFunction(first => document.querySelector('#pair-code').textContent !== first, first);
  const invalid = await page.evaluate(() => window.kahootApp.save({ endpoint: 'http://bad.test', model: 'x', apiKey: 'placeholder' }));
  assert.equal(invalid.ok, false);
  assert.equal(await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().length), 2);
  await fs.mkdir('release', { recursive: true });
  await page.screenshot({ path: 'release/app-preview.png', fullPage: true });
  await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).close());
  assert.equal(await application.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().endsWith('/index.html')).isVisible()), false);
  // Native tray creation is intentionally disabled in this headless check, not validated here.
});
