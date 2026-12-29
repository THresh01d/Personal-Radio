const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const { mkdirSync } = require('node:fs');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { startBackend } = require('./backend.cjs');
const { createUpdater } = require('./updates.cjs');
const target = require('./release-target.json');
const { prepareProfile } = require('./profile.cjs');
const { createMiniPlayer } = require('./mini-player.cjs');

let window;
let miniPlayer;
let backend;
let backendStarting;
let closing = false;
let canQuit = false;
let installing = false;
const savedProfile = app.commandLine.getSwitchValue('user-data-dir');
const legacyProfile = savedProfile && path.isAbsolute(savedProfile)
  ? savedProfile
  : path.join(app.getPath('appData'), 'PersonalRadio');
const location = legacyProfile + '-location';
mkdirSync(location, { recursive: true });
// 锁依附于固定位置，避免两个实例同时迁移或使用同一个曲库。
app.setPath('userData', location);
const runtime = app.isPackaged ? path.join(process.resourcesPath, 'radio-runtime')
  : path.resolve(__dirname, '.stage', 'radio-runtime');

function trustedWindowUrl(raw) {
  try {
    const address = new URL(raw);
    return address.origin === backend?.origin && !address.username && !address.password;
  } catch { return false; }
}

function openExternalPage(raw) {
  try {
    const address = new URL(raw);
    if (address.protocol === 'https:' && !address.username && !address.password) {
      return shell.openExternal(address.href);
    }
  } catch { /* 浏览器可跳转的地址只限明确的 HTTPS 页面。 */ }
  return Promise.resolve();
}

function showWindow() {
  window = new BrowserWindow({
    title: '私人电台',
    width: 1260, height: 820, minWidth: 360, minHeight: 500,
    backgroundColor: '#071221', show: false,
    accentColor: '#081520',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#c6d8e3', height: 46 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    void openExternalPage(url).catch(() => {});
    return { action: 'deny' };
  });
  const stayLocal = (event, url) => {
    if (!trustedWindowUrl(url)) event.preventDefault();
  };
  window.webContents.on('will-navigate', stayLocal);
  window.webContents.on('will-redirect', stayLocal);
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, allow) => allow(false));
  window.once('ready-to-show', () => window?.show());
  window.webContents.on('did-start-navigation', event => {
    if (event.isMainFrame && !event.isSameDocument) miniPlayer?.reset();
  });
  window.webContents.on('render-process-gone', () => miniPlayer?.reset());
  window.on('closed', () => {
    window = null;
    miniPlayer?.reset();
  });
  return window.loadURL(backend.origin);
}

function trustedDesktopFrame(event) {
  return window && event.sender === window.webContents
    && event.senderFrame === window.webContents.mainFrame
    && trustedWindowUrl(event.senderFrame?.url);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let data;
  let profileError;
  try {
    const profile = prepareProfile(legacyProfile, location, path.dirname(process.execPath));
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
    data = path.join(profile, 'radio-data');
  } catch (error) {
    profileError = error;
  }
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  ipcMain.handle('radio:chatgpt-authorization', async (event, raw) => {
    if (!trustedDesktopFrame(event) || typeof raw !== 'string') {
      throw new Error('请在电台设置页发起授权。');
    }
    const url = new URL(raw);
    if (url.origin !== 'https://auth.openai.com' || url.pathname !== '/api/accounts/authorize'
        || url.username || url.password) throw new Error('不是官方 ChatGPT 授权地址。');
    await openExternalPage(url.href);
  });
  const updater = createUpdater({
    target, version: app.getVersion(), directory: path.join(location, 'updates'),
    publish(state) {
      if (!closing && window && trustedWindowUrl(window.webContents.getURL())) {
        window.webContents.send('radio:update-state', state);
      }
    },
  });
  ipcMain.handle('radio:update', (event, action) => {
    if (closing || !trustedDesktopFrame(event)) throw new Error('请在电台窗口中更新。');
    switch (action) {
      case 'state': return updater.snapshot();
      case 'check': return updater.check();
      case 'download': return updater.download();
      case 'cancel': return updater.cancel();
      case 'install':
        if (updater.snapshot().status === 'ready' && app.isPackaged && process.platform === 'win32') {
          installing = true;
          app.quit();
        }
        return;
    }
    throw new Error('未知更新操作。');
  });
  ipcMain.handle('radio:desktop-version', event => {
    if (!trustedDesktopFrame(event)) throw new Error('请在电台窗口中查看版本。');
    return app.getVersion();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', event => {
    if (canQuit) return;
    event.preventDefault();
    if (closing) return;
    closing = true;
    // 关闭页面后再停后端，播放器的长连接能先完成断开。
    window?.destroy();
    void (async () => {
      try {
        const running = backend || await backendStarting;
        await running?.stop();
      } catch { /* 启动失败时没有可关闭的应用服务。 */ }
      try {
        // 在播放器和后端退出后复核本地文件，工作目录放在安装目录之外。
        if (installing) {
          const file = await updater.prepareInstall();
          if (!file) throw Error();
          await new Promise((resolve, reject) => {
            const child = spawn(file, ['--updated'], { cwd: path.dirname(file), detached: true, stdio: 'ignore' });
            child.once('error', reject);
            child.once('spawn', () => { child.unref(); resolve(); });
          });
        }
      } catch {
        dialog.showErrorBox('更新未安装', '安装包校验失败或无法启动。请重新打开电台检查更新。');
      } finally { updater.stop(); canQuit = true; app.quit(); }
    })();
  });
  app.whenReady().then(async () => {
    if (closing) return;
    if (profileError) throw profileError;
    Menu.setApplicationMenu(null);
    miniPlayer = createMiniPlayer({
      placementFile: path.join(app.getPath('userData'), 'desktop-mini-placement.json'),
      themeFile: path.join(app.getPath('userData'), 'desktop-mini-theme.json'),
      trustedDesktopFrame,
      sendAction: (action, value, trackKey) => window?.webContents.send('radio:mini-playback', action, value, trackKey),
    });
    backendStarting = startBackend(runtime, data, path.join(legacyProfile, 'radio-data'), () => {
      if (!closing && window) {
        dialog.showErrorBox('私人电台服务已停止', `请重新打开电台。运行日志位于：\n${path.join(data, 'runtime', 'radio.log')}`);
        app.quit();
      }
    });
    backend = await backendStarting;
    if (!closing) await showWindow();
    if (!closing && app.isPackaged) void updater.check(true);
  }).catch(error => {
    if (!closing) dialog.showErrorBox('私人电台无法启动', error.message);
    app.quit();
  });
}
