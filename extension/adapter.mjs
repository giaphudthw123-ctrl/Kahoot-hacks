// Selectors observed in the public Kahoot controller asset on 2026-12-08.
// This is an experimental adapter, not a promise about live room compatibility.
const sel = name => `[data-functional-selector="${name}"]`;
export function visible(node) {
  if (!node) return false;
  const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
  return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
}
const text = node => (node?.innerText ?? node?.textContent ?? '').replace(/\s+/g, ' ').trim();
const shown = (doc, selector) => [...doc.querySelectorAll(selector)].filter(visible);
const first = (doc, selector) => shown(doc, selector)[0];
const letter = n => String.fromCharCode(65 + n);

export function readPage(doc = document) {
  if (first(doc, `${sel('game-pin-input')}, ${sel('username-input')}`)) return { phase: 'join' };
  if (first(doc, `${sel('wait-for-next-question-page')}, ${sel('answer-sent-feedback')}, ${sel('answer-result')}`)) return { phase: 'waiting' };
  if (first(doc, `${sel('question-intro')}`)) return { phase: 'intro' };
  if (first(doc, sel('nickname')) && !first(doc, sel('block-title'))) return { phase: 'lobby' };
  const title = first(doc, sel('block-title'));
  const buttons = shown(doc, '[data-functional-selector^="answer-"]').filter(node => /^answer-\d+$/.test(node.getAttribute('data-functional-selector')));
  const input = first(doc, sel('text-answer-input'));
  const cards = shown(doc, '[data-functional-selector^="draggable-jumble-card-"]');
  const badge = first(doc, '[data-functional-selector^="question-type-heading-"]');
  const badgeId = badge?.getAttribute('data-functional-selector') ?? '';
  const manualType = /survey|poll|wordCloud|feedback|brainstorm|slider|scale|dropPin|pinIt/i.test(badgeId) ||
    /^(Poll|Word cloud|Open-ended|Brainstorm|Slider|Scale)[,\s]/i.test(doc.title);
  if (!title && !buttons.length && !input && !cards.length && !manualType) {
    if (first(doc, '[data-functional-selector*="kicked"], [data-functional-selector*="removed"]')) return { phase: 'removed' };
    if (first(doc, '[data-functional-selector*="podium"], [data-functional-selector="game-over"]')) return { phase: 'ended' };
    if (/^https:\/\/kahoot\.it\/instructions(?:[/?#]|$)/.test(doc.URL)) return { phase: 'lobby' };
    return { phase: 'unknown' };
  }
  const multi = Boolean(first(doc, sel('multi-select-submit-button')) || doc.querySelector('input[name="multi-select-choice"]'));
  let kind = manualType ? 'survey' : cards.length ? 'order' : input ? 'text' : multi ? 'multiple' : /trueOrFalse/i.test(badgeId) ? 'boolean' : 'single';
  const titleText = text(title);
  // Images in choice text or question content require the user. Decorative theme images do not.
  const hasMedia = shown(doc, `video,audio,${sel('image-answer')},${sel('question-image-with-effect')},[class*="media-holder"],[class*="media__"]`).length > 0 ||
    Boolean(title?.querySelector('img,video,audio,canvas')) || buttons.some(b => b.querySelector('img'));
  let entries;
  if (cards.length) {
    const texts = cards.map(text), sorted = [...texts].sort();
    if (texts.some(t => !t) || new Set(texts).size !== texts.length) kind = 'unsupported';
    entries = cards.map((node, index) => ({ id: letter(sorted.indexOf(texts[index])), text: texts[index], node }));
  } else {
    entries = buttons.map(node => {
      const index = Number(node.getAttribute('data-functional-selector').slice(7));
      const choice = node.querySelector('[data-functional-selector^="question-choice-text-"]');
      // Never infer semantic answers from a shape-only aria-label.
      return { id: letter(index), text: text(choice), node };
    });
  }
  if (entries.some(e => !e.text) || entries.length > 20) kind = 'unsupported';
  const timerText = text(first(doc, sel('question-countdown')));
  const timer = /^\d+(?:[.,]\d+)?$/.test(timerText) ? Number(timerText.replace(',', '.')) * 1000 : null;
  const count = text(first(doc, sel('question-index-counter')));
  const fingerprint = JSON.stringify([count, kind, titleText, entries.map(({ id, text }) => [id, text]).sort()]);
  return { phase: 'question', kind, prompt: titleText, options: entries.map(({ id, text }) => ({ id, text })),
    remainingMs: timer, hasMedia, fingerprint, entries, input,
  };
}

export function pointFor(node) {
  if (!visible(node) || node.disabled || node.querySelector('input:disabled') || node.getAttribute('aria-disabled') === 'true') throw new Error('not-interactable');
  node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  const r = node.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const top = document.elementFromPoint(x, y);
  if (!top || !(node === top || node.contains(top))) throw new Error('obscured');
  return { x, y };
}

export function joinStep(pin, nickname, doc = document) {
  const pinInput = first(doc, sel('game-pin-input'));
  const nameInput = first(doc, sel('username-input'));
  if (pinInput) return { field: 'pin', point: pointFor(pinInput), value: pin,
    submit: pointFor(first(doc, `${sel('join-game-pin')},${sel('join-button-game-pin')}`)) };
  if (nameInput) {
    if (nameInput.maxLength > 0 && nickname.length > nameInput.maxLength) throw new Error('nickname-too-long');
    return { field: 'nickname', point: pointFor(nameInput), value: nickname,
      submit: pointFor(first(doc, sel('join-button-username'))) };
  }
  return null;
}

export function prepareAction(page, operation, answer) {
  if (operation === 'text') return { point: pointFor(page.input), value: answer.text };
  if (operation === 'submit') {
    const name = page.kind === 'multiple' ? 'multi-select-submit-button' : page.kind === 'order' ? 'jumble-submit-button' : 'text-answer-submit';
    return { point: pointFor(document.querySelector(sel(name))) };
  }
  if (operation === 'order') {
    const position = answer.position, desired = answer.ids[position];
    const current = page.entries.findIndex(e => e.id === desired);
    if (current < position) throw new Error('order-mismatch');
    const node = page.entries[current].node;
    // Public controller handles ArrowUp/ArrowDown on a focusable card.
    node.focus();
    if (document.activeElement !== node) throw new Error('order-not-focusable');
    return { moves: current - position };
  }
  const entry = page.entries.find(e => e.id === answer.id);
  if (!entry) throw new Error('missing-choice');
  const checkbox = entry.node.querySelector('input[type="checkbox"]');
  if (page.kind === 'multiple') {
    if (!checkbox) throw new Error('unknown-selection-state');
    if (checkbox.checked === answer.selected) return { skip: true };
  }
  return { point: pointFor(entry.node) };
}
