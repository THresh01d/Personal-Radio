<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { activeLyricIndex } from "../../composables/player/lyricPosition";
import type { LyricLine } from "../../types/radio";

const props = defineProps<{
  open: boolean;
  lines: LyricLine[];
  elapsed: number;
  playing: boolean;
  quiet: boolean;
  emptyMessage: string;
}>();
const emit = defineEmits<{ close: [] }>();

const viewport = ref<HTMLElement | null>(null);
const activeIndex = computed(() => activeLyricIndex(props.lines, props.elapsed));
const browsingKeys = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);
const idleDelay = 5000;
let browsing = false;
let timer: number | undefined;
let heldPointer: number | undefined;
let hadSelection = false;

function centerLyric(smooth: boolean) {
  const list = viewport.value;
  if (!props.open || !list?.clientHeight) return;
  const line = list.children[activeIndex.value] as HTMLElement | undefined;
  // 特别长的段落先让句首进入视野，普通歌词对齐滚动区中部。
  const top = line ? line.offsetTop - Math.max(0, (list.clientHeight - line.offsetHeight) / 2) : 0;
  const reduced = list.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches;
  list.scrollTo({ top, behavior: smooth && !props.quiet && !reduced ? "smooth" : "instant" });
}

function stopTimer() {
  window.clearTimeout(timer);
  timer = undefined;
}

function selectedLyrics() {
  const list = viewport.value;
  const selection = list?.ownerDocument.getSelection();
  return !!(selection && !selection.isCollapsed
    && (list?.contains(selection.anchorNode) || list?.contains(selection.focusNode)));
}

function follow() {
  stopTimer();
  browsing = false;
  centerLyric(true);
}

function scheduleReturn() {
  stopTimer();
  if (props.open && props.playing && browsing && heldPointer === undefined && !selectedLyrics()) {
    timer = window.setTimeout(follow, idleDelay);
  }
}

function browse() {
  const list = viewport.value;
  if (!props.open || !list) return;
  if (!browsing) {
    // 开始手动操作时中止在途的自动滚动，后续 scroll 只延长手动浏览的等待。
    list.scrollTo({ top: list.scrollTop, behavior: "instant" });
  }
  browsing = true;
  scheduleReturn();
}

function onScroll() {
  if (browsing) scheduleReturn();
}

function onScrollKey(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || !browsingKeys.has(event.key)) return;
  event.stopPropagation();
  browse();
}

function onPointerDown(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return;
  heldPointer = event.pointerId;
  browse();
}

function onPointerEnd(event: PointerEvent) {
  if (event.pointerId !== heldPointer) return;
  heldPointer = undefined;
  scheduleReturn();
}

function onSelectionChange() {
  if (!props.open) return;
  const selected = selectedLyrics();
  if (selected === hadSelection) return;
  hadSelection = selected;
  if (selected) browse();
  else scheduleReturn();
}

function onClick() {
  // 释放拖选时也可能收到 click。选中文字后仍留在歌词面，方便继续复制。
  if (!selectedLyrics()) emit("close");
}

watch([() => props.open, () => props.lines], () => {
  stopTimer();
  heldPointer = undefined;
  hadSelection = false;
  browsing = false;
  centerLyric(false);
}, { flush: "post" });
watch(activeIndex, () => {
  if (!browsing) centerLyric(true);
}, { flush: "post" });
watch(() => props.playing, scheduleReturn);

let resizeObserver: ResizeObserver | undefined;
onMounted(() => {
  document.addEventListener("pointerup", onPointerEnd);
  document.addEventListener("pointercancel", onPointerEnd);
  document.addEventListener("selectionchange", onSelectionChange);
  if (viewport.value && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      if (!browsing) centerLyric(false);
    });
    resizeObserver.observe(viewport.value);
  }
  centerLyric(false);
});
onBeforeUnmount(() => {
  stopTimer();
  resizeObserver?.disconnect();
  document.removeEventListener("pointerup", onPointerEnd);
  document.removeEventListener("pointercancel", onPointerEnd);
  document.removeEventListener("selectionchange", onSelectionChange);
});
</script>

<template>
  <section
    ref="viewport"
    class="cover-lyrics cover-lyrics-scroll"
    :aria-label="lines.length ? '歌词正文' : emptyMessage"
    aria-description="按 Enter 或 Esc 翻回封面"
    tabindex="0"
    data-radio-copy
    @wheel.stop.passive="browse"
    @scroll.passive="onScroll"
    @keydown="onScrollKey"
    @keydown.enter.prevent="emit('close')"
    @pointerdown="onPointerDown"
    @click="onClick"
  >
    <p v-for="(line, index) in lines" :key="`${line.time}-${index}`" class="cover-lyric-line"
      :aria-current="index === activeIndex ? 'true' : undefined">
      {{ line.text }}
      <small v-if="line.translation">{{ line.translation }}</small>
    </p>
  </section>
</template>

<style scoped>
.cover-lyrics {
  position: relative;
  width: var(--home-lyric-area, 100%);
  height: var(--home-lyric-area, 100%);
  overflow: auto;
  border-radius: var(--home-lyric-corner, inherit);
  background: var(--home-lyric-surface, linear-gradient(#07080a1a, #07080a30));
  color: #fff;
  overscroll-behavior: contain;
  overflow-anchor: none;
  touch-action: pan-y;
  scrollbar-width: none;
  padding: 12px 10px;
  cursor: pointer;
  user-select: text;
}
.cover-lyrics::-webkit-scrollbar { display: none; }
.cover-lyrics:focus-visible { outline: 1px solid #ffffffb3; outline-offset: -3px; }
.cover-lyrics .cover-lyric-line {
  margin: 0;
  padding: 6px;
  color: inherit;
  font-size: var(--home-lyric-size, 13px);
  line-height: 1.5;
  letter-spacing: .01em;
  text-align: center;
  text-shadow: 0 1px 4px #000, 0 1px 9px #000b;
  overflow-wrap: anywhere;
  opacity: .76;
}
.cover-lyric-line small { display: block; margin-top: 2px; font-size: var(--home-translation-size, 11px); }
.cover-lyrics .cover-lyric-line[aria-current] { opacity: 1; }
</style>
