import { AppManager } from "./apps/base/AppManager";
import { appRegistry } from "./config/appRegistry";
import { useEffect, useMemo, useState } from "react";
import { applyDisplayMode } from "./utils/displayMode";
import { Toaster } from "./components/ui/sonner";
import { useAppStoreShallow } from "@/stores/useAppStore";
import { useDisplaySettingsStoreShallow } from "@/stores/useDisplaySettingsStore";
import { BootScreen } from "./components/dialogs/BootScreen";
import { getNextBootMessage, clearNextBootMessage } from "./utils/bootMessage";
import { AnyApp } from "./apps/base/types";
import { useThemeFlags } from "./hooks/useThemeFlags";
import { useIsMobile } from "./hooks/useIsMobile";
import { useOffline } from "./hooks/useOffline";
import { ScreenSaverOverlay } from "./components/screensavers/ScreenSaverOverlay";
import { DesktopErrorBoundary } from "@/components/errors/ErrorBoundaries";
import { useFilesStore } from "@/stores/useFilesStore";
import { MENU_BAR_HEIGHT } from "@/themes";
import { WallpaperAccentRunner } from "@/hooks/WallpaperAccentRunner";
import { DesktopCornerMask } from "@/components/layout/desktop/DesktopCornerMask";
import { installNativeToastNotifications } from "@/utils/nativeToastNotifications";
import { blockStrayFileDrops } from "@/utils/strayFileDrops";

// Convert registry to array
const apps = Object.values(appRegistry) as AnyApp[];

installNativeToastNotifications();

export function App() {
  const { isFirstBoot, setHasBooted } = useAppStoreShallow(
    (state) => ({
      isFirstBoot: state.isFirstBoot,
      setHasBooted: state.setHasBooted,
    })
  );
  const displayMode = useDisplaySettingsStoreShallow((state) => state.displayMode);
  const { isAquaGlass } = useThemeFlags();
  const isMobile = useIsMobile();
  // Initialize offline detection
  useOffline();

  // Determine toast position and offset based on material and device
  const toastConfig = useMemo(() => {
    // The Aqua glass dock sits a bit higher than the classic dock (6px lift +
    // 8px taller bar = 70px tall), so add a little extra clearance to clear it.
    const dockHeight = isAquaGlass ? 70 : 56;

    // Mobile: always show at bottom-center with dock and safe area clearance
    if (isMobile) {
      // Tighten the gap above the (taller) glass dock so toasts don't float too high.
      const gap = isAquaGlass ? 12 : 16;
      const bottomOffset = dockHeight + gap;
      return {
        position: "bottom-center" as const,
        offset: `calc(env(safe-area-inset-bottom, 0px) + ${bottomOffset}px)`,
      };
    }

    // Desktop: top-right with menubar clearance
    return {
      position: "top-right" as const,
      offset: `${MENU_BAR_HEIGHT + 12}px`,
    };
  }, [isAquaGlass, isMobile]);

  const [bootScreenMessage, setBootScreenMessage] = useState<string | null>(null);

  useEffect(() => {
    applyDisplayMode(displayMode);
  }, [displayMode]);

  useEffect(blockStrayFileDrops, []);

  useEffect(() => {
    Promise.resolve(
      useFilesStore.getState().syncRootDirectoriesFromDefaults()
    ).catch((err) => {
      console.error("Root directory sync failed on app mount", err);
    });
  }, []);

  useEffect(() => {
    // Only show boot screen for system operations (reset/restore/format)
    setBootScreenMessage(getNextBootMessage());

    // Set first boot flag without showing boot screen
    if (isFirstBoot) {
      setHasBooted();
    }
  }, [isFirstBoot, setHasBooted]);

  if (bootScreenMessage) {
    return (
      <>
        <BootScreen
          isOpen={true}
          onOpenChange={() => {}}
          title={bootScreenMessage}
          onBootComplete={() => {
            clearNextBootMessage();
            setBootScreenMessage(null);
          }}
        />
        <DesktopCornerMask />
      </>
    );
  }

  return (
    <>
      <DesktopErrorBoundary>
        <AppManager apps={apps} />
      </DesktopErrorBoundary>
      <Toaster position={toastConfig.position} offset={toastConfig.offset} />
      <WallpaperAccentRunner />
      <ScreenSaverOverlay />
    </>
  );
}
