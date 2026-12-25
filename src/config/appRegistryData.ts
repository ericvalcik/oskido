/**
 * Lightweight app registry data - only IDs and names
 * This file can be imported without triggering heavy component loads
 * Used by stores that need basic app info during initialization
 */

export const appIds = [
  "finder",
  "control-panels",
  "image-viewer",
] as const;

export type AppId = (typeof appIds)[number];

/** Apps that can have several windows open at once. */
export const MULTI_WINDOW_APP_IDS: readonly AppId[] = ["finder", "image-viewer"];

/** Persisted / bookmarked IDs that were renamed in the registry */
const LEGACY_APP_ID_ALIASES: Record<string, AppId> = {
};

const APP_ID_SET = new Set<string>(appIds);

export function resolveAppId(id: string): AppId | undefined {
  const candidate = (LEGACY_APP_ID_ALIASES[id] ?? id) as AppId;
  return APP_ID_SET.has(candidate) ? candidate : undefined;
}

/** Minimal app data for stores that don't need full registry */
interface AppBasicInfo {
  id: AppId;
  name: string;
}

/** App ID to name mapping - matches appRegistry names exactly */
export const appNames: Record<AppId, string> = {
  "finder": "Finder",
  "control-panels": "Control Panels",
  "image-viewer": "Image Viewer",
};

/** Get list of apps with basic info for stores */
export function getAppBasicInfoList(): AppBasicInfo[] {
  return appIds.map(id => ({ id, name: appNames[id] }));
}
