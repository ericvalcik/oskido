import { toast } from "sonner";
import type { AppId } from "@/config/appRegistryData";
import type { LaunchOriginRect } from "@/stores/useAppStore";
import i18n from "@/lib/i18n";
import { isImageFile } from "@/utils/indexedDBOperations";

type LaunchApp = (
  appId: AppId,
  options?: { initialData?: unknown; launchOrigin?: LaunchOriginRect }
) => unknown;

/** Launch the app that handles a (non-directory, non-alias) file. */
export function openVfsFile(
  file: { path: string; name: string; type?: string; appId?: string },
  launchApp: LaunchApp,
  launchOrigin?: LaunchOriginRect
): void {
  if (file.path.startsWith("/Applications/") && file.appId) {
    launchApp(file.appId as AppId, { launchOrigin });
    return;
  }

  if (isImageFile(file)) {
    launchApp("image-viewer", {
      initialData: { path: file.path },
      launchOrigin,
    });
    return;
  }

  toast.error(i18n.t("apps.finder.messages.noAppToOpen", { name: file.name }));
}
