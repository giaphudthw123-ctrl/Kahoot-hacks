(async () => {
  const version = chrome.runtime.getManifest().version;
  if (globalThis.__kahootAssistantLoaded === version) return;
  globalThis.__kahootAssistantLoaded = version;
  const { readPage, prepareAction, joinStep, selectJoinInput } = await import(chrome.runtime.getURL('adapter.mjs'));
  const { validateAnswer } = await import(chrome.runtime.getURL('shared/answers.mjs'));
  let sessionId = null, current = null, lastPhase = '', sequence = 0, executing = false, manual = false;
  let observerTimer, executingTransactionId = null;
  const send = (name, value) => chrome.runtime.sendMessage({ type: 'page-event', name, value }).catch(() => {});
  function scan() {
    if (!sessionId) return;
    const page = readPage();
    if (page.phase !== 'question') {
      // A render gap can temporarily remove the controls of the current question.
      // Keep the attempt alive until a known phase or a new question is visible.
      if (page.phase === 'unknown' && current) return;
      if (page.phase !== lastPhase) send('phase', { sessionId, phase: page.phase });
      lastPhase = page.phase;
      current = null;
      return;
    }
    lastPhase = 'question';
    if (current?.fingerprint === page.fingerprint && !current.retry) {
      if (Number.isFinite(page.remainingMs) && current.lastRemainingMs !== page.remainingMs) {
        current.lastRemainingMs = page.remainingMs;
        send('question-time', { sessionId, questionId: current.questionId, remainingMs: page.remainingMs, emittedWallMs: Date.now() });
      }
      return;
    }
    // Stable IDs survive a bridge/worker reconnect. A repeated old question must not be sent twice.
    if (current?.fingerprint !== page.fingerprint) {
      let hash = 14695981039346656037n;
      for (const char of page.fingerprint) hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0))) * 1099511628211n);
      current = { fingerprint: page.fingerprint, questionId: `question-${hash.toString(16)}`, detectedWallMs: Date.now(),
        submitted: false, claimed: null, kind: page.kind };
      manual = false;
    }
    current.retry = false; current.lastRemainingMs = page.remainingMs;
    send('snapshot', { sessionId, questionId: current.questionId, kind: page.kind, prompt: page.prompt,
      options: page.options, hasMedia: page.hasMedia, imageUrl: page.imageUrl, manualReason: page.manualReason, remainingMs: page.remainingMs, fingerprint: page.fingerprint,
      detectedWallMs: current.detectedWallMs, emittedWallMs: Date.now() });
  }
  function requireQuestion(params) {
    if (!sessionId || sessionId !== params.sessionId || !current || current.questionId !== params.questionId ||
        current.submitted || manual) throw new Error('stale-question');
    const page = readPage();
    if (page.phase !== 'question' || page.fingerprint !== current.fingerprint ||
        page.hasMedia || page.remainingMs === 0 || page.kind === 'survey') throw new Error('question-unavailable');
    if (!validateAnswer({ ...page, sessionId, questionId: current.questionId, detectedAt: 0 }, params.answer)) throw new Error('invalid-answer');
    return page;
  }
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, event => {
    if (!event.isTrusted || executing || !sessionId || !current) return;
    const node = event.target;
    const relevant = node instanceof Element && node.closest('[data-functional-selector^="answer-"], [data-functional-selector="text-answer-input"], [data-functional-selector^="draggable-jumble-card-"], [data-functional-selector$="submit-button"], [data-functional-selector="text-answer-submit"]');
    if (relevant || (type === 'keydown' && /^[1-6]$/.test(event.key))) {
      manual = true; send('manual', { sessionId, questionId: current.questionId });
    }
  }, true);
  let lastPointer = null;
  document.addEventListener('mousemove', event => {
    if (event.isTrusted) lastPointer = { x: event.clientX, y: event.clientY, time: Date.now() };
  }, true);
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.tab) return;
    try {
      if (message.type === 'activate') {
        sessionId = message.sessionId; current = null; lastPhase = ''; manual = false; sequence = 0; executing = false; executingTransactionId = null;
        respond({ ok: true }); scan(); return;
      }
      if (message.type === 'deactivate') { sessionId = null; current = null; executing = false; executingTransactionId = null; respond({ ok: true }); return; }
      if (message.type === 'join-step') { respond({ ok: true, value: joinStep(message.pin, message.nickname) }); return; }
      if (message.type === 'select-join-input') {
        if (message.sessionId !== sessionId || !sessionId) throw new Error('wrong-session');
        respond({ ok: true, value: selectJoinInput(message.field) }); return;
      }
      if (message.type === 'inspect') {
        const p = readPage();
        respond({ ok: true, value: { contentVersion: version, phase: p.phase, joinField: p.joinField, readable: Boolean(p.prompt), choices: p.options?.length ?? 0, kind: p.kind } }); return;
      }
      if (message.type === 'retry-inspector') {
        if (message.sessionId === sessionId && current?.fingerprint === message.fingerprint && !current.submitted && !current.claimed && !manual) current.retry = true;
        respond({ ok: true }); return;
      }
      if (message.type === 'claim') {
        requireQuestion(message);
        if (current.claimed) throw new Error('already-claimed');
        current.claimed = message.transactionId; executing = true; executingTransactionId = message.transactionId;
        respond({ ok: true }); return;
      }
      if (message.type === 'prepare') {
        const page = requireQuestion(message);
        if (!executing || current.claimed !== message.transactionId) throw new Error('not-claimed');
        respond({ ok: true, value: prepareAction(page, message.operation, message.part ?? message.answer) }); return;
      }
      if (message.type === 'mouse-position') {
        requireQuestion(message);
        if (!executing || current.claimed !== message.transactionId) throw new Error('not-claimed');
        if (!document.hasFocus() || document.visibilityState !== 'visible') throw new Error('mouse-focus-required');
        respond({ ok: true, value: {
          pointer: lastPointer, screenX, screenY, outerWidth, outerHeight, innerWidth, innerHeight,
        } }); return;
      }
      if (message.type === 'verify-text') {
        const p = requireQuestion(message);
        if (!executing || current.claimed !== message.transactionId) throw new Error('not-claimed');
        respond({ ok: true, value: p.input?.value === message.answer.text }); return;
      }
      if (message.type === 'verify-choice-point') {
        const page = requireQuestion(message);
        if (!executing || current.claimed !== message.transactionId) throw new Error('not-claimed');
        const entry = page.entries.find(e => e.id === message.id);
        const top = document.elementFromPoint(message.point?.x, message.point?.y);
        if (!entry || entry.text !== message.text || !top || !(entry.node === top || entry.node.contains(top))) throw new Error('choice-target-mismatch');
        respond({ ok: true }); return;
      }
      if (message.type === 'choice-ids' || message.type === 'verify-order') {
        const page = requireQuestion(message);
        if (!executing || current.claimed !== message.transactionId) throw new Error('not-claimed');
        respond({ ok: true, value: message.type === 'choice-ids' ? page.options.map(o => o.id) :
          page.entries.every((entry, i) => entry.id === message.answer.ids[i]) }); return;
      }
      if (message.type === 'release') {
        if (current && current.claimed === message.transactionId) current.submitted = true;
        if (executingTransactionId === message.transactionId) { executing = false; executingTransactionId = null; }
        respond({ ok: true }); return;
      }
      if (message.type === 'confirm') {
        if (message.sessionId !== sessionId || message.transactionId !== executingTransactionId) throw new Error('not-claimed');
        const p = readPage();
        respond({ ok: true, value: p.answerAcknowledged === true }); return;
      }
      respond({ ok: false });
    } catch (error) { respond({ ok: false, error: /^[a-z-]{1,60}$/.test(error.message) ? error.message : 'page-action-unavailable' }); }
  });
  new MutationObserver(() => {
    clearTimeout(observerTimer); observerTimer = setTimeout(scan, 40);
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled'] });
  setInterval(scan, 300);
})();
