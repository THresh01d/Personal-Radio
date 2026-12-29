<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ state: DesktopUpdateState; current: string }>();
defineEmits<{ close: []; action: [name: "download" | "cancel" | "install" | "check"] }>();
const percent = computed(() => Math.floor(100 * (props.state.received ?? 0) / (props.state.total || 1)));
const size = (bytes?: number) => ((bytes ?? 0) / 1e6).toFixed(1);
const title = computed(() => ({
  idle: "正在检查更新", checking: "正在检查更新", current: "已是最新版本",
  available: props.current === props.state.version ? "有新的补丁" : "发现新版本",
  downloading: "正在下载更新", verifying: "正在校验安装包", ready: "更新已就绪",
  installing: "正在启动安装程序", failed: "下载未完成", error: "暂时无法检查更新",
}[props.state.status]));
</script>

<template>
  <aside class="update-card" aria-label="软件更新" @keydown.esc="$emit('close')">
    <header>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>
      <strong role="status">{{ title }}</strong>
      <span>{{ state.version || current }}</span>
      <button type="button" class="dismiss" aria-label="收起软件更新" @click="$emit('close')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
      </button>
    </header>
    <p v-if="state.message" role="alert">{{ state.message }}</p>
    <p v-else-if="state.status === 'ready'">安装时会停止播放并退出电台。安装向导会沿用原曲库和设置。</p>
    <template v-else-if="state.status === 'downloading'">
      <progress aria-label="更新下载进度" :value="percent" max="100" />
      <div class="meter"><span>{{ size(state.received) }} / {{ size(state.total) }} MB</span><b>{{ percent }}%</b></div>
    </template>
    <p v-else-if="state.status === 'available'">{{ state.notes }}</p>
    <footer v-if="state.status === 'available' || state.status === 'failed'">
      <span>{{ size(state.total) }} MB</span>
      <button type="button" @click="$emit('close')">稍后</button>
      <button type="button" class="primary" @click="$emit('action', 'download')">{{ state.status === "failed" ? "重新下载" : "立即更新" }}</button>
    </footer>
    <footer v-else-if="state.status === 'ready'">
      <button type="button" @click="$emit('close')">稍后安装</button>
      <button type="button" class="primary" @click="$emit('action', 'install')">退出并安装</button>
    </footer>
    <footer v-else-if="state.status === 'downloading'">
      <button type="button" @click="$emit('action', 'cancel')">取消下载</button>
      <button type="button" class="primary" @click="$emit('close')">后台下载</button>
    </footer>
    <footer v-else-if="state.status === 'error'">
      <button type="button" @click="$emit('action', 'check')">重新检查</button>
    </footer>
  </aside>
</template>

<style scoped>
.update-card {
  position: absolute; z-index: 17; inset: calc(var(--desktop-caption-height, 46px) + 13px) 16px auto auto;
  width: min(338px, calc(100% - 32px)); padding: 13px 16px; box-sizing: border-box;
  color: #f0f6fa; background: linear-gradient(130deg,#24313ded,#101923f5);
  box-shadow: 0 12px 42px #0005, inset 0 1px #ffffff0c; backdrop-filter: blur(24px);
  border: 1px solid #d4e8ff2e; border-radius: 18px; font-size: 13px;
  max-height: calc(100% - 208px); overflow: auto; -webkit-app-region: no-drag;
}
header, footer, .meter { display: flex; align-items: center; gap: 9px; }
header strong { font-size: 14px; font-weight: 600; }
span { color: #b2c4d5; font-size: 12px; font-variant-numeric: tabular-nums; }
svg { width: 17px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
header > svg { color: #a5e3da; }
button { border: none; background: #ffffff0d; border-radius: 10px; color: inherit; font: inherit; min-height: 32px; padding: 0 12px; cursor: pointer; }
button:hover { background: #ffffff21; }
button:focus-visible { outline: 2px solid #b4eee6; outline-offset: 2px; }
.dismiss { margin: 0 -6px 0 auto; padding: 0 7px; display: grid; place-items: center; background: transparent; }
.primary { background: #c2e9e5; color: #14272e; font-weight: 600; }
.primary:hover { background: #e2fffb; }
p { margin: 7px 0 0; color: #c8d6df; white-space: pre-line; overflow-wrap: anywhere; line-height: 1.65; max-height: 21vh; overflow: auto; }
footer { margin-top: 14px; justify-content: flex-end; }
footer span { margin-right: auto; }
progress { display: block; width: 100%; height: 5px; margin: 12px 0 8px; border: 0; }
progress::-webkit-progress-bar { background: #ffffff22; border-radius: 5px; }
progress::-webkit-progress-value { background: #a6e4dd; border-radius: 5px; }
.meter { justify-content: space-between; }
@media (max-width: 600px) { .update-card { top: calc(var(--desktop-caption-height, 46px) + 50px); } }
</style>
