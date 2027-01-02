const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ruangKawanDesktop', {
  isDesktop: true,
  platform: process.platform,
  chooseFile: () => ipcRenderer.invoke('desktop:choose-file'),
  revealFile: (filePath) => ipcRenderer.invoke('desktop:reveal-file', filePath),
  openExternal: (url) => ipcRenderer.invoke('desktop:open-external', url),
  notify: (title, body, url) => ipcRenderer.invoke('desktop:notify', { title, body, url }),
  setBadge: (count) => ipcRenderer.invoke('desktop:badge', count),
  openInventory: (target) => ipcRenderer.invoke('desktop:open-inventory', target),
  openKawanAi: (key) => ipcRenderer.invoke('desktop:open-kawan-ai', key),
});
