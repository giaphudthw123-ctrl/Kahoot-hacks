import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

test('DOM fixture: read five kinds, prepare coordinates and trusted keyboard/mouse input', { timeout: 30000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? (process.platform === 'win32' ? undefined : '/usr/bin/chromium'), headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(await fs.readFile('test-browser/fixture.html', 'utf8'));
  const source = await fs.readFile('extension/adapter.mjs', 'utf8');
  await page.evaluate(async source => { window.adapter = await import(`data:text/javascript;base64,${btoa(unescape(encodeURIComponent(source)))}`); }, source);
  const read = () => page.evaluate(() => {
    const p = window.adapter.readPage();
    return { kind: p.kind, phase: p.phase, prompt: p.prompt, options: p.options, hasMedia: p.hasMedia };
  });
  const prepare = (operation, answer) => page.evaluate(({ operation, answer }) =>
    window.adapter.prepareAction(window.adapter.readPage(), operation, answer), { operation, answer });
  // Reproduce disabled submit BEFORE typing, instead of using an always-enabled form.
  let join = await page.evaluate(() => window.adapter.joinStep('123456', 'Player'));
  assert.equal(join.field, 'pin'); assert.equal(join.submit, null);
  await page.mouse.click(join.point.x, join.point.y);
  await page.evaluate(() => window.adapter.selectJoinInput('pin'));
  await page.keyboard.insertText(join.value);
  join = await page.evaluate(() => window.adapter.joinStep('123456', 'Player'));
  assert.equal(join.currentValue, '123456'); assert.ok(join.submit);
  await page.mouse.click(join.submit.x, join.submit.y);
  join = await page.evaluate(() => window.adapter.joinStep('123456', 'Player'));
  assert.equal(join.field, 'nickname'); assert.equal(join.submit, null);
  // A full input blocks Ctrl+A. DOM selection must still allow replacement by trusted text input.
  await page.locator('[data-functional-selector="username-input"]').fill('123456789012345');
  await page.mouse.click(join.point.x, join.point.y);
  await page.evaluate(() => window.adapter.selectJoinInput('nickname'));
  await page.keyboard.insertText('Player');
  join = await page.evaluate(() => window.adapter.joinStep('123456', 'Player'));
  assert.equal(join.currentValue, 'Player'); assert.ok(join.submit);
  await page.mouse.click(join.submit.x, join.submit.y);
  assert.equal((await read()).phase, 'lobby');
  for (const kind of ['single', 'boolean', 'multiple', 'text', 'order']) {
    await page.evaluate(kind => window.setQuestion(kind), kind);
    assert.equal((await read()).kind, kind);
    assert.equal((await read()).prompt, 'Thủ đô Việt Nam là gì?');
    const before = await page.evaluate(() => window.results.length);
    if (kind === 'single' || kind === 'boolean') {
      await page.evaluate(() => document.querySelector('[data-functional-selector="answer-1"]').click());
      assert.equal(await page.evaluate(() => window.results.length), before, '.click() must be rejected by isTrusted fixture');
      await page.mouse.click(...Object.values((await prepare('choice', { id: 'B' })).point));
    } else if (kind === 'multiple') {
      for (const id of ['A', 'C']) {
        const action = await prepare('choice', { id, selected: true });
        await page.mouse.click(action.point.x, action.point.y);
      }
      const action = await prepare('submit'); await page.mouse.click(action.point.x, action.point.y);
    } else if (kind === 'text') {
      const action = await prepare('text', { text: 'Hà Nội' });
      await page.mouse.click(action.point.x, action.point.y); await page.keyboard.insertText(action.value);
      const submit = await prepare('submit'); await page.mouse.click(submit.point.x, submit.point.y);
    } else {
      const desired = ['B', 'A', 'C'];
      const initial = await page.evaluate(() => window.adapter.readPage().fingerprint);
      for (let position = 0; position < desired.length; position++) {
        const action = await prepare('order', { position, ids: desired });
        for (let n = 0; n < action.moves; n++) await page.keyboard.press('ArrowUp');
      }
      assert.equal(await page.evaluate(() => window.adapter.readPage().fingerprint), initial);
      const submit = await prepare('submit'); await page.mouse.click(submit.point.x, submit.point.y);
    }
    const result = await page.evaluate(() => window.results.at(-1));
    assert.equal(result.trusted, true);
    assert.deepEqual(result.ids, kind === 'order' ? ['Hà Nội', 'Huế', 'Đà Nẵng'] : kind === 'text' ? ['Hà Nội'] : kind === 'multiple' ? ['A', 'C'] : ['B']);
  }
  await page.evaluate(() => window.setQuestion('survey'));
  assert.equal((await read()).kind, 'survey');
  await page.evaluate(() => {
    window.setQuestion('single');
    document.querySelector('[data-functional-selector="block-title"]').append(document.createElement('img'));
  });
  assert.equal((await read()).hasMedia, true);
  await page.evaluate(() => { document.querySelectorAll('[data-functional-selector^="question-choice-text-"]').forEach(e => { e.textContent = ''; }); });
  assert.equal((await read()).kind, 'unsupported');
  await page.route('https://kahoot.it/instructions', route => route.fulfill({ body: '<!doctype html><html><body><h1>Đã vào! Bạn thấy tên mình trên màn hình chưa?</h1></body></html>', contentType: 'text/html' }));
  await page.goto('https://kahoot.it/instructions');
  await page.evaluate(async source => { window.adapter = await import(`data:text/javascript;base64,${btoa(unescape(encodeURIComponent(source)))}`); }, source);
  assert.equal((await read()).phase, 'lobby', 'the instructions route is an already joined lobby even without the old nickname selector');
});
