const player = document.querySelector('#player');
const stack = document.querySelector('#stack');
const track = document.querySelector('#track');
const heading = document.querySelector('#heading');
const title = document.querySelector('#title');
const artist = document.querySelector('#artist');
const preview = document.querySelector('#lyrics-preview');
const lyric = document.querySelector('#lyric');
const translation = document.querySelector('#translation');
const full = document.querySelector('#full-lyrics');
const fullText = document.querySelector('#full-lyrics-text');
const fullOriginal = document.querySelector('#full-original');
const fullTranslation = document.querySelector('#full-translation');
const closeLyrics = document.querySelector('#close-lyrics');
const transport = document.querySelector('#transport');
const previous = document.querySelector('#previous');
const toggle = document.querySelector('#toggle');
const next = document.querySelector('#next');
const expander = document.querySelector('#expander');
const coverFrame = document.querySelector('#cover-frame');
const cover = document.querySelector('#cover');
const regularArtist = document.querySelector('#regular-artist');
const regularProgress = document.querySelector('#regular-progress');
const regularVolume = document.querySelector('#regular-volume');
const elapsedLabel = document.querySelector('#elapsed');
const remainingLabel = document.querySelector('#remaining');
const seekInput = document.querySelector('#seek');
const volumeInput = document.querySelector('#volume');
const themeButton = document.querySelector('#theme');
const sun = document.querySelector('#sun');
const moon = document.querySelector('#moon');

let mode = '';
let maxHeight;
let expanded = false;
let trackKey = '';
let maxTrackHeight;
let reportedHeight;
let pointer;
let suppressPointerClick = false;
let coverUrl = '';
let media = { elapsed: 0, duration: 0, playing: false, received: 0 };
let progressFrame;

const seekSlider = createElasticSlider(seekInput, {
  stretch: 17,
  preview: ratio => updateTimes(ratio * media.duration),
  commit: ratio => {
    media = { ...media, elapsed: ratio * media.duration, received: performance.now() };
    window.miniRadio.act('seek', ratio, trackKey);
  },
});

const volumeSlider = createElasticSlider(volumeInput, {
  stretch: 13,
  preview: value => {
    updateVolumeLabel(value);
    if (volumeSlider.dragging) window.miniRadio.act('volume', value);
  },
  commit: value => window.miniRadio.act('volume', value),
});

function changeLabel(button, label) {
  button.setAttribute('aria-label', label);
  button.title = label;
}

function setMetadata(element, value) {
  setText(element, value);
  element.title = value;
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function formatTime(position) {
  const seconds = Math.max(0, Math.floor(position));
  const minutes = Math.floor(seconds / 60);
  return minutes + ':' + String(seconds % 60).padStart(2, '0');
}

function updateTimes(position) {
  const elapsed = formatTime(position);
  setText(elapsedLabel, elapsed);
  setText(remainingLabel, '−' + formatTime(media.duration - position));
  seekInput.setAttribute('aria-valuetext', elapsed);
}

function updateVolumeLabel(value) {
  volumeInput.setAttribute('aria-valuetext', Math.round(value * 100) + '%');
}

function drawProgress(now) {
  progressFrame = undefined;
  if (!expanded || mode !== 'regular') return;
  if (!seekSlider.dragging) {
    // IPC 以音频主时钟为准，两个采样之间只插值显示。
    const position = Math.min(media.duration, media.elapsed + (media.playing ? (now - media.received) / 1000 : 0));
    seekSlider.sync(media.duration ? position / media.duration : 0);
    updateTimes(position);
  }
  if (media.playing && media.duration > 0) progressFrame = requestAnimationFrame(drawProgress);
}

function applyRegular(state, songChanged) {
  if (songChanged) seekSlider.cancel();
  if (state.coverUrl !== coverUrl) {
    coverUrl = state.coverUrl;
    cover.hidden = true;
    if (coverUrl) cover.src = coverUrl;
    else cover.removeAttribute('src');
  }
  player.dataset.theme = state.theme;
  const dark = state.theme === 'dark';
  sun.toggleAttribute('hidden', !dark);
  moon.toggleAttribute('hidden', dark);
  changeLabel(themeButton, dark ? '切换为白色' : '切换为黑色');
  if (songChanged || state.elapsed !== media.lastSample || state.duration !== media.duration || state.playing !== media.playing) {
    media = { elapsed: state.elapsed, lastSample: state.elapsed, duration: state.duration, playing: state.playing, received: performance.now() };
  }
  seekInput.disabled = !state.duration;
  volumeSlider.sync(state.volume);
  updateVolumeLabel(Number(volumeInput.value) / 100);
  if (progressFrame === undefined) drawProgress(performance.now());
}

cover.addEventListener('load', () => {
  cover.hidden = !cover.complete || !cover.naturalWidth || cover.currentSrc !== coverUrl;
});
cover.addEventListener('error', () => { cover.hidden = true; });
themeButton.addEventListener('click', () => window.miniRadio.act('theme', player.dataset.theme === 'dark' ? 'light' : 'dark'));

function updateLayout() {
  if (!expanded || !full.hidden) return;
  const clipped = !preview.hidden && [lyric, translation].some(line => line.scrollHeight > line.clientHeight + 1);
  preview.disabled = !clipped;
  preview.title = clipped ? '查看歌词全文' : '';
  // 同一首歌只允许上调高度，随下一首歌恢复，避免每次换词都跳动。
  maxTrackHeight = Math.min(maxHeight, Math.max(maxTrackHeight, stack.offsetHeight));
  if (reportedHeight !== maxTrackHeight) {
    reportedHeight = maxTrackHeight;
    window.miniRadio.resize(maxTrackHeight, trackKey, mode);
  }
}

function hideFullLyrics(focusBack) {
  full.hidden = true;
  preview.hidden = !lyric.textContent;
  preview.setAttribute('aria-expanded', 'false');
  updateLayout();
  if (focusBack) (preview.disabled ? expander : preview).focus();
}

preview.addEventListener('click', () => {
  fullOriginal.textContent = lyric.textContent;
  fullTranslation.textContent = translation.textContent;
  fullTranslation.hidden = !fullTranslation.textContent;
  preview.hidden = true;
  preview.setAttribute('aria-expanded', 'true');
  full.hidden = false;
  fullText.scrollTop = 0;
  fullText.focus();
});
closeLyrics.addEventListener('click', () => hideFullLyrics(true));

window.miniRadio.onRender(state => {
  const songChanged = trackKey !== state.trackKey;
  const modeChanged = mode !== state.mode;
  trackKey = state.trackKey;
  mode = state.mode;
  maxHeight = state.maxHeight;
  if (songChanged || modeChanged) maxTrackHeight = state.height;
  if (songChanged || modeChanged || expanded !== state.expanded) reportedHeight = undefined;
  expanded = state.expanded;
  const regular = expanded && mode === 'regular';
  if (!regular) {
    cancelAnimationFrame(progressFrame);
    progressFrame = undefined;
    seekSlider.cancel();
    volumeSlider.cancel();
  }
  player.classList.toggle('expanded', expanded);
  player.classList.toggle('regular', regular);
  coverFrame.hidden = regularProgress.hidden = regularVolume.hidden = themeButton.hidden = !regular;
  heading.hidden = !expanded;
  track.hidden = !expanded || (!regular && !(state.lyric || state.artist));
  transport.hidden = !expanded;
  expander.setAttribute('aria-expanded', String(expanded));
  changeLabel(expander, expanded ? '收起迷你播放器' : '展开迷你播放器');

  player.classList.toggle('metadata-only', !state.lyric);
  setMetadata(title, state.title || '私人电台');
  setMetadata(artist, state.artist);
  setMetadata(regularArtist, state.artist);
  artist.hidden = regular || Boolean(state.lyric) || !state.artist;
  regularArtist.hidden = !regular || !state.artist;
  setText(lyric, state.lyric);
  setText(translation, state.translation);
  translation.hidden = !state.translation;
  if (songChanged || modeChanged || !expanded) {
    const readingFullSong = expanded && !full.hidden && !modeChanged;
    hideFullLyrics(readingFullSong);
  }
  preview.hidden = !state.lyric || !full.hidden;
  previous.disabled = !state.canGoPrevious;
  toggle.disabled = !state.canToggle;
  next.disabled = !state.canGoNext;
  toggle.classList.toggle('playing', state.playing);
  changeLabel(toggle, state.playing ? '暂停' : '播放');
  if (regular) applyRegular(state, songChanged || modeChanged);
  updateLayout();
});

// 按住按钮可拖动收起入口，轻点与键盘触发仍照常展开。
player.addEventListener('pointerdown', event => {
  if (pointer || event.button !== 0 || !event.isPrimary) return;
  const interactive = event.target.closest('button, input, #full-lyrics-text');
  if (expanded ? interactive : interactive !== expander) return;
  suppressPointerClick = false;
  pointer = { id: event.pointerId, x: event.screenX, y: event.screenY, moving: false };
  (expanded ? player : expander).setPointerCapture(event.pointerId);
  window.miniRadio.drag('press');
});
player.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
  if (!pointer.moving && Math.hypot(event.screenX - pointer.x, event.screenY - pointer.y) < 4) return;
  pointer.moving = true;
  suppressPointerClick = true;
  player.classList.add('dragging');
  window.miniRadio.drag('move');
});
function finishPointer(event) {
  if (pointer?.id !== event.pointerId) return;
  pointer = undefined;
  player.classList.remove('dragging');
  window.miniRadio.drag(event.type === 'pointerup' ? 'release' : 'cancel');
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  player.addEventListener(event, finishPointer);
}

new ResizeObserver(updateLayout).observe(player);
expander.addEventListener('click', event => {
  if (!expanded && event.detail > 0 && suppressPointerClick) return;
  suppressPointerClick = false;
  window.miniRadio.act(expanded ? 'collapse' : 'expand');
});
for (const button of [previous, toggle, next]) {
  button.addEventListener('click', () => window.miniRadio.act(button.id));
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !expanded) return;
  if (!full.hidden) {
    hideFullLyrics(true);
    return;
  }
  expander.focus();
  window.miniRadio.act('collapse');
});
