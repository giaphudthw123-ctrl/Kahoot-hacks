const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kahootApp', {
  state: () => ipcRenderer.invoke('state'),
  save: data => ipcRenderer.invoke('save-config', data),
  start: data => ipcRenderer.invoke('start', data),
  stop: () => ipcRenderer.invoke('stop'),
  pairingCode: () => ipcRenderer.invoke('pairing-code'),
  testApi: () => ipcRenderer.invoke('test-api'),
  onState: fn => {
    const listener = (_event, state) => fn(state);
    ipcRenderer.on('state', listener);
    return () => ipcRenderer.removeListener('state', listener);
  },
});
