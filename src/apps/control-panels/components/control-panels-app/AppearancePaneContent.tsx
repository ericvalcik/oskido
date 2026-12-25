import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AquaMaterial } from "@/themes";
import { getAccentOptions, type AccentId } from "@/themes/accents";
import type { DarkModePreference } from "@/stores/useThemeStore";
import { ControlPanelsPrefFormRow } from "./ControlPanelsPrefFormRow";
import { AccentSwatch } from "./AccentSwatch";
import { AppearanceThemePreview } from "./AppearanceThemePreview";

export type AppearancePaneContentProps = {
  t: (key: string, opts?: Record<string, unknown>) => string;
  aquaMaterial: AquaMaterial;
  setAquaMaterial: (material: AquaMaterial) => void;
  darkModePreference: DarkModePreference;
  setDarkMode: (preference: DarkModePreference) => void;
  accent: AccentId;
  setAccent: (accent: AccentId) => void;
  wallpaperAccentColor: string | null;
};

export function AppearancePaneContent({
  t,
  aquaMaterial,
  setAquaMaterial,
  darkModePreference,
  setDarkMode,
  accent,
  setAccent,
  wallpaperAccentColor,
}: AppearancePaneContentProps) {
  const materialLabels: Record<AquaMaterial, string> = {
    classic: t("apps.control-panels.themeNames.aqua"),
    glass: t("apps.control-panels.themeNames.aquaGlass"),
  };
  const accentOptions = getAccentOptions(wallpaperAccentColor);
  const selectedSwatch = (
    accentOptions.find((option) => option.id === accent) ?? accentOptions[0]
  ).swatch;

  return (
    <div className="control-panels-pref-form space-y-0 h-full overflow-y-auto">
      <div className="control-panels-pref-form-section">
        <ControlPanelsPrefFormRow
          label={t("apps.control-panels.theme")}
          description={t("apps.control-panels.themeDescription")}
        >
          <Select
            value={aquaMaterial}
            onValueChange={(value) => setAquaMaterial(value as AquaMaterial)}
          >
            <SelectTrigger className="w-[140px] flex-shrink-0">
              <SelectValue placeholder={t("apps.control-panels.select")}>
                {materialLabels[aquaMaterial]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="classic">{materialLabels.classic}</SelectItem>
              <SelectItem value="glass">{materialLabels.glass}</SelectItem>
            </SelectContent>
          </Select>
        </ControlPanelsPrefFormRow>

        <ControlPanelsPrefFormRow
          label={t("apps.control-panels.darkMode")}
          description={t("apps.control-panels.darkModeDescription")}
        >
          <Select
            value={darkModePreference}
            onValueChange={(value) =>
              setDarkMode(value as DarkModePreference)
            }
          >
            <SelectTrigger className="w-[140px] flex-shrink-0">
              <SelectValue placeholder={t("apps.control-panels.select")}>
                {darkModePreference === "system"
                  ? t("apps.control-panels.darkModeSystem")
                  : darkModePreference === "dark"
                    ? t("apps.control-panels.darkModeDark")
                    : t("apps.control-panels.darkModeLight")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">
                {t("apps.control-panels.darkModeSystem")}
              </SelectItem>
              <SelectItem value="light">
                {t("apps.control-panels.darkModeLight")}
              </SelectItem>
              <SelectItem value="dark">
                {t("apps.control-panels.darkModeDark")}
              </SelectItem>
            </SelectContent>
          </Select>
        </ControlPanelsPrefFormRow>

        <ControlPanelsPrefFormRow
          label={t("apps.control-panels.accent")}
          description={t("apps.control-panels.accentDescription")}
        >
          <Select
            value={accent}
            onValueChange={(value) => setAccent(value as AccentId)}
          >
            <SelectTrigger className="w-[140px] flex-shrink-0">
              <SelectValue placeholder={t("apps.control-panels.select")}>
                <span className="flex items-center gap-2 min-w-0">
                  <AccentSwatch color={selectedSwatch} />
                  <span className="truncate">
                    {t(`apps.control-panels.accentColors.${accent}`)}
                  </span>
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {accentOptions.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  <span className="flex items-center gap-2">
                    <AccentSwatch color={option.swatch} />
                    <span>
                      {t(`apps.control-panels.accentColors.${option.id}`)}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ControlPanelsPrefFormRow>

        <AppearanceThemePreview
          t={t}
          aquaMaterial={aquaMaterial}
          darkModePreference={darkModePreference}
          accent={accent}
          wallpaperAccentColor={wallpaperAccentColor}
        />
      </div>
    </div>
  );
}
