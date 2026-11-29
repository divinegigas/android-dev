'use strict';
// The bridge the game page sees as window.hellfireDesktop (art.js uses it when it's there).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hellfireDesktop', {
  isFullscreen: () => ipcRenderer.sendSync('hf:isFullscreen'),
  setFullscreen: on => ipcRenderer.send('hf:setFullscreen', !!on),
  setWindowSize: (w, h) => ipcRenderer.send('hf:setWindowSize', w, h),
  quit: () => ipcRenderer.send('hf:quit'),
  // art: { portrait, header, hero, logo, icon } as PNG data URLs, drawn by the game itself
  addToSteam: art => ipcRenderer.invoke('hf:addToSteam', art),
});
