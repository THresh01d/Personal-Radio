<script setup lang="ts">
import { computed } from "vue";
import type { LyricLine } from "../../types/radio";
import { activeLyricIndex } from "../../composables/player/lyricPosition";

const props = defineProps<{
  lines: LyricLine[];
  elapsed: number;
  expanded: boolean;
  disabled: boolean;
}>();
const emit = defineEmits<{ toggle: [opener: HTMLButtonElement] }>();

let touchStartedOutside = false;

function checkTouch(event: PointerEvent) {
  const button = event.currentTarget as HTMLButtonElement;
  // 触屏浏览器会把近处的空白吸附到按钮，按落点重新确认。
  touchStartedOutside = event.pointerType === "touch"
    && !button.contains(button.ownerDocument.elementFromPoint(event.clientX, event.clientY));
}

function toggleLyrics(event: MouseEvent) {
  const shouldToggle = !touchStartedOutside || event.detail === 0;
  touchStartedOutside = false;
  if (!shouldToggle) return;
  const button = event.currentTarget as HTMLButtonElement;
  if (event.detail > 0 && button.closest(".desktop-shell")) {
    // 松开拖选时也可能收到点击事件，保留选区供复制。
    const selection = button.ownerDocument.getSelection();
    if (selection && !selection.isCollapsed && button.contains(selection.anchorNode)) return;
  }
  emit("toggle", button);
}

const activeIndex = computed(() => activeLyricIndex(props.lines, props.elapsed));

const primaryIndex = computed(() => Math.max(0, activeIndex.value));
const currentLine = computed(() => props.lines[primaryIndex.value]);
const nextLine = computed(() => props.lines[primaryIndex.value + 1]);
</script>

<template>
  <button
    v-if="lines.length"
    class="stage-lyrics"
    data-radio-copy
    type="button"
    :disabled="disabled"
    :aria-label="expanded ? '收起歌词' : '展开歌词'"
    :aria-expanded="expanded"
    @pointerdown="checkTouch"
    @click="toggleLyrics"
  >
    <Transition name="lyric-shift" mode="out-in">
      <span :key="primaryIndex" class="lyric-primary">
        <span class="lyric-current" :class="{ upcoming: activeIndex < 0 }">{{ currentLine?.text }}</span>
        <small v-if="currentLine?.translation" class="lyric-translation">{{ currentLine.translation }}</small>
      </span>
    </Transition>
    <span v-if="nextLine" class="lyric-next">{{ nextLine.text }}</span>
  </button>
</template>
