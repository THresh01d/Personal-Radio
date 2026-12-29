interface DesktopUpdateState {
  status: "idle" | "checking" | "current" | "available" | "downloading" | "verifying" | "ready" | "installing" | "error" | "failed";
  automatic?: boolean;
  version?: string;
  notes?: string;
  total?: number;
  received?: number;
  message?: string;
}

interface Window {
  personalRadioDesktop?: {
    openChatGPTAuthorization: (url: string) => Promise<void>;
    checkForUpdates?: () => Promise<void>;
    updates?: {
      subscribe: (listener: (state: DesktopUpdateState) => void) => () => void;
      download: () => Promise<void>;
      cancel: () => Promise<void>;
      install: () => Promise<void>;
    };
    getDesktopVersion?: () => Promise<string>;
    miniPlayer?: {
      setEnabled: (enabled: boolean) => Promise<void>;
      setMode?: (mode: import("./types/desktopMiniPlayer").DesktopMiniPlayerMode) => Promise<void>;
      publish: (state: import("./types/desktopMiniPlayer").DesktopPlaybackState) => void;
      onAction: (callback: (action: import("./types/desktopMiniPlayer").DesktopPlaybackAction, value?: number, trackKey?: string) => void) => () => void;
    };
  };
}
