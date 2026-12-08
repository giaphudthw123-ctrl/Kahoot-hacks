// One ordinary window owned by this run. Never reuse or focus a user's window.
export class SearchWindow {
  constructor(chrome) { this.chrome = chrome; this.windowId = null; this.owned = new Set(); this.pending = null; this.closed = false; }
  async ensureWindow() {
    if (this.pending) return this.pending;
    this.pending = (async () => {
      if (this.closed) throw new Error('cancelled');
      if (this.windowId != null) {
        try { await this.chrome.windows.get(this.windowId); return this.windowId; }
        catch { this.windowId = null; }
      }
      const window = await this.chrome.windows.create({ url: 'about:blank', type: 'normal', incognito: false, focused: false, state: 'minimized' });
      this.windowId = window.id;
      const tabs = window.tabs ?? await this.chrome.tabs.query({ windowId: window.id });
      const anchor = tabs.find(tab => tab.index === 0) ?? tabs[0];
      if (Number.isInteger(anchor?.id)) this.owned.add(anchor.id);
      if (this.closed) {
        await this.removeOwned(); throw new Error('cancelled');
      }
      return window.id;
    })().finally(() => { this.pending = null; });
    return this.pending;
  }
  async open(url, signal) {
    signal?.throwIfAborted();
    const windowId = await this.ensureWindow();
    signal?.throwIfAborted();
    if (this.closed) throw new Error('cancelled');
    const tab = await this.chrome.tabs.create({ url, windowId, active: false });
    this.owned.add(tab.id);
    if (this.closed || signal?.aborted) {
      await this.release(tab.id); throw new Error('cancelled');
    }
    return tab;
  }
  async release(id) {
    if (!this.owned.delete(id)) return;
    await this.chrome.tabs.remove(id).catch(() => {});
  }
  async removeOwned() { await Promise.all([...this.owned].map(id => this.release(id))); }
  async close() {
    this.closed = true;
    await this.pending?.catch(() => {});
    await this.removeOwned(); this.windowId = null;
    // Removing our last tab lets Chrome close the window. Any user-added tabs survive.
  }
}
