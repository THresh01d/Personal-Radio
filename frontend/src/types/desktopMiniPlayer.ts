export type DesktopMiniPlayerMode = "compact" | "regular";
export type DesktopPlaybackAction = "previous" | "toggle" | "next" | "volume" | "seek";

export interface DesktopPlaybackState {
  trackKey: string;
  title: string;
  artist: string;
  lyric: string;
  translation: string;
  coverUrl?: string;
  elapsed?: number;
  duration?: number;
  volume?: number;
  playing: boolean;
  canToggle: boolean;
  canGoPrevious: boolean;
  canGoNext: boolean;
}
