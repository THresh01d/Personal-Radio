interface Window {
  personalRadioDesktop?: {
    openChatGPTAuthorization: (url: string) => Promise<void>;
    checkForUpdates?: () => Promise<void>;
    getDesktopVersion?: () => Promise<string>;
    miniPlayer?: {
      setEnabled: (enabled: boolean) => Promise<void>;
      setMode?: (mode: import("./types/desktopMiniPlayer").DesktopMiniPlayerMode) => Promise<void>;
      publish: (state: import("./types/desktopMiniPlayer").DesktopPlaybackState) => void;
      onAction: (callback: (action: import("./types/desktopMiniPlayer").DesktopPlaybackAction, value?: number, trackKey?: string) => void) => () => void;
    };
  };
}
