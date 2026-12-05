const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('personalRadioDesktop', {
  openChatGPTAuthorization: url => ipcRenderer.invoke('radio:chatgpt-authorization', url),
  checkForUpdates: () => ipcRenderer.invoke('radio:check-for-updates'),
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
