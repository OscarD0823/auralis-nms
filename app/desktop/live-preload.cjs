const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('auralisLive', {
  call: (command, payload = {}) => ipcRenderer.invoke('auralis:live-call', command, payload),
  onShow: (listener) => { ipcRenderer.on('auralis:live-refresh', () => listener()); },
});
