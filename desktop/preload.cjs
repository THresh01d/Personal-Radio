const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('personalRadioDesktop', {
  openChatGPTAuthorization: url => ipcRenderer.invoke('radio:chatgpt-authorization', url),
  checkForUpdates: () => ipcRenderer.invoke('radio:update', 'check'),
  updates: {
    download: () => ipcRenderer.invoke('radio:update', 'download'),
    cancel: () => ipcRenderer.invoke('radio:update', 'cancel'),
    install: () => ipcRenderer.invoke('radio:update', 'install'),
    subscribe(callback) {
      let active = true;
      let changed = false;
      const listener = (_event, state) => { changed = true; callback(state); };
      ipcRenderer.on('radio:update-state', listener);
      ipcRenderer.invoke('radio:update', 'state').then(state => {
        if (active && !changed) callback(state);
      }).catch(() => {});
      return () => { active = false; ipcRenderer.removeListener('radio:update-state', listener); };
    },
  },
  getDesktopVersion: () => ipcRenderer.invoke('radio:desktop-version'),
  miniPlayer: {
    setEnabled: enabled => ipcRenderer.invoke('radio:mini-enable', enabled),
    setMode: mode => ipcRenderer.invoke('radio:mini-mode', mode),
    publish: state => ipcRenderer.send('radio:mini-publish', state),
    onAction: callback => {
      const listener = (_event, action, value, trackKey) => callback(action, value, trackKey);
      ipcRenderer.on('radio:mini-playback', listener);
      return () => ipcRenderer.removeListener('radio:mini-playback', listener);
    },
  },
});
