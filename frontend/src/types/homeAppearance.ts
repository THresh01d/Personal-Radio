export const coverShapes = [
  { value: "square", label: "方形" },
  { value: "rounded", label: "圆角方形" },
  { value: "circle", label: "圆形" },
] as const;

export type CoverShape = (typeof coverShapes)[number]["value"];
export type HomeAppearance = { coverSize: number; shape: CoverShape; lyricSize: number };

export const coverSizeRange = { min: 80, max: 135 } as const;
export const lyricSizeRange = { min: 13, max: 22 } as const;
export const defaultHomeAppearance: HomeAppearance = { coverSize: 100, shape: "rounded", lyricSize: 13 };

function boundedInteger(value: unknown, range: { min: number; max: number }, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(range.max, Math.max(range.min, Math.round(value))) : fallback;
}

export function normalizeHomeAppearance(value: unknown): HomeAppearance {
  const saved = value && typeof value === "object" ? value as Partial<HomeAppearance> : {};
  return {
    coverSize: boundedInteger(saved.coverSize, coverSizeRange, defaultHomeAppearance.coverSize),
    shape: coverShapes.find(option => option.value === saved.shape)?.value ?? defaultHomeAppearance.shape,
    lyricSize: boundedInteger(saved.lyricSize, lyricSizeRange, defaultHomeAppearance.lyricSize),
  };
}

export function homeAppearanceStyles(appearance: HomeAppearance) {
  return {
    "--home-cover-scale": appearance.coverSize / 100,
    "--home-lyric-scale": appearance.lyricSize / defaultHomeAppearance.lyricSize,
    "--home-lyric-size": `${appearance.lyricSize}px`,
    "--home-translation-size": `${Math.round(appearance.lyricSize * 11 / 13)}px`,
    "--home-cover-radius": appearance.shape === "square" ? "0px" : appearance.shape === "circle" ? "50%" : "clamp(9px, 1.25vw, 16px)",
    "--home-lyric-area": appearance.shape === "circle" ? "70%" : "100%",
  };
}
