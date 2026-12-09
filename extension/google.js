(async () => {
  const version = chrome.runtime.getManifest().version;
  if (globalThis.__kahootGoogleLoaded === version) return;
  globalThis.__kahootGoogleLoaded = version;
  const { readSearchPage } = await import(chrome.runtime.getURL('google-reader.mjs'));
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.tab || message.type !== 'read-search') return;
    if (location.hostname !== 'www.google.com' || location.pathname !== '/search') {
      respond({ blocked: true, blocks: [], readerVersion: version }); return;
    }
    respond({ ...readSearchPage(), readerVersion: version });
  });
})();
