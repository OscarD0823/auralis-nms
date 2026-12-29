const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('auralis', {
  call: (command, payload = {}) => ipcRenderer.invoke('auralis:call', command, payload),
  onRoute: (listener) => { ipcRenderer.on('auralis:route', (_event, route) => listener(route)); },
});
