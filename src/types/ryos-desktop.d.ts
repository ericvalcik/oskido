export interface RyosDesktopFileFilter {
  name: string;
  extensions: string[];
}

export interface RyosDesktopSaveFileOptions {
  title?: string;
  defaultPath?: string;
  filters?: RyosDesktopFileFilter[];
  data: ArrayBuffer;
}

export type RyosDesktopSaveFileResult =
  | { canceled: true }
  | { canceled: false; filePath: string };

export interface RyosDesktopNotificationOptions {
  title: string;
  body?: string;
}

export type RyosDesktopNotificationResult =
  | { shown: true }
  | {
      shown: false;
      reason: "untrusted" | "unsupported" | "invalid-payload" | "foreground";
    };

/**
 * Desktop shell API exposed by Electron preload (window.ryosDesktop).
 */
export interface RyosDesktopApi {
  platform: NodeJS.Platform;
  isFullscreen: () => Promise<boolean>;
  onFullscreenChange: (callback: (fullscreen: boolean) => void) => () => void;
  toggleMaximize: () => Promise<void>;
  /** Save bytes through a native save dialog without exposing Node APIs. */
  saveFile: (
    options: RyosDesktopSaveFileOptions
  ) => Promise<RyosDesktopSaveFileResult>;
  /** Whether the desktop shell should mirror the next toast to a native OS notification. */
  shouldShowNativeNotification: () => Promise<boolean>;
  /** Show a text-only native OS notification from the sandboxed renderer. */
  showNotification: (
    options: RyosDesktopNotificationOptions
  ) => Promise<RyosDesktopNotificationResult>;
}

declare global {
  interface Window {
    ryosDesktop?: RyosDesktopApi;
  }
}

export {};
