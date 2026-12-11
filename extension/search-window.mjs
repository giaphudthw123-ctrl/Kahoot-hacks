import { isGoogleSearchPage } from './image-search.mjs';

// Search tabs belong to the selected Kahoot window. No windows or blank anchors.
export class SearchTabs {
  constructor(chrome, kahootTabId, onHistoryError = () => {}) { this.chrome = chrome; this.onHistoryError = onHistoryError; this.urls = new Map(); this.kahootTabId = kahootTabId; this.owned = new Set(); this.pending = new Set(); this.closed = false; }
  async open(url, signal) {
    signal?.throwIfAborted();
    if (this.closed) throw new Error('cancelled');
    const kahoot = await this.chrome.tabs.get(this.kahootTabId);
    signal?.throwIfAborted();
    if (this.closed) throw new Error('cancelled');
    if (!Number.isInteger(kahoot.windowId) || !kahoot.url || new URL(kahoot.url).origin !== 'https://kahoot.it') throw new Error('wrong-tab');
    const tagged = new URL(url);
    if (!isGoogleSearchPage(tagged)) throw new Error('wrong-search-url');
    tagged.searchParams.set('kahoot_assistant', crypto.randomUUID());
    url = tagged.href;
    const creating = this.chrome.tabs.create({ url, windowId: kahoot.windowId, openerTabId: this.kahootTabId, active: false });
    this.pending.add(creating);
    try {
      const tab = await creating;
      this.owned.add(tab.id); this.urls.set(tab.id,new Set([url]));
      if (this.closed || signal?.aborted) { await this.release(tab.id); throw new Error('cancelled'); }
      return tab;
    } finally { this.pending.delete(creating); }
  }
  async track(id) {
    if (!this.owned.has(id)) return null;
    let current;
    try { current = await this.chrome.tabs.get(id); }
    catch (error) {
      // Only an explicit missing-tab error proves that the browser closed it.
      return /no tab with id|invalid tab id/i.test(error.message ?? '') ? null : undefined;
    }
    if (!this.owned.has(id)) return null;
    if (!current?.url) return current;
    try {
      const candidate = new URL(current.url);
      const urls = this.urls.get(id);
      const initial = new URL(urls.values().next().value);
      const lensContext = candidate.searchParams.get('vsrid');
      const previousContext = [...urls].map(url => new URL(url).searchParams.get('vsrid')).find(Boolean);
      const sameLens = initial.origin === 'https://lens.google.com' &&
        (candidate.origin === initial.origin || (lensContext && (!previousContext || lensContext === previousContext)));
      if (isGoogleSearchPage(candidate) && (sameLens ||
          initial.searchParams.get('kahoot_assistant') === candidate.searchParams.get('kahoot_assistant'))) urls.add(candidate.href);
    } catch { /* The URL can be temporarily unavailable while the tab loads. */ }
    return current;
  }
  async navigate(id, url, signal) {
    signal?.throwIfAborted();
    if (!this.owned.has(id) || !isGoogleSearchPage(new URL(url))) throw new Error('wrong-search-url');
    this.urls.get(id).add(url);
    return this.chrome.tabs.update(id, { url });
  }
  async release(id) {
    if (!this.owned.has(id)) return;
    await this.track(id);
    if (!this.owned.delete(id)) return;
    const urls = this.urls.get(id); this.urls.delete(id);
    try {
      if (!this.chrome.history?.deleteUrl) throw new Error('history-permission-unavailable');
      for (const url of urls) await this.chrome.history.deleteUrl({url});
    } catch { this.onHistoryError(); }
    await this.chrome.tabs.remove(id).catch(() => {});
  }
  async close() {
    this.closed = true;
    await Promise.allSettled([...this.pending]);
    await Promise.all([...this.owned].map(id => this.release(id)));
  }
}
