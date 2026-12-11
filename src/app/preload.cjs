const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kahootApp', {
  browserMode: mode => ipcRenderer.invoke('browser-mode', mode),
  useDom: () => ipcRenderer.invoke('use-dom'),
  openPlaywright: () => ipcRenderer.invoke('playwright-open'),
  closePlaywright: () => ipcRenderer.invoke('playwright-close'),
  state: () => ipcRenderer.invoke('state'),
  saveHotkey: data => ipcRenderer.invoke('save-hotkey', data),
  save: data => ipcRenderer.invoke('save-config', data),
  start: data => ipcRenderer.invoke('start', data),
  stop: () => ipcRenderer.invoke('stop'),
  pairingCode: () => ipcRenderer.invoke('pairing-code'),
  copyPairingCode: () => ipcRenderer.invoke('copy-pairing-code'),
  testApi: data => ipcRenderer.invoke('test-api', data),
  onState: fn => {
    const listener = (_event, state) => fn(state);
    ipcRenderer.on('state', listener);
    return () => ipcRenderer.removeListener('state', listener);
  },
});
