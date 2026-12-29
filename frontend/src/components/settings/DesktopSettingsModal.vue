<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { usePanelFocus } from "../../composables/usePanelFocus";
import PlayerGlass from "../player/PlayerGlass.vue";
import type { DesktopMiniPlayerMode } from "../../types/desktopMiniPlayer";
import type { LyricLine, Song } from "../../types/radio";
import { defaultHomeAppearance, type HomeAppearance } from "../../types/homeAppearance";
import HomeAppearancePanel from "./HomeAppearancePanel.vue";

const props = defineProps<{
  checkForUpdates: () => Promise<void>;
  updateStatus?: DesktopUpdateState["status"];
  getVersion: () => Promise<string>;
  release?: { version: string; title: string; highlights: { title: string; body: string }[] };
  initialSection?: "main" | "release";
  miniPlayerEnabled?: boolean;
  miniPlayerMode?: DesktopMiniPlayerMode;
  miniPlayerChanging?: boolean;
  previewSong?: Song | null;
  previewLyric?: LyricLine;
}>();
const appearance = defineModel<HomeAppearance>("appearance", { default: () => ({ ...defaultHomeAppearance }) });
const emit = defineEmits<{
  close: []; ai: []; taste: []; playback: [];
  setMiniPlayer: [enabled: boolean];
  setMiniPlayerMode: [mode: DesktopMiniPlayerMode];
}>();
const playerModes = [
  { value: "compact", label: "精简版" },
  { value: "regular", label: "普通版" },
] as const;
const panel = ref<HTMLElement | null>(null);
const appearanceEntry = ref<HTMLButtonElement | null>(null);
const releaseEntry = ref<HTMLButtonElement | null>(null);
const section = ref<"main" | "appearance" | "release">(props.initialSection ?? "main");
const isDefaultAppearance = computed(() => appearance.value.coverSize === defaultHomeAppearance.coverSize
  && appearance.value.shape === defaultHomeAppearance.shape && appearance.value.lyricSize === defaultHomeAppearance.lyricSize);
const version = ref("");
const checking = ref(false);
const error = ref("");
const onPanelKeydown = usePanelFocus(panel, () => emit("close"), true);

function showSection(next: typeof section.value) {
  const previous = section.value;
  section.value = next;
  void nextTick(() => {
    const target = next === "main" ? (previous === "appearance" ? appearanceEntry.value : releaseEntry.value) : panel.value;
    target?.focus({ preventScroll: true });
  });
}

onMounted(async () => {
  try { version.value = await props.getVersion(); }
  catch { version.value = ""; }
});

async function check() {
  if (checking.value) return;
  checking.value = true;
  error.value = "";
  try { await props.checkForUpdates(); }
  catch { error.value = "暂时无法检查更新，请稍后重试。"; }
  finally { checking.value = false; }
}
</script>

<template>
  <section class="qr-modal glass-dialog desktop-settings-modal" role="dialog" aria-modal="true" aria-labelledby="desktop-settings-title" @click.self="$emit('close')">
    <div ref="panel" class="radio-panel glass-dialog-card desktop-settings-card" tabindex="-1" @keydown="onPanelKeydown">
      <PlayerGlass :corner-radius="24" :refract="false" />
      <header>
        <h2 id="desktop-settings-title">{{ section === "appearance" ? "主页外观" : section === "release" ? "更新公告" : "总设置" }}</h2>
        <button type="button" aria-label="关闭总设置" @click="$emit('close')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <HomeAppearancePanel v-if="section === 'appearance'" v-model="appearance" :cover-url="previewSong?.cover_url" :lyric="previewLyric" />
      <section v-else-if="section === 'release' && release" class="release-notes glass-dialog-content" aria-label="本版本更新内容" tabindex="0">
        <h3>{{ release.version }} · {{ release.title }}</h3>
        <ul>
          <li v-for="item in release.highlights" :key="item.title">
            <strong>{{ item.title }}</strong>
            <p>{{ item.body }}</p>
          </li>
        </ul>
      </section>
      <div v-else class="settings-links glass-dialog-content">
        <button type="button" @click="$emit('ai')"><span>AI 设置</span><span aria-hidden="true">›</span></button>
        <button type="button" @click="$emit('taste')"><span>DJ 记忆</span><span aria-hidden="true">›</span></button>
        <button type="button" @click="$emit('playback')"><span>播放设置</span><span aria-hidden="true">›</span></button>
        <button ref="appearanceEntry" type="button" @click="showSection('appearance')"><span>主页外观</span><span aria-hidden="true">›</span></button>
        <button v-if="release" ref="releaseEntry" type="button" @click="showSection('release')"><span>更新公告</span><span aria-hidden="true">›</span></button>
        <button v-if="miniPlayerEnabled !== undefined" class="mini-player-setting" type="button"
          role="switch" :aria-checked="miniPlayerEnabled" :aria-disabled="miniPlayerChanging"
          @click="$emit('setMiniPlayer', !miniPlayerEnabled)">
          <span>桌面迷你播放器</span><span class="setting-switch" aria-hidden="true"></span>
        </button>
        <div v-if="miniPlayerMode" class="mini-player-modes" role="group" aria-label="桌面迷你播放器样式">
          <button v-for="mode in playerModes" :key="mode.value" type="button"
            :aria-pressed="miniPlayerMode === mode.value" :disabled="miniPlayerChanging"
            @click="$emit('setMiniPlayerMode', mode.value)">{{ mode.label }}</button>
        </div>
      </div>
      <footer v-if="section !== 'main'">
        <button class="settings-action" type="button" @click="showSection('main')">返回总设置</button>
        <button v-if="section === 'appearance'" class="settings-action" type="button" :disabled="isDefaultAppearance" @click="appearance = { ...defaultHomeAppearance }">恢复默认</button>
      </footer>
      <footer v-else>
        <span v-if="version">版本 {{ version }}</span>
        <button class="check-updates" type="button" :aria-disabled="checking" @click="check">
          {{ checking ? "检查中…" : updateStatus === "downloading" ? "查看下载进度" :
            updateStatus === "ready" ? "安装更新" : updateStatus === "available" ? "查看新版" :
            updateStatus === "failed" ? "重试下载" : "检查更新" }}
        </button>
      </footer>
      <p v-if="error" class="settings-error" role="alert">{{ error }}</p>
    </div>
  </section>
</template>

<style scoped>
.desktop-settings-card.radio-panel {
  width: min(410px, 100%);
  padding-bottom: 16px;
  outline: none;
}

.settings-links { display: grid; gap: 6px; }
.release-notes { overflow-y: auto; min-height: 0; padding: 0 6px 0 1px; }
.release-notes h3 { margin: 0 0 12px; font-size: 14px; }
.release-notes ul { display: grid; gap: 12px; list-style: none; margin: 0; padding: 0; }
.release-notes strong { font-size: 13px; }
.release-notes p { margin: 3px 0 0; color: #becbd7; font-size: 13px; line-height: 1.5; }
.release-notes:focus-visible { outline: 1px solid #d2e7f3; outline-offset: -1px; }

.settings-links button, .check-updates, .settings-action {
  min-height: 38px;
  padding: 7px 12px;
  border: 1px solid var(--line-strong);
  border-radius: 12px;
  background: var(--panel-fill);
  color: inherit;
  font-size: 13px;
}

.settings-links button {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.settings-links button:hover, .check-updates:hover, .settings-action:hover:not(:disabled) { background: var(--panel-fill-active); }
.settings-action:disabled { opacity: .48; }
.mini-player-modes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--line);
  border-radius: 11px;
}
.mini-player-modes button {
  min-height: 31px;
  justify-content: center;
  border-color: transparent;
  border-radius: 8px;
  background: transparent;
}
.mini-player-modes button[aria-pressed="true"] {
  background: var(--panel-fill-active);
  border-color: var(--line-strong);
}
.check-updates[aria-disabled="true"] { cursor: wait; opacity: .7; }

.setting-switch {
  position: relative;
  width: 32px;
  height: 18px;
  border-radius: 12px;
  background: #304254;
}

.setting-switch::before {
  position: absolute;
  inset: 3px auto auto 3px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #d2e1eb;
  content: "";
}

[aria-checked="true"] .setting-switch { background: #438988; }
[aria-checked="true"] .setting-switch::before { transform: translateX(14px); }

footer {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  color: #b1bcc9;
  font-size: 12px;
}

.check-updates { margin-inline-start: auto; }
.settings-error { margin: 11px 0 0; color: #ffb6a3; }
</style>
