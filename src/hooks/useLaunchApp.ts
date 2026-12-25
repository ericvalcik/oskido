import { debug } from "@/utils/debug";
import { useCallback } from "react";
import { useAppStore, LaunchOriginRect } from "@/stores/useAppStore";
import { AppId } from "@/config/appRegistry";

// Export the interface
export interface LaunchAppOptions {
  initialPath?: string;
  initialData?: unknown; // Add initialData field
  multiWindow?: boolean; // Add multiWindow flag
  launchOrigin?: LaunchOriginRect; // Position of icon that launched the app
}

export const useLaunchApp = () => {
  const launchAppInstance = useAppStore((state) => state.launchApp);
  const bringInstanceToForeground = useAppStore(
    (state) => state.bringInstanceToForeground
  );
  const restoreInstance = useAppStore((state) => state.restoreInstance);

  const launchApp = useCallback(
    (appId: AppId, options?: LaunchAppOptions) => {
      debug(`[useLaunchApp] Launch event received for ${appId}`, options);
      const { instances } = useAppStore.getState();

      // Convert initialPath to proper initialData for Finder
      let initialData = options?.initialData;
      if (appId === "finder" && options?.initialPath && !initialData) {
        initialData = { path: options.initialPath };
      }

      // Focus the window already showing this image instead of opening another
      if (appId === "image-viewer") {
        const path = (initialData as { path?: string } | undefined)?.path;
        const existing = Object.values(instances).find(
          (inst) =>
            inst.appId === "image-viewer" &&
            inst.isOpen &&
            (inst.initialData as { path?: string } | undefined)?.path === path
        );
        if (existing) {
          if (existing.isMinimized) restoreInstance(existing.instanceId);
          bringInstanceToForeground(existing.instanceId);
          return existing.instanceId;
        }
      }

      const instanceId = launchAppInstance(
        appId,
        initialData,
        undefined,
        options?.multiWindow,
        options?.launchOrigin
      );
      debug(
        `[useLaunchApp] Created instance ${instanceId} for app ${appId}`
      );

      return instanceId;
    },
    [
      bringInstanceToForeground,
      launchAppInstance,
      restoreInstance,
    ]
  );

  return launchApp;
};
