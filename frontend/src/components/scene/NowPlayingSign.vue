<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { LyricLine, Song } from "../../types/radio";
import type { AudioAnalysisStatus, VisualMode } from "../../composables/useAudioAnalysis";
import { defaultHomeAppearance, homeAppearanceStyles, type HomeAppearance } from "../../types/homeAppearance";
import StageLyrics from "./StageLyrics.vue";
import DepthCoverCarousel from "./DepthCoverCarousel.vue";

const props = defineProps<{
  title: string;
  subtitle: string;
  currentSong: Song | null;
  queue?: Song[];
  canPrevious?: boolean;
  canNext?: boolean;
  progressValue: number;
  elapsed: number;
  isPlaying: boolean;
  isAnnouncing: boolean;
  lyricLines: LyricLine[];
  lyricsInstrumental: boolean;
  visualMode: VisualMode;
  analysisStatus: AudioAnalysisStatus;
  analysisMessage: string;
  constrained: boolean;
  panelOpen?: boolean;
  appearance?: HomeAppearance;
}>();
const emit = defineEmits<{ previous: []; next: [] }>();

const stage = ref<HTMLElement | null>(null);
const lyricsOpen = ref(false);
const lyricsVisible = computed(() => lyricsOpen.value && !props.panelOpen);
const appearanceStyles = computed(() => homeAppearanceStyles(props.appearance ?? defaultHomeAppearance));
const stageLines = computed(() => props.isAnnouncing ? [] : props.lyricLines);
const emptyMessage = computed(() => {
  if (props.isAnnouncing) return "DJ 播报中";
  return props.lyricsInstrumental ? "纯音乐" : "暂无歌词";
});
let opener: HTMLButtonElement | null = null;

function focusLyrics() {
  if (lyricsVisible.value) stage.value?.querySelector<HTMLElement>(".cover-lyrics")?.focus({ preventScroll: true });
}

function closeLyrics(restoreFocus = true) {
  lyricsOpen.value = false;
  const previousOpener = opener;
  opener = null;
  if (!restoreFocus) return;
  void nextTick(() => {
    if (lyricsOpen.value || props.panelOpen) return;
    const target = previousOpener?.getClientRects().length ? previousOpener
      : stage.value?.querySelector<HTMLButtonElement>(".depth-lyrics-open");
    target?.focus({ preventScroll: true });
  });
}

function toggleLyrics(button: HTMLButtonElement) {
  if (props.panelOpen || !props.currentSong) return;
  if (lyricsOpen.value) {
    closeLyrics();
    return;
  }
  opener = button;
  lyricsOpen.value = true;
  void nextTick(focusLyrics);
}

function onEscape(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.defaultPrevented || !lyricsOpen.value || props.panelOpen) return;
  event.preventDefault();
  closeLyrics();
}

watch([() => props.panelOpen, () => props.currentSong?.id], ([panel, songId]) => {
  if (!lyricsOpen.value) return;
  if (!songId) closeLyrics(false);
  // 面板上方空间有限，先收起歌词画面，关面板时按当前歌曲接着看。
  else if (!panel && stage.value?.querySelector(".cover-lyrics")?.contains(document.activeElement)) {
    void nextTick(focusLyrics);
  }
});
onMounted(() => document.addEventListener("keydown", onEscape));
onBeforeUnmount(() => document.removeEventListener("keydown", onEscape));
</script>

<template>
  <section
    ref="stage"
    class="signboard music-stage depth-stage"
    :class="{ active: isPlaying, announcing: isAnnouncing, empty: !currentSong, 'has-lyrics': lyricLines.length && !isAnnouncing,
      'lyrics-reading': lyricsVisible, 'cover-circle': appearance?.shape === 'circle' }"
    :style="[appearanceStyles, { '--stage-progress': `${progressValue}%` }]"
    aria-label="中央音乐舞台"
  >
    <div class="stage-copy">
      <div class="stage-body">
        <DepthCoverCarousel :current-song="currentSong" :queue="queue || []" :can-previous="Boolean(canPrevious)" :can-next="Boolean(canNext)"
          :quiet="visualMode === 'quiet' || constrained" :lyrics-enabled="!panelOpen" :lyrics-open="lyricsVisible"
          :lyric-lines="stageLines" :lyrics-elapsed="elapsed" :lyrics-playing="isPlaying && !isAnnouncing"
          :lyrics-empty-message="emptyMessage" @open-lyrics="toggleLyrics" @close-lyrics="closeLyrics()"
          @previous="emit('previous')" @next="emit('next')" />
        <div class="stage-heading">
          <h1>{{ title }}</h1>
          <p v-if="subtitle">{{ subtitle }}</p>
        </div>
        <StageLyrics
          v-if="stageLines.length"
          :class="{ 'lyrics-preview-hidden': lyricsVisible }"
          :lines="stageLines"
          :elapsed="elapsed"
          :expanded="lyricsVisible"
          :disabled="Boolean(panelOpen)"
          @toggle="toggleLyrics"
        />
      </div>
      <div v-if="isPlaying && visualMode !== 'quiet' && (analysisStatus === 'unavailable' || analysisStatus === 'no-signal')" class="stage-footer">
        <span class="stage-analysis-note" :title="analysisMessage">{{ analysisStatus === "unavailable" ? "普通播放 · 无实时频谱" : "暂无频谱信号" }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 纵深舞台只重排展示区，真实媒体、频谱和歌词继续复用既有状态。 */
.music-stage.depth-stage {
  --stage-space-width: calc(100vw - 2 * var(--radio-edge, 24px) - var(--radio-stage-reserve, 0px));
  --stage-space-height: calc(100svh - var(--radio-stage-top, 68px) - var(--radio-stage-bottom, 116px));
  --stage-cover-size: clamp(104px, min(20vw * var(--home-cover-scale), 27svh * var(--home-cover-scale), var(--stage-space-width) * .48,
    var(--stage-space-height) - 128px - max(0px, (var(--home-lyric-scale) - 1) * 36px)), 280px * var(--home-cover-scale));
  z-index: var(--radio-stage-layer, 1);
  left: var(--radio-stage-center, 50%);
  top: calc(var(--radio-stage-top, 68px) + var(--stage-space-height) / 2);
  width: min(960px, var(--stage-space-width));
  min-height: 0;
  max-height: var(--stage-space-height);
  padding: clamp(6px, 1.4svh, 18px) clamp(11px, 1.8vw, 24px);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
  border: 0;
  border-radius: 0;
  background: none;
  backdrop-filter: none;
  box-shadow: none !important;
}
.depth-stage::-webkit-scrollbar{display:none}
.music-stage.depth-stage::before,.music-stage.depth-stage::after{content:none;display:none}
.depth-stage .stage-copy{min-height:0}
.depth-stage .stage-body{display:flex;flex-direction:column;align-items:center;flex:initial}
.depth-stage .stage-heading{width:100%;text-align:center;margin-top:10px}
.depth-stage h1{max-width:100%;font-size:clamp(22px,min(2.5vw,4svh),39px);line-height:1.2;overflow-wrap:anywhere}
.depth-stage p{margin-top:8px;font-size:12px;color:#b6cdc9}
.depth-stage .stage-lyrics{width:100%;min-height:55px;align-items:center;text-align:center;margin:14px 0 3px}
/* 播放换句时，隐藏的摘要固定占位，避免整张歌词页因长短句切换而位移。 */
.depth-stage .lyrics-preview-hidden{visibility:hidden;height:55px}
.depth-stage.lyrics-reading{transition-property:filter,opacity}
.depth-stage .stage-footer{justify-content:center;margin-top:8px;text-shadow:0 2px 8px #001018}
.depth-stage.empty .stage-heading{margin:0}
@media(max-width:700px){
  .music-stage.depth-stage {
    --stage-cover-size: clamp(90px, min(50vw * var(--home-cover-scale), 29svh * var(--home-cover-scale), var(--stage-space-width) * .68,
      var(--stage-space-height) - 150px - max(0px, (var(--home-lyric-scale) - 1) * 32px)), 196px * var(--home-cover-scale));
  }
  .depth-stage h1{font-size:clamp(20px,min(6vw,4svh),29px)}
  .depth-stage p{font-size:11px}
  .depth-stage .stage-lyrics{margin-top:10px;min-height:46px}
  .depth-stage .lyrics-preview-hidden{height:46px}
  /* 底部面板上方只留当前封面和歌名，切歌仍可在底栏操作。 */
  .spectral-scene:is(.dj-mode, .playlist-mode) .music-stage.depth-stage {
    --stage-cover-size: clamp(27px, min(16vw, var(--stage-space-height) - 6px), 68px);
    padding-block: 2px;
  }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage .stage-body {
    flex-direction: row;
    justify-content: center;
    gap: 10px;
  }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage .stage-heading { width: auto; min-width: 0; margin: 0; }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage h1 {
    font-size: 17px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage :is(.stage-heading p, .stage-lyrics, .stage-footer) { display: none; }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage :deep(.depth-carousel) {
    flex: 0 0 var(--stage-cover-size);
    width: var(--stage-cover-size);
    height: var(--stage-cover-size);
  }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage :deep(.depth-cards) { inset: 0; }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage :deep(.depth-card.is-current) { top: 50%; }
  .spectral-scene:is(.dj-mode, .playlist-mode) .depth-stage :deep(:is(.depth-card:not(.is-current), .depth-rail, .depth-arrow, .depth-index)) { display: none; }
}
</style>
