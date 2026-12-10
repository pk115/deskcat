const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('catHome', {
  read: () => ipcRenderer.invoke('home:read'),
  action: (action, value) => ipcRenderer.invoke('home:action', action, value),
  chat: (model, text, history, provider, key, mode) => ipcRenderer.invoke('home:chat', model, text, history, provider, key, mode),
});


