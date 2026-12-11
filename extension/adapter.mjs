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
  if (first(doc, `${sel('game-pin-input')}, ${sel('username-input')}`)) return { phase: 'join', joinField: first(doc, sel('game-pin-input')) ? 'pin' : 'nickname' };
  // Results and waiting screens can also appear after a timeout. Only the
  // visible answer-sent feedback acknowledges a submission.
  if (first(doc, sel('answer-sent-feedback'))) return { phase: 'waiting', answerAcknowledged: true };
  if (first(doc, `${sel('wait-for-next-question-page')}, ${sel('answer-result')}`)) return { phase: 'waiting' };
  if (first(doc, `${sel('question-intro')}`)) return { phase: 'intro' };
  // Only explicit question containers are fallback candidates; never guess from arbitrary page text.
  const title = first(doc, `${sel('block-title')},${sel('question-title')},[data-testid="question-title"],[data-testid="question-text"],[role="heading"][aria-label="Question"]`);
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
    if (first(doc, sel('nickname')) || /^https:\/\/kahoot\.it\/instructions(?:[/?#]|$)/.test(doc.URL)) return { phase: 'lobby' };
    return { phase: 'unknown' };
  }
  const multi = Boolean(first(doc, sel('multi-select-submit-button')) || doc.querySelector('input[name="multi-select-choice"]'));
  let kind = manualType ? 'survey' : cards.length ? 'order' : input ? 'text' : multi ? 'multiple' : /trueOrFalse/i.test(badgeId) ? 'boolean' : 'single';
  const titleText = text(title);
  const mediaPresent = shown(doc, 'video,audio,img,canvas').length > 0;
  const imageReference = /(?:trong|theo|nhìn|dựa vào|quan sát)\s+(?:bức\s+)?(?:hình|ảnh)|(?:bức (?:ảnh|họa|tranh)|hình ảnh|hình vẽ)[^.!?]{0,40}\s+này|(?:in|from|shown in|look at|according to)\s+(?:the\s+)?(?:image|picture|photo|diagram)|\b(?:this|the following) (?:image|painting|picture|photo|diagram)\b/iu.test(titleText);
  const otherMedia = /(?:nghe (?:đoạn|âm thanh|bài)|đoạn âm thanh|đoạn (?:video|phim)|xem video)|\b(?:listen to (?:the|this)|audio clip|watch (?:the|this) video|(?:this|the) video)\b/iu.test(titleText) ||
    Boolean(title?.querySelector('video,audio,canvas'));
  const questionMedia = first(doc, sel('media-container'));
  const questionImages = shown(doc, [
    'img[data-functional-selector="media-container__media-image"]',
    '[data-functional-selector="question-image-with-effect"]',
    'img[data-functional-selector*="question-image"]',
    '[data-functional-selector*="question-image"] img',
    '[data-functional-selector*="question-media"] img',
    '[data-functional-selector*="media-image"] img',
    '[data-testid="question-image"] img',
    'img[data-testid="question-image"]',
    'button[aria-label^="Phóng to ảnh" i] img',
    'button[aria-label^="Zoom image" i] img',
  ].join(','));
  for (const inlineImage of title?.querySelectorAll('img') ?? []) {
    if (visible(inlineImage) && !questionImages.includes(inlineImage)) questionImages.push(inlineImage);
  }
  const imageRequired = imageReference || Boolean(title?.querySelector('img')) ||
    (!titleText && questionImages.length > 0) ||
    (questionImages.length > 0 && /(?:này là gì|này tên gì|đây là gì|đây là ai|\bwhat is this|\bwho is this)/iu.test(titleText));
  const imageSources = imageRequired && !otherMedia ? new Set(questionImages.map(node => {
    if (node.tagName === 'IMG') {
      return node.complete && node.naturalWidth > 0 ? node.currentSrc || node.src : null;
    }
    // The live controller can render the picture as CSS rather than an img.
    const background = getComputedStyle(node).backgroundImage;
    const renderedUrl = /^url\(["']?([^"']+?)["']?\)$/u.exec(background)?.[1];
    return renderedUrl ? node.getAttribute('data-media-src') || renderedUrl : null;
  }).filter(Boolean)) : new Set();
  const imageUrl = imageSources.size === 1 ? imageSources.values().next().value : null;
  const hasMedia = otherMedia || (imageRequired && !imageUrl);
  const imageLoading = imageRequired && !otherMedia && imageSources.size === 0 && Boolean(questionMedia || questionImages.length);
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
      const choiceText = text(choice) || text(node);
      return { id: letter(index), text: choiceText, node };
    });
  }
  if (entries.some(e => !e.text) || entries.length > 20) kind = 'unsupported';
  // The wrapper includes an accessibility announcement/footer as well as digits.
  const timerText = text(first(doc, sel('question-countdown__count')) ?? first(doc, sel('question-countdown')));
  const timer = /^\d+(?:[.,]\d+)?$/.test(timerText) ? Number(timerText.replace(',', '.')) * 1000 : null;
  const count = text(first(doc, sel('question-index-counter')));
  const fingerprint = JSON.stringify([count, kind, titleText, imageUrl, imageLoading, entries.map(({ id, text }) => [id, text]).sort()]);
  const manualReason = kind === 'survey' ? 'opinion-question' : imageLoading ? 'image-loading' : hasMedia ? 'media-required' : !titleText && !imageUrl ? 'missing-question-text' : (kind === 'unsupported' || (kind !== 'text' && !entries.length)) ? 'missing-answer-text' : null;
  return { phase: 'question', kind, prompt: titleText, options: entries.map(({ id, text }) => ({ id, text })),
    remainingMs: timer, hasMedia, mediaPresent, imageUrl, manualReason, fingerprint, entries, input,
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
  // Disabled submit is normal before typing. Never require its click point to read/fill an input.
  const submitPoint = node => node && !node.disabled && node.getAttribute('aria-disabled') !== 'true' ? pointFor(node) : null;
  if (pinInput) return { field: 'pin', point: pointFor(pinInput), value: pin, currentValue: pinInput.value,
    submit: submitPoint(first(doc, `${sel('join-game-pin')},${sel('join-button-game-pin')}`)) };
  if (nameInput) {
    if (nameInput.maxLength > 0 && nickname.length > nameInput.maxLength) return { error: 'nickname-too-long', maxLength: nameInput.maxLength };
    return { field: 'nickname', point: pointFor(nameInput), value: nickname, currentValue: nameInput.value,
      submit: submitPoint(first(doc, sel('join-button-username'))) };
  }
  return null;
}

// Fixed read-only expression executed by CDP in the selected tab. It reads the same
// visible DOM as the isolated content script, so its fingerprint can be verified
// against the control mapping immediately before a trusted Input command.
export function inspectorExpression() {
  return `(() => {
    const sel = ${sel.toString()}, text = ${text.toString()}, shown = ${shown.toString()}, first = ${first.toString()}, letter = ${letter.toString()};
    const visible = ${visible.toString()};
    const readPage = ${readPage.toString()};
    const p = readPage();
    return {phase:p.phase, answerAcknowledged:p.answerAcknowledged, kind:p.kind, prompt:p.prompt, options:p.options,
      remainingMs:p.remainingMs, hasMedia:p.hasMedia, imageUrl:p.imageUrl, manualReason:p.manualReason,
      fingerprint:p.fingerprint};
  })()`;
}

export function selectJoinInput(field, doc = document) {
  const node = first(doc, sel(field === 'pin' ? 'game-pin-input' : 'username-input'));
  if (!node || !['pin', 'nickname'].includes(field) || node.disabled || node.readOnly) throw new Error('join-input-unavailable');
  node.focus();
  node.select(); // A full maxlength input can prevent Ctrl+A in Kahoot's keydown handler.
  if (node.selectionStart !== 0 || node.selectionEnd !== node.value.length) throw new Error('join-input-unavailable');
  return true;
}

export function prepareAction(page, operation, answer) {
  if (operation === 'text') {
    if (page.input.readOnly || page.input.disabled) throw new Error('text-input-unavailable');
    if (page.input.maxLength > 0 && answer.text.length > page.input.maxLength) throw new Error('text-too-long');
    return { point: pointFor(page.input), value: answer.text };
  }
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
    return { moves: current - position, ...(answer.mouse ? { point: pointFor(node) } : {}) };
  }
  const entry = page.entries.find(e => e.id === answer.id);
  if (!entry) throw new Error('missing-choice');
  const checkbox = entry.node.querySelector('input[type="checkbox"]');
  if (page.kind === 'multiple') {
    if (!checkbox) throw new Error('unknown-selection-state');
    if (checkbox.checked === answer.selected) return { skip: true };
  }
  return { point: pointFor(entry.node), target: { id: entry.id, text: entry.text } };
}
