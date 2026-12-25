import { isDesktop } from "@/utils/platform";

/**
 * Whether this build has a link other people can open. The desktop app serves
 * itself from an address that only exists inside the app.
 */
export function canShareApps(): boolean {
  return !isDesktop();
}

/**
 * Generates a shareable URL for a specific app.
 * @param appId The ID of the app (e.g., 'finder').
 * @returns The full shareable URL (e.g., 'https://hostname.com/finder').
 */
export function generateAppShareUrl(appId: string): string {
  return `${window.location.origin}/${appId}`;
}
