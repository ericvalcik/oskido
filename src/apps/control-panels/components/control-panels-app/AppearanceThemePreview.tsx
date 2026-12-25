import { useMemo, useSyncExternalStore, type CSSProperties } from "react";
import type { DarkModePreference } from "@/stores/useThemeStore";
import type { AquaMaterial } from "@/themes";
import { getAccentCssVars, type AccentId } from "@/themes/accents";
import { AppearanceMacosxPreviewScene } from "./AppearanceMacosxPreviewScene";

function subscribeSystemDark(onStoreChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getSystemDarkSnapshot() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getSystemDarkServerSnapshot() {
  return false;
}

function resolvePreviewDarkMode(
  darkModePreference: DarkModePreference,
  systemPrefersDark: boolean
): boolean {
  if (darkModePreference === "dark") return true;
  if (darkModePreference === "light") return false;
  return systemPrefersDark;
}

export type AppearanceThemePreviewProps = {
  t: (key: string, opts?: Record<string, unknown>) => string;
  aquaMaterial: AquaMaterial;
  darkModePreference: DarkModePreference;
  accent: AccentId;
  wallpaperAccentColor: string | null;
};

export function AppearanceThemePreview({
  t,
  aquaMaterial,
  darkModePreference,
  accent,
  wallpaperAccentColor,
}: AppearanceThemePreviewProps) {
  const systemPrefersDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    getSystemDarkServerSnapshot
  );

  const isPreviewDark = resolvePreviewDarkMode(
    darkModePreference,
    systemPrefersDark
  );

  const accentStyle = useMemo(
    () =>
      getAccentCssVars(
        accent,
        isPreviewDark,
        wallpaperAccentColor
      ) as CSSProperties,
    [accent, isPreviewDark, wallpaperAccentColor]
  );

  return (
    <div
      className="control-panels-pref-theme-preview"
      style={accentStyle}
      aria-label={t("apps.control-panels.themePreview")}
      aria-live="polite"
    >
      <AppearanceMacosxPreviewScene t={t} aquaMaterial={aquaMaterial} />
    </div>
  );
}
