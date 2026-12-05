import type { LyricLine } from "../../types/radio";

export function activeLyricIndex(lines: readonly LyricLine[], elapsed: number) {
  let low = 0;
  let high = lines.length - 1;
  let match = -1;
  // 两个窗口共用歌曲时钟与提前量，切词时机一致。
  const position = Math.max(0, elapsed + 0.12);
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (lines[middle].time <= position) {
      match = middle;
      low = middle + 1;
    } else high = middle - 1;
  }
  return match;
}
