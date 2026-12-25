import type { RefObject } from "react";
import type { ReactNode } from "react";
import type { LanguageCode } from "@/stores/useLanguageStore";
import type { DarkModePreference } from "@/stores/useThemeStore";
import type { AquaMaterial } from "@/themes";
import type { AccentId } from "@/themes/accents";
import {
  type ControlPanelPaneId,
} from "./controlPanelsCategories";
import { AppearancePaneContent } from "./AppearancePaneContent";
import { DesktopScreenSaverPaneContent } from "./DesktopScreenSaverPaneContent";
import { InternationalPaneContent } from "./InternationalPaneContent";
import { SoundPaneContent } from "./SoundPaneContent";
import { DisplaysPaneContent } from "./DisplaysPaneContent";
import { SharingPaneContent } from "./SharingPaneContent";

export type ControlPanelsMacPaneRendererProps = {
  paneId: ControlPanelPaneId;
  t: (key: string, opts?: Record<string, unknown>) => string;
  aquaMaterial: AquaMaterial;
  setAquaMaterial: (material: AquaMaterial) => void;
  darkModePreference: DarkModePreference;
  setDarkMode: (preference: DarkModePreference) => void;
  accent: AccentId;
  setAccent: (accent: AccentId) => void;
  wallpaperAccentColor: string | null;
  currentLanguage: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  uiSoundsEnabled: boolean;
  handleUISoundsChange: (enabled: boolean) => void;
  masterVolume: number;
  setMasterVolume: (volume: number) => void;
  setPrevMasterVolume: (volume: number) => void;
  handleMasterMuteToggle: () => void;
  uiVolume: number;
  setUiVolume: (volume: number) => void;
  setPrevUiVolume: (volume: number) => void;
  handleUiMuteToggle: () => void;
  handleBackup: () => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  handleRestore: (event: React.ChangeEvent<HTMLInputElement>) => void;
  handleResetAll: () => void;
  setIsConfirmFormatOpen: (open: boolean) => void;
};

export function ControlPanelsMacPaneRenderer(
  props: ControlPanelsMacPaneRendererProps
): ReactNode {
  const { paneId, t } = props;

  switch (paneId) {
    case "appearance":
      return (
        <AppearancePaneContent
          t={t}
          aquaMaterial={props.aquaMaterial}
          setAquaMaterial={props.setAquaMaterial}
          darkModePreference={props.darkModePreference}
          setDarkMode={props.setDarkMode}
          accent={props.accent}
          setAccent={props.setAccent}
          wallpaperAccentColor={props.wallpaperAccentColor}
        />
      );
    case "desktop-screen-saver":
      return <DesktopScreenSaverPaneContent t={t} />;
    case "international":
      return (
        <InternationalPaneContent
          t={t}
          currentLanguage={props.currentLanguage}
          setLanguage={props.setLanguage}
        />
      );
    case "sound":
      return (
        <SoundPaneContent
          t={t}
          uiSoundsEnabled={props.uiSoundsEnabled}
          handleUISoundsChange={props.handleUISoundsChange}
          masterVolume={props.masterVolume}
          setMasterVolume={props.setMasterVolume}
          setPrevMasterVolume={props.setPrevMasterVolume}
          handleMasterMuteToggle={props.handleMasterMuteToggle}
          uiVolume={props.uiVolume}
          setUiVolume={props.setUiVolume}
          setPrevUiVolume={props.setPrevUiVolume}
          handleUiMuteToggle={props.handleUiMuteToggle}
        />
      );
    case "displays":
      return (
        <DisplaysPaneContent
          t={t}
        />
      );
    case "sharing":
      return (
        <SharingPaneContent
          t={t}
          handleBackup={props.handleBackup}
          fileInputRef={props.fileInputRef}
          handleRestore={props.handleRestore}
          handleResetAll={props.handleResetAll}
          setIsConfirmFormatOpen={props.setIsConfirmFormatOpen}
        />
      );
    default:
      return null;
  }
}
