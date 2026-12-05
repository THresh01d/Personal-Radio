<script setup lang="ts">
import { computed, ref } from "vue";
import { coverShapes, coverSizeRange, homeAppearanceStyles, lyricSizeRange, type HomeAppearance } from "../../types/homeAppearance";
import type { LyricLine } from "../../types/radio";

defineProps<{ coverUrl?: string; lyric?: LyricLine }>();
const appearance = defineModel<HomeAppearance>({ required: true });
const lyricsFace = ref(true);
const styles = computed(() => homeAppearanceStyles(appearance.value));

function updateSize(field: "coverSize" | "lyricSize", event: Event) {
  const input = event.target as HTMLInputElement;
  appearance.value = { ...appearance.value, [field]: input.valueAsNumber };
}
</script>

<template>
  <div class="home-appearance glass-dialog-content">
    <figure :style="styles" class="appearance-preview" aria-label="封面预览">
      <div class="preview-cover" :class="{ 'lyrics-face': lyricsFace }">
        <div class="preview-image" aria-hidden="true">
          <img v-if="coverUrl" :key="coverUrl" :src="coverUrl" alt="" @error="($event.target as HTMLImageElement).hidden = true">
        </div>
        <div v-if="lyricsFace" class="preview-lyrics">
          <p>{{ lyric?.text || "等远处的灯都亮起来，我们再沿着河边走一段" }}</p>
          <small v-if="lyric?.translation || !lyric">{{ lyric?.translation || "When the distant lights come on, we'll walk a little farther." }}</small>
        </div>
      </div>
      <figcaption class="preview-faces" role="group" aria-label="预览面">
        <button type="button" :aria-pressed="!lyricsFace" @click="lyricsFace = false">封面</button>
        <button type="button" :aria-pressed="lyricsFace" @click="lyricsFace = true">歌词面</button>
      </figcaption>
    </figure>

    <div class="appearance-controls">
      <label for="home-cover-size">封面大小 <output for="home-cover-size">{{ appearance.coverSize }}%</output></label>
      <input id="home-cover-size" type="range" :min="coverSizeRange.min" :max="coverSizeRange.max"
        :value="appearance.coverSize" :aria-valuetext="`${appearance.coverSize}%`" @input="updateSize('coverSize', $event)">

      <fieldset>
        <legend>封面形状</legend>
        <div class="cover-shapes">
          <button v-for="shape in coverShapes" :key="shape.value" type="button" :aria-pressed="appearance.shape === shape.value"
            @click="appearance = { ...appearance, shape: shape.value }">{{ shape.label }}</button>
        </div>
      </fieldset>

      <label for="home-lyric-size">歌词字号 <output for="home-lyric-size">{{ appearance.lyricSize }} px</output></label>
      <input id="home-lyric-size" type="range" :min="lyricSizeRange.min" :max="lyricSizeRange.max"
        :value="appearance.lyricSize" :aria-valuetext="`${appearance.lyricSize} 像素`" @input="updateSize('lyricSize', $event)">
    </div>
  </div>
</template>

<style scoped>
.home-appearance { display: grid; gap: 12px; }
.appearance-preview {
  display: grid;
  grid-template-rows: minmax(calc(156px * 1.35), auto) auto;
  justify-items: center;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 8px 8px;
  border-radius: 13px;
  background: #0c141f;
}
.preview-cover {
  position: relative;
  display: grid;
  place-items: center;
  width: min(100%, calc(156px * var(--home-cover-scale)));
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: var(--home-cover-radius);
}
.preview-image {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 69% 35%, #c99a71 0 11%, transparent 11.4%),
    linear-gradient(25deg, #26344c 30%, transparent 30%), linear-gradient(-26deg, #34525e 34%, #546c7b 34%);
}
.preview-image img { width: 100%; height: 100%; object-fit: cover; }
.lyrics-face .preview-image { transform: scaleX(-1); filter: grayscale(1) brightness(.45); }
.preview-lyrics {
  position: absolute;
  display: grid;
  align-content: safe center;
  width: var(--home-lyric-area);
  height: var(--home-lyric-area);
  padding: 5px;
  overflow: auto;
  scrollbar-width: none;
  overscroll-behavior: contain;
  color: #fff;
  text-align: center;
  text-shadow: 0 1px 4px #000;
  overflow-wrap: anywhere;
}
.preview-lyrics p { margin: 0; font-size: var(--home-lyric-size); }
.preview-lyrics small { margin-top: 3px; font-size: var(--home-translation-size); }
.appearance-controls { display: grid; gap: 5px; }
.appearance-controls label { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
.appearance-controls output { color: #c0d5e6; font-variant-numeric: tabular-nums; }
.appearance-controls input { width: 100%; min-height: 24px; margin: 0; accent-color: #aed1d6; }
.appearance-controls fieldset { min-width: 0; padding: 0; margin: 4px 0 5px; border: 0; }
.appearance-controls legend { padding: 0; margin-bottom: 6px; font-size: 13px; }
.cover-shapes, .preview-faces { display: flex; gap: 5px; flex-wrap: wrap; }
.cover-shapes button, .preview-faces button {
  min-height: 30px;
  padding: 4px 9px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel-fill);
  color: inherit;
  font-size: 12px;
}
.cover-shapes button[aria-pressed="true"], .preview-faces button[aria-pressed="true"] {
  border-color: var(--line-strong);
  background: var(--panel-fill-active);
}
@media (max-height: 630px) {
  .appearance-preview { grid-template-rows: minmax(calc(124px * 1.35), auto) auto; }
  .preview-cover { width: min(100%, calc(124px * var(--home-cover-scale))); }
}
</style>
