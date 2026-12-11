(async () => {
  const version = chrome.runtime.getManifest().version;
  if (globalThis.__kahootGoogleLoaded === version) return;
  globalThis.__kahootGoogleLoaded = version;
  const { readSearchPage } = await import(chrome.runtime.getURL('google-reader.mjs'));
  const { isGoogleSearchPage } = await import(chrome.runtime.getURL('image-search.mjs'));
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.tab || message.type !== 'read-search') return;
    if (!isGoogleSearchPage(new URL(location.href))) {
      respond({ blocked: true, blocks: [], readerVersion: version }); return;
    }
    respond({ ...readSearchPage(document, message.lens === true), readerVersion: version, currentUrl: location.href });
  });
})();
