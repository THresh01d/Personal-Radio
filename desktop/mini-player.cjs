const { BrowserWindow, ipcMain, screen } = require('electron');
const { readFileSync, writeFileSync, renameSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { ICON_SIZE, PANEL_SIZES, fitToArea, menuBounds, placementFromBounds, isPlacement } =
  require('./mini-player-position.cjs');

const page = path.join(__dirname, 'mini-player.html');
const pageUrl = pathToFileURL(page).href;
const playbackActions = ['previous', 'toggle', 'next'];
const empty = {
  trackKey: '', title: '', artist: '', lyric: '', translation: '', playing: false,
  canToggle: false, canGoPrevious: false, canGoNext: false, coverUrl: '', elapsed: 0, duration: 0, volume: .8,
};

function loadPreference(filename) {
  try {
    return JSON.parse(readFileSync(filename, 'utf8'));
  } catch { return undefined; }
}

function savePreference(filename, value) {
  const pending = filename + '.tmp';
  writeFileSync(pending, JSON.stringify(value), 'utf8');
  renameSync(pending, filename);
}

function safeCover(value, origin) {
  if (typeof value !== 'string' || !value || value.length > 2000) return '';
  try {
    const url = new URL(value, origin);
    if (url.username || url.password) return '';
    if (url.origin === origin || url.protocol === 'https:') return url.href;
    // 部分旧封面元数据还使用 HTTP，优先请求同一图片的 HTTPS 地址。
    if (url.protocol === 'http:' && url.hostname.endsWith('.music.126.net')) {
      url.protocol = 'https:';
      return url.href;
    }
  } catch { /* 封面缺失或地址无效时显示本地软件图标。 */ }
  return '';
}

const isRatio = value => Number.isFinite(value) && value >= 0 && value <= 1;

function createMiniPlayer({ placementFile, themeFile, trustedDesktopFrame, sendAction }) {
  let mini;
  let expanded = false;
  let mode = 'compact';
  let theme = loadPreference(themeFile) === 'light' ? 'light' : 'dark';
  let expandedHeight = PANEL_SIZES[mode].height;
  let playback = empty;
  const savedPlacement = loadPreference(placementFile);
  let placement = isPlacement(savedPlacement) ? savedPlacement : undefined;
  let drag;

  function size() {
    return expanded ? { width: PANEL_SIZES[mode].width, height: expandedHeight } : { width: ICON_SIZE, height: ICON_SIZE };
  }

  function reposition() {
    if (!mini || drag) return;
    const display = placement && screen.getAllDisplays().find(item => item.id === placement.displayId);
    mini.setBounds(menuBounds(display || screen.getPrimaryDisplay(), placement, size()));
  }

  function moveDrag() {
    const cursor = screen.getCursorScreenPoint();
    const dx = cursor.x - drag.cursor.x;
    const dy = cursor.y - drag.cursor.y;
    if (!drag.display && Math.hypot(dx, dy) < 4) return;
    drag.display = screen.getDisplayNearestPoint(cursor);
    mini.setBounds(fitToArea({ ...drag.bounds, x: drag.bounds.x + dx, y: drag.bounds.y + dy }, drag.display.workArea));
  }

  function finishDrag() {
    if (!drag) return;
    if (drag.display) {
      placement = placementFromBounds(mini.getBounds(), drag.display);
      try {
        savePreference(placementFile, placement);
      } catch {
        console.warn('迷你播放器位置本次可用，暂时无法写入设置。');
      }
    }
    drag = undefined;
    reposition();
  }

  function trustedMiniFrame(event) {
    return mini && event.sender === mini.webContents && event.senderFrame === mini.webContents.mainFrame
      && event.senderFrame?.url === pageUrl;
  }

  function render() {
    const { height, maxHeight } = PANEL_SIZES[mode];
    mini?.webContents.send('radio:mini-render', { expanded, mode, theme, height, maxHeight, ...playback });
  }

  function destroy() {
    expanded = false;
    expandedHeight = PANEL_SIZES[mode].height;
    drag = undefined;
    const old = mini;
    mini = undefined;
    old?.destroy();
  }

  function reset() {
    playback = empty;
    destroy();
  }

  async function show() {
    if (mini) return;
    const created = new BrowserWindow({
      title: '私人电台迷你播放器',
      width: ICON_SIZE, height: ICON_SIZE, show: false, frame: false, transparent: true,
      skipTaskbar: true, resizable: false, movable: false,
      maximizable: false, minimizable: false, fullscreenable: false, closable: false,
      webPreferences: {
        preload: path.join(__dirname, 'mini-preload.cjs'),
        contextIsolation: true, nodeIntegration: false, sandbox: true,
      },
    });
    mini = created;
    created.on('closed', () => {
      if (mini === created) {
        mini = undefined;
        expanded = false;
        expandedHeight = PANEL_SIZES[mode].height;
        drag = undefined;
      }
    });
    created.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    created.webContents.on('will-navigate', event => event.preventDefault());
    created.webContents.on('will-redirect', event => event.preventDefault());
    try {
      await created.loadFile(page);
      if (mini === created) {
        reposition();
        render();
        created.showInactive();
        created.setAlwaysOnTop(true, 'pop-up-menu');
      }
    } catch (error) {
      if (mini === created) destroy();
      throw error;
    }
  }

  ipcMain.handle('radio:mini-enable', async (event, enabled) => {
    if (!trustedDesktopFrame(event) || typeof enabled !== 'boolean') {
      throw new Error('请在电台总设置中切换迷你播放器。');
    }
    if (!enabled) destroy();
    else await show();
  });
  ipcMain.handle('radio:mini-mode', (event, nextMode) => {
    if (!trustedDesktopFrame(event) || typeof nextMode !== 'string' || !Object.hasOwn(PANEL_SIZES, nextMode)) {
      throw new Error('请在电台总设置中选择迷你播放器样式。');
    }
    if (mode === nextMode) return;
    finishDrag();
    mode = nextMode;
    expandedHeight = PANEL_SIZES[mode].height;
    if (expanded) reposition();
    render();
  });
  ipcMain.on('radio:mini-publish', (event, state) => {
    if (!trustedDesktopFrame(event) || !state || typeof state !== 'object') return;
    const trackKey = typeof state.trackKey === 'string' ? state.trackKey.slice(0, 160) : '';
    if (trackKey !== playback.trackKey) expandedHeight = PANEL_SIZES[mode].height;
    const duration = Number.isFinite(state.duration) ? Math.max(0, state.duration) : 0;
    playback = {
      trackKey,
      title: typeof state.title === 'string' ? state.title.slice(0, 300) : '',
      artist: typeof state.artist === 'string' ? state.artist.slice(0, 300) : '',
      lyric: typeof state.lyric === 'string' ? state.lyric.slice(0, 500) : '',
      translation: typeof state.translation === 'string' ? state.translation.slice(0, 500) : '',
      coverUrl: safeCover(state.coverUrl, new URL(event.senderFrame.url).origin),
      duration,
      elapsed: Number.isFinite(state.elapsed) ? Math.max(0, Math.min(duration, state.elapsed)) : 0,
      volume: isRatio(state.volume) ? state.volume : playback.volume,
      playing: state.playing === true,
      canToggle: state.canToggle === true,
      canGoPrevious: state.canGoPrevious === true,
      canGoNext: state.canGoNext === true,
    };
    if (expanded) render();
  });
  ipcMain.on('radio:mini-resize', (event, height, trackKey, measuredMode) => {
    const { height: baseline, maxHeight } = PANEL_SIZES[mode];
    if (!trustedMiniFrame(event) || !expanded || trackKey !== playback.trackKey || measuredMode !== mode
        || !Number.isInteger(height) || height < baseline || height > maxHeight) return;
    expandedHeight = height;
    reposition();
  });
  ipcMain.on('radio:mini-drag', (event, phase) => {
    if (!trustedMiniFrame(event)) return;
    if (phase === 'press') {
      drag = { cursor: screen.getCursorScreenPoint(), bounds: mini.getBounds(), display: undefined };
    } else if (drag && phase === 'move') {
      moveDrag();
    } else if (phase === 'release' || phase === 'cancel') {
      finishDrag();
    }
  });
  ipcMain.on('radio:mini-action', (event, action, value, trackKey) => {
    // 小窗只允许本地页面发送固定命令。进度还必须属于当前播放的歌曲。
    if (!trustedMiniFrame(event)) return;
    if (action === 'expand' || action === 'collapse') {
      expanded = action === 'expand';
      reposition();
      render();
    } else if (expanded && playbackActions.includes(action)) {
      sendAction(action);
    } else if (expanded && mode === 'regular') {
      if (action === 'volume' && isRatio(value)) {
        sendAction(action, value);
      } else if (action === 'seek' && isRatio(value) && trackKey && trackKey === playback.trackKey && playback.duration > 0) {
        sendAction(action, value, trackKey);
      } else if (action === 'theme' && (value === 'light' || value === 'dark') && theme !== value) {
        theme = value;
        try { savePreference(themeFile, theme); }
        catch { console.warn('迷你播放器主题本次可用，暂时无法写入设置。'); }
        render();
      }
    }
  });
  for (const event of ['display-metrics-changed', 'display-added', 'display-removed']) {
    screen.on(event, reposition);
  }
  return { reset };
}

module.exports = { createMiniPlayer };
