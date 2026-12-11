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
      if (page.phase !== lastPhase) send('phase', { sessionId, phase: page.phase });
      lastPhase = page.phase;
      // Unknown may be a transient React render. Retain the old fingerprint until a known transition.
      if (page.phase !== 'unknown') current = null;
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
      options: page.options, hasMedia: page.hasMedia, manualReason: page.manualReason, remainingMs: page.remainingMs, fingerprint: page.fingerprint,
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
      if (message.type === 'perform-dom') {
        let page = requireQuestion(message);
        if (!executing || current.claimed !== message.transactionId) throw new Error('not-claimed');
        const targets=[];
        const choose=(id,selected)=>{
          page=requireQuestion(message);
          const action=prepareAction(page,'choice',{id,selected});
          if(!action.skip){const entry=page.entries.find(e=>e.id===id);entry.node.click();targets.push(action.target);}
        };
        if(page.kind==='text') {
          prepareAction(page,'text',message.answer);
          const input=page.input,value=message.answer.text;
          if(input.readOnly||input.disabled)throw new Error('text-input-unavailable');
          if(input.maxLength>0&&value.length>input.maxLength)throw new Error('text-too-long');
          const prototype=input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
          const setter=Object.getOwnPropertyDescriptor(prototype,'value')?.set;
          if(!setter)throw new Error('text-input-unavailable');
          input.focus();setter.call(input,value);
          input.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));
          input.dispatchEvent(new Event('change',{bubbles:true}));
          page=requireQuestion(message);if(page.input.value!==value)throw new Error('text-unconfirmed');
        } else if(page.kind==='multiple') {
          for(const id of page.options.map(o=>o.id)){
            const selected=message.answer.ids.includes(id);choose(id,selected);
            const fresh=requireQuestion(message),checkbox=fresh.entries.find(e=>e.id===id).node.querySelector('input[type="checkbox"]');
            if(!checkbox||checkbox.checked!==selected)throw new Error('selection-unconfirmed');
          }
        } else if(page.kind==='order') {
          for(let position=0;position<message.answer.ids.length;position++){
            const desired=message.answer.ids[position];page=requireQuestion(message);
            let index=page.entries.findIndex(e=>e.id===desired);
            if(index<position)throw new Error('order-mismatch');
            while(index>position){
              const node=page.entries[index].node;node.focus();
              if(document.activeElement!==node)throw new Error('order-not-focusable');
              node.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',code:'ArrowUp',bubbles:true,cancelable:true}));
              node.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowUp',code:'ArrowUp',bubbles:true,cancelable:true}));
              page=requireQuestion(message);
              const moved=page.entries.findIndex(e=>e.id===desired);if(moved!==index-1)throw new Error('order-unconfirmed');index=moved;
            }
          }
          page=requireQuestion(message);if(!page.entries.every((entry,i)=>entry.id===message.answer.ids[i]))throw new Error('order-unconfirmed');
        } else choose(message.answer.ids[0]);
        if(['text','multiple','order'].includes(page.kind)) {
          page=requireQuestion(message);prepareAction(page,'submit',message.answer);
          const name=page.kind==='text'?'text-answer-submit':page.kind==='multiple'?'multi-select-submit-button':'jumble-submit-button';
          document.querySelector(`[data-functional-selector="${name}"]`).click();
        }
        respond({ok:true,value:{targets}});return;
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
