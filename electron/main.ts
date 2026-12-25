import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Notification,
  session,
  type IpcMainInvokeEvent,
  type WebContents,
} from "electron";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  BUNDLED_APP_URL,
  handleAppProtocol,
  isBundledAppUrl,
  registerAppScheme,
} from "./appProtocol";
import { openExternalUrl } from "./externalLinks";
import { APP_COPYRIGHT, APP_DISPLAY_NAME, APP_ID, APP_REPO_URL } from "./identity";
import { buildApplicationMenu } from "./menu";

/**
 * Vite dev server URL, set by `electron:dev`. Installed builds ignore it, so an
 * environment variable can never point them at another site.
 */
const DEV_SERVER_URL = app.isPackaged
  ? undefined
  : process.env.RYOS_ELECTRON_URL?.trim() || undefined;
const APP_URL = DEV_SERVER_URL ?? BUNDLED_APP_URL;

let mainWindow: BrowserWindow | null = null;
type ActiveNativeNotification = InstanceType<typeof Notification>;
const activeNativeNotifications = new Set<ActiveNativeNotification>();

app.setName(APP_DISPLAY_NAME);
// Own data folder, separate from an installed ryOS. `--user-data-dir` still wins.
if (!app.commandLine.hasSwitch("user-data-dir")) {
  app.setPath("userData", path.join(app.getPath("appData"), APP_DISPLAY_NAME));
}
// One process per data folder: a second one could not open the locked storage
// and would show an empty desktop that saves nothing. The lock follows userData.
const isFirstInstance = app.requestSingleInstanceLock();
if (!isFirstInstance) {
  app.quit();
}
registerAppScheme();
// Stop Chromium's component updater from contacting Google.
app.commandLine.appendSwitch("disable-component-update");
if (process.platform === "win32") {
  app.setAppUserModelId(APP_ID);
}

type NativeFileFilter = {
  name: string;
  extensions: string[];
};

type NativeSaveFileOptions = {
  title?: string;
  defaultPath?: string;
  filters?: NativeFileFilter[];
  data: ArrayBuffer | ArrayBufferView;
};

type NativeNotificationOptions = {
  title?: string;
  body?: string;
};

/** Copying share links, and fullscreen mode. Nothing else is needed. */
const ALLOWED_WEB_PERMISSIONS = new Set([
  "clipboard-sanitized-write",
  "fullscreen",
]);

function isAppUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return DEV_SERVER_URL
      ? parsed.origin === new URL(DEV_SERVER_URL).origin
      : isBundledAppUrl(parsed);
  } catch {
    return false;
  }
}

/** Only the app's own top-level page may use the preload bridge. */
function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame;
  return frame !== null && frame.parent === null && isAppUrl(frame.url);
}

function sanitizeNotificationText(
  value: unknown,
  maxLength: number
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = value
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return undefined;
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}

function sanitizeNotificationOptions(
  options: NativeNotificationOptions
): Electron.NotificationConstructorOptions | null {
  const title = sanitizeNotificationText(options?.title, 120);
  if (!title) {
    return null;
  }

  return {
    title,
    body: sanitizeNotificationText(options?.body, 240),
  };
}

function canShowNativeNotifications(): boolean {
  return (
    typeof Notification.isSupported === "function" &&
    Notification.isSupported()
  );
}

function isMainWindowForeground(): boolean {
  const win = mainWindow;
  if (!win || win.isDestroyed() || win.isMinimized() || !win.isVisible()) {
    return false;
  }

  return win.isFocused();
}

function focusMainWindow(): void {
  const win = mainWindow;
  if (!win || win.isDestroyed()) {
    return;
  }

  if (win.isMinimized()) {
    win.restore();
  }
  if (!win.isVisible()) {
    win.show();
  }

  app.focus();
  win.focus();
}

function showRetainedNativeNotification(
  options: Electron.NotificationConstructorOptions
): boolean {
  const notification = new Notification(options);
  activeNativeNotifications.add(notification);

  const releaseNotification = () => {
    activeNativeNotifications.delete(notification);
  };

  notification.once("click", () => {
    focusMainWindow();
    releaseNotification();
  });
  notification.once("close", releaseNotification);
  notification.once("failed", releaseNotification);

  try {
    notification.show();
    return true;
  } catch (error) {
    releaseNotification();
    throw error;
  }
}

function sanitizeDialogFilters(filters: unknown): NativeFileFilter[] | undefined {
  if (!Array.isArray(filters)) {
    return undefined;
  }

  const sanitized = filters
    .map((filter) => {
      if (!filter || typeof filter !== "object") {
        return null;
      }

      const { name, extensions } = filter as Partial<NativeFileFilter>;
      if (typeof name !== "string" || !Array.isArray(extensions)) {
        return null;
      }

      const safeExtensions = extensions
        .filter((extension): extension is string => typeof extension === "string")
        .map((extension) => extension.replace(/^\./, "").trim())
        .filter((extension) => /^[a-z0-9*]+$/i.test(extension));

      if (!name.trim() || safeExtensions.length === 0) {
        return null;
      }

      return {
        name: name.trim(),
        extensions: safeExtensions,
      };
    })
    .filter((filter): filter is NativeFileFilter => filter !== null);

  return sanitized.length > 0 ? sanitized : undefined;
}

function sanitizeDefaultPath(defaultPath: unknown): string | undefined {
  if (typeof defaultPath !== "string") {
    return undefined;
  }

  const filename = path.basename(defaultPath.trim());
  return filename || undefined;
}

function bufferFromIpcData(data: unknown): Buffer {
  if (data instanceof ArrayBuffer) {
    return Buffer.from(data);
  }
  if (ArrayBuffer.isView(data)) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
  throw new Error("Invalid file payload");
}

/**
 * Keep every page on the app's own origin. Web and mail links open in the
 * system browser; nothing opens a second Electron window.
 */
function applyNavigationPolicy(contents: WebContents): void {
  contents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: "deny" };
  });

  contents.on("will-navigate", (event) => {
    if (!isAppUrl(event.url)) {
      event.preventDefault();
      openExternalUrl(event.url);
    }
  });

  contents.on("will-redirect", (event) => {
    if (!isAppUrl(event.url)) {
      event.preventDefault();
    }
  });

  contents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });
}

function sendFullscreenState(win: BrowserWindow): void {
  win.webContents.send("ryos-desktop:fullscreen-changed", win.isFullScreen());
}

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === "darwin";

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: "",
    show: false,
    ...(isMac
      ? {
          titleBarStyle: "hiddenInset" as const,
          trafficLightPosition: { x: 12, y: 10 },
        }
      : { frame: false }),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Chromium downloads spelling dictionaries on Windows and Linux.
      spellcheck: false,
    },
  });

  win.once("ready-to-show", () => {
    win.show();
  });

  void win.loadURL(APP_URL);

  win.on("enter-full-screen", () => sendFullscreenState(win));
  win.on("leave-full-screen", () => sendFullscreenState(win));
  win.on("resize", () => sendFullscreenState(win));
  win.on("closed", () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  mainWindow = win;
  return win;
}

function registerIpcHandlers(): void {
  ipcMain.handle("ryos-desktop:should-show-native-notification", (event) => {
    return (
      isTrustedSender(event) &&
      canShowNativeNotifications() &&
      !isMainWindowForeground()
    );
  });

  ipcMain.handle(
    "ryos-desktop:show-notification",
    (event, options: NativeNotificationOptions = {}) => {
      if (!isTrustedSender(event)) {
        return { shown: false, reason: "untrusted" };
      }
      if (
        typeof Notification.isSupported !== "function" ||
        !Notification.isSupported()
      ) {
        return { shown: false, reason: "unsupported" };
      }

      const notificationOptions = sanitizeNotificationOptions(options);
      if (!notificationOptions) {
        return { shown: false, reason: "invalid-payload" };
      }
      if (isMainWindowForeground()) {
        return { shown: false, reason: "foreground" };
      }

      showRetainedNativeNotification(notificationOptions);

      return { shown: true };
    }
  );

  ipcMain.handle("ryos-desktop:is-fullscreen", () => {
    return mainWindow?.isFullScreen() ?? false;
  });

  ipcMain.handle("ryos-desktop:toggle-maximize", () => {
    const win = mainWindow;
    if (!win) {
      return;
    }
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });

  ipcMain.handle(
    "ryos-desktop:save-file",
    async (event, options: NativeSaveFileOptions) => {
      if (!isTrustedSender(event)) {
        return { canceled: true };
      }

      const data = bufferFromIpcData(options?.data);
      const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
      const saveOptions = {
        title: typeof options.title === "string" ? options.title : undefined,
        defaultPath: sanitizeDefaultPath(options?.defaultPath),
        filters: sanitizeDialogFilters(options?.filters),
      } satisfies Electron.SaveDialogOptions;
      const result = win
        ? await dialog.showSaveDialog(win, saveOptions)
        : await dialog.showSaveDialog(saveOptions);

      if (result.canceled || !result.filePath) {
        return { canceled: true };
      }

      await fs.writeFile(result.filePath, data);
      return { canceled: false, filePath: result.filePath };
    }
  );
}

function configureAppMetadata(): void {
  app.setName(APP_DISPLAY_NAME);
  app.setAboutPanelOptions({
    applicationName: APP_DISPLAY_NAME,
    applicationVersion: app.getVersion(),
    copyright: APP_COPYRIGHT,
    credits: "Ryo Lu",
    authors: ["Ryo Lu"],
    website: APP_REPO_URL,
  });
}

app.on("second-instance", () => {
  if (mainWindow) {
    focusMainWindow();
  } else if (app.isReady()) {
    createMainWindow();
  }
});

app.on("web-contents-created", (_event, contents) => {
  applyNavigationPolicy(contents);
});

app.whenReady().then(() => {
  if (!isFirstInstance) {
    return;
  }

  configureAppMetadata();

  handleAppProtocol(
    session.defaultSession,
    path.join(app.getAppPath(), "dist")
  );
  registerIpcHandlers();

  session.defaultSession.setPermissionRequestHandler(
    (_webContents, permission, callback, details) => {
      callback(
        details.isMainFrame &&
          isAppUrl(details.requestingUrl) &&
          ALLOWED_WEB_PERMISSIONS.has(permission)
      );
    }
  );

  session.defaultSession.setPermissionCheckHandler(
    (_webContents, permission, requestingOrigin, details) =>
      details.isMainFrame &&
      isAppUrl(requestingOrigin) &&
      ALLOWED_WEB_PERMISSIONS.has(permission)
  );

  createMainWindow();

  buildApplicationMenu();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
