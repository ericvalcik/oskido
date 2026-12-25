import type { AppId } from "@/config/appRegistry";
import type { LaunchOriginRect } from "@/stores/useAppStore";
import type { FileSystemItem } from "@/stores/useFilesStore";
import { openVfsFile } from "@/utils/openVfsFile";

export function openDesktopAlias(
  shortcut: FileSystemItem,
  options: {
    toggleApp: (
      appId: AppId,
      initialData?: unknown,
      launchOrigin?: LaunchOriginRect
    ) => void;
    launchApp: (
      appId: AppId,
      options?: {
        initialData?: unknown;
        initialPath?: string;
        launchOrigin?: LaunchOriginRect;
      }
    ) => void;
    getItem: (path: string) => FileSystemItem | undefined;
    launchOrigin?: LaunchOriginRect;
  }
): void {
  const { toggleApp, launchApp, getItem, launchOrigin } = options;
  if (!shortcut.aliasTarget || !shortcut.aliasType) return;

  if (shortcut.aliasType === "app") {
    const appId = shortcut.aliasTarget as AppId;
    toggleApp(appId, undefined, launchOrigin);
    return;
  }

  const targetPath = shortcut.aliasTarget;
  const targetFile = getItem(targetPath);

  if (!targetFile) {
    console.warn(`[Desktop] Target file not found: ${targetPath}`);
    return;
  }

  if (targetFile.isDirectory) {
    launchApp("finder", { initialPath: targetPath, launchOrigin });
    return;
  }

  openVfsFile(targetFile, launchApp, launchOrigin);
}
