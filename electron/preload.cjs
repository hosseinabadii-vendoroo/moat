// The only bridge between the window and the system. The page can call these
// functions and nothing else.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moat', {
  info: () => ipcRenderer.invoke('moat:info'),
  about: () => ipcRenderer.invoke('moat:about'),
  connect: () => ipcRenderer.invoke('moat:connect'),
  state: () => ipcRenderer.invoke('moat:state'),
  logs: () => ipcRenderer.invoke('moat:logs'),
  listening: () => ipcRenderer.invoke('moat:listening'),
  change: (change) => ipcRenderer.invoke('moat:change', change),
  history: () => ipcRenderer.invoke('moat:history'),
  restore: (id) => ipcRenderer.invoke('moat:restore', id),
  exportRules: () => ipcRenderer.invoke('moat:export'),
  importRules: () => ipcRenderer.invoke('moat:import')
});
