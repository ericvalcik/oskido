import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { AppId } from "@/utils/i18n";

const HELP_KEYS: Record<AppId, string[]> = {
  finder: [
    "browseNavigate",
    "fileManagement",
    "quickAccess",
    "importFiles",
    "trashUndo",
  ],
  "control-panels": ["appearance", "sounds", "backupRestore"],
  "image-viewer": ["openImage", "zoom", "pan"],
};

/**
 * Hook to get translated help items for an app
 * Merges translated text with original icons
 */
export function useTranslatedHelpItems<TIcon extends ReactNode = string>(
  appId: AppId,
  originalHelpItems: Array<{ icon: TIcon; title: string; description: string }>
) {
  const { t } = useTranslation();

  return useMemo(() => {
    const keys = HELP_KEYS[appId] || [];
    return originalHelpItems.map((item, index) => {
      const key = keys[index];
      if (!key) return item; // Fallback to original if no key

      const titleKey = `apps.${appId}.help.${key}.title`;
      const descKey = `apps.${appId}.help.${key}.description`;

      return {
        icon: item.icon, // Keep original icon
        title: t(titleKey, { defaultValue: item.title }),
        description: t(descKey, { defaultValue: item.description }),
      };
    });
  }, [appId, originalHelpItems, t]);
}

