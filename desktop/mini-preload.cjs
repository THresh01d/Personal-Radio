const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('miniRadio', {
  onRender: callback => { ipcRenderer.on('radio:mini-render', (_event, state) => callback(state)); },
  act: (action, value, trackKey) => ipcRenderer.send('radio:mini-action', action, value, trackKey),
  drag: phase => ipcRenderer.send('radio:mini-drag', phase),
  resize: (height, trackKey, mode) => ipcRenderer.send('radio:mini-resize', height, trackKey, mode),
});
