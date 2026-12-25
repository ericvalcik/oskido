/**
 * Platform detection utilities
 */

/**
 * Check if the app is running in the Electron desktop shell.
 */
export function isDesktop(): boolean {
  return typeof window !== "undefined" && "ryosDesktop" in window;
}

/**
 * Check if the desktop shell is running on Windows.
 */
export function isDesktopWindows(): boolean {
  if (!isDesktop()) {
    return false;
  }

  return window.ryosDesktop?.platform === "win32";
}
