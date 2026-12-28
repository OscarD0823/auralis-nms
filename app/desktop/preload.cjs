const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('auralis', {
  call: (command, payload = {}) => ipcRenderer.invoke('auralis:call', command, payload),
});
