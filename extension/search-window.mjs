// Search tabs belong to the selected Kahoot window. No windows or blank anchors.
export class SearchTabs {
  constructor(chrome, kahootTabId) { this.chrome = chrome; this.kahootTabId = kahootTabId; this.owned = new Set(); this.pending = new Set(); this.closed = false; }
  async open(url, signal) {
    signal?.throwIfAborted();
    if (this.closed) throw new Error('cancelled');
    const kahoot = await this.chrome.tabs.get(this.kahootTabId);
    signal?.throwIfAborted();
    if (this.closed) throw new Error('cancelled');
    if (!Number.isInteger(kahoot.windowId) || !kahoot.url || new URL(kahoot.url).origin !== 'https://kahoot.it') throw new Error('wrong-tab');
    const creating = this.chrome.tabs.create({ url, windowId: kahoot.windowId, openerTabId: this.kahootTabId, active: false });
    this.pending.add(creating);
    try {
      const tab = await creating;
      this.owned.add(tab.id);
      if (this.closed || signal?.aborted) { await this.release(tab.id); throw new Error('cancelled'); }
      return tab;
    } finally { this.pending.delete(creating); }
  }
  async release(id) {
    if (!this.owned.delete(id)) return;
    await this.chrome.tabs.remove(id).catch(() => {});
  }
  async close() {
    this.closed = true;
    await Promise.allSettled([...this.pending]);
    await Promise.all([...this.owned].map(id => this.release(id)));
  }
}
