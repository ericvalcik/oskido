import React from "react";
import { AppWindowShell } from "@/components/shared/AppWindowShell";
import { ControlPanelsMenuBar } from "../ControlPanelsMenuBar";
import { AppProps, ControlPanelsInitialData } from "@/apps/base/types";
import { useControlPanelsLogic } from "../../hooks/useControlPanelsLogic";
import { ControlPanelsDialogs } from "./ControlPanelsDialogs";
import { ControlPanelsMacLayout } from "./ControlPanelsMacLayout";
import { ControlPanelsMacPaneRenderer } from "./ControlPanelsMacPaneRenderer";
import {
  getControlPanelsMacWindowTitle,
  normalizeControlPanelPaneId,
  type ControlPanelMacNavigationEntry,
  type ControlPanelPaneId,
} from "./controlPanelsCategories";

export function ControlPanelsAppComponent({
  isWindowOpen,
  onClose,
  isForeground,
  skipInitialSound,
  initialData,
  instanceId,
  onNavigateNext,
  onNavigatePrevious,
}: AppProps<ControlPanelsInitialData>) {
  const logic = useControlPanelsLogic();
  const {
    t,
    translatedHelpItems,
    windowTitle,
    isConfirmResetOpen,
    setIsConfirmResetOpen,
    isConfirmFormatOpen,
    setIsConfirmFormatOpen,
    fileInputRef,
    handleRestore,
    handleBackup,
    handleResetAll,
    handleConfirmReset,
    handleConfirmFormat,
    aquaMaterial,
    setAquaMaterial,
    darkModePreference,
    setDarkMode,
    accent,
    setAccent,
    wallpaperAccentColor,
    currentLanguage,
    setLanguage,
    uiSoundsEnabled,
    handleUISoundsChange,
    masterVolume,
    setMasterVolume,
    setPrevMasterVolume,
    handleMasterMuteToggle,
    uiVolume,
    setUiVolume,
    setPrevUiVolume,
    handleUiMuteToggle,
  } = logic;
  const [isHelpDialogOpen, setIsHelpDialogOpen] = React.useState(false);
  const [currentEntry, setCurrentEntry] =
    React.useState<ControlPanelMacNavigationEntry>(() =>
      normalizeControlPanelPaneId(initialData?.defaultTab) ?? "home"
    );
  // The window title reflects the active pane (Show All falls back to the
  // default title).
  const effectiveWindowTitle = React.useMemo(
    () => getControlPanelsMacWindowTitle(currentEntry, t, windowTitle),
    [currentEntry, t, windowTitle]
  );
  const renderMacPane = (paneId: ControlPanelPaneId) => (
    <ControlPanelsMacPaneRenderer
      paneId={paneId}
      t={t}
      setIsConfirmFormatOpen={setIsConfirmFormatOpen}
      fileInputRef={fileInputRef}
      handleRestore={handleRestore}
      handleBackup={handleBackup}
      handleResetAll={handleResetAll}
      aquaMaterial={aquaMaterial}
      setAquaMaterial={setAquaMaterial}
      darkModePreference={darkModePreference}
      setDarkMode={setDarkMode}
      accent={accent}
      setAccent={setAccent}
      wallpaperAccentColor={wallpaperAccentColor}
      currentLanguage={currentLanguage}
      setLanguage={setLanguage}
      uiSoundsEnabled={uiSoundsEnabled}
      handleUISoundsChange={handleUISoundsChange}
      masterVolume={masterVolume}
      setMasterVolume={setMasterVolume}
      setPrevMasterVolume={setPrevMasterVolume}
      handleMasterMuteToggle={handleMasterMuteToggle}
      uiVolume={uiVolume}
      setUiVolume={setUiVolume}
      setPrevUiVolume={setPrevUiVolume}
      handleUiMuteToggle={handleUiMuteToggle}
    />
  );

  const menuBar = (
    <ControlPanelsMenuBar
      onClose={onClose}
      onShowHelp={() => setIsHelpDialogOpen(true)}
    />
  );

  return (
    <AppWindowShell
      isWindowOpen={isWindowOpen}
      isForeground={isForeground}
      menuBar={menuBar}
      windowFrameProps={{
        title: effectiveWindowTitle,
        onClose,
        isForeground,
        appId: "control-panels",
        skipInitialSound,
        instanceId,
        onNavigateNext,
        onNavigatePrevious,
        windowConstraints: { maxWidth: 440, minHeight: 200, maxHeight: 600 },
      }}
      trailing={
        <ControlPanelsDialogs
          t={t}
          translatedHelpItems={translatedHelpItems}
          isHelpDialogOpen={isHelpDialogOpen}
          setIsHelpDialogOpen={setIsHelpDialogOpen}
          isConfirmResetOpen={isConfirmResetOpen}
          setIsConfirmResetOpen={setIsConfirmResetOpen}
          handleConfirmReset={handleConfirmReset}
          isConfirmFormatOpen={isConfirmFormatOpen}
          setIsConfirmFormatOpen={setIsConfirmFormatOpen}
          handleConfirmFormat={handleConfirmFormat}
        />
      }
    >
      <div className="flex flex-col w-full h-full min-h-0">
        <ControlPanelsMacLayout
          t={t}
          instanceId={instanceId}
          initialData={initialData}
          onCurrentEntryChange={setCurrentEntry}
          renderPane={renderMacPane}
        />
      </div>
    </AppWindowShell>
  );
}
