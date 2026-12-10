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
    if (tagged.origin !== 'https://www.google.com' || tagged.pathname !== '/search') throw new Error('wrong-search-url');
    tagged.searchParams.set('kahoot_assistant', crypto.randomUUID());
    url = tagged.href;
    const creating = this.chrome.tabs.create({ url, windowId: kahoot.windowId, openerTabId: this.kahootTabId, active: false });
    this.pending.add(creating);
    try {
      const tab = await creating;
      this.owned.add(tab.id); this.urls.set(tab.id,url);
      if (this.closed || signal?.aborted) { await this.release(tab.id); throw new Error('cancelled'); }
      return tab;
    } finally { this.pending.delete(creating); }
  }
  async release(id) {
    if (!this.owned.delete(id)) return;
    const initial = this.urls.get(id); this.urls.delete(id);
    const urls = new Set([initial]);
    try {
      const current = await this.chrome.tabs.get(id);
      const candidate = new URL(current.url);
      if (candidate.origin === 'https://www.google.com' && candidate.pathname === '/search' &&
          candidate.searchParams.get('kahoot_assistant') === new URL(initial).searchParams.get('kahoot_assistant')) urls.add(candidate.href);
    } catch { /* A user may already have closed the owned tab. */ }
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
