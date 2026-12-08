(() => {
  const shown = node => {
    const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(node).visibility !== 'hidden';
  };
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.tab || message.type !== 'read-search') return;
    if (location.hostname !== 'www.google.com' || location.pathname !== '/search' ||
        document.querySelector('form[action*="sorry"], iframe[src*="recaptcha"], #captcha-form') ||
        document.querySelector('form[action*="consent"]')) {
      respond({ blocked: true, blocks: [] }); return;
    }
    const blocks = [];
    // Site selectors may change. A missing profile produces no evidence, not a guess.
    for (const node of document.querySelectorAll('.ILfuVd, .hgKElc, [data-attrid="wa:/description"]')) {
      if (shown(node) && !node.closest('form,header,nav')) blocks.push({ kind: 'direct', text: node.innerText.slice(0, 3000) });
    }
    for (const node of document.querySelectorAll('#rso .VwiC3b')) {
      if (shown(node) && !node.closest('form,header,nav')) blocks.push({ kind: 'snippet', text: node.innerText.slice(0, 3000) });
    }
    respond({ blocked: false, blocks: blocks.slice(0, 20) });
  });
})();
