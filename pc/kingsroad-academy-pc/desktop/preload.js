'use strict';
// The bridge the game page sees (www/art-pc.js and www/net.js use them when they're there):
//   window.kingsroadDesktop: window size, fullscreen, quit and Add to Steam
//   window.KingsroadLanDesktop: LAN play over the local network (desktop/lan.js, same shape as the phone plugin)
const { contextBridge, ipcRenderer } = require('electron');
const { makeLanPlugin } = require('./lan');

contextBridge.exposeInMainWorld('kingsroadDesktop', {
  isFullscreen: () => ipcRenderer.sendSync('kr:isFullscreen'),
  setFullscreen: on => ipcRenderer.send('kr:setFullscreen', !!on),
  setWindowSize: (w, h) => ipcRenderer.send('kr:setWindowSize', w, h),
  quit: () => ipcRenderer.send('kr:quit'),
  // art: { portrait, header, hero, logo, icon } as PNG data URLs, drawn by the game itself
  addToSteam: art => ipcRenderer.invoke('kr:addToSteam', art),
});

const lan = makeLanPlugin();
contextBridge.exposeInMainWorld('KingsroadLanDesktop', {
  start: o => lan.start(o), stop: () => lan.stop(), broadcast: o => lan.broadcast(o),
  listen: o => lan.listen(o), unlisten: () => lan.unlisten(), connect: o => lan.connect(o),
  send: o => lan.send(o), close: o => lan.close(o),
  addListener: (ev, fn) => { lan.addListener(ev, fn); return Promise.resolve(); },
});
