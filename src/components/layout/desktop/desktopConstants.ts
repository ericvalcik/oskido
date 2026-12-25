import type { AppId } from "@/config/appRegistry";

export const DEFAULT_SHORTCUT_ORDER: AppId[] = ["finder", "image-viewer", "control-panels"];

export const getDesktopAppItemId = (appId: string) => `app:${appId}`;
export const getDesktopShortcutItemId = (path: string) => `shortcut:${path}`;
