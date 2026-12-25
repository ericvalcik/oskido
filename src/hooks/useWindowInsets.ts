import { useCallback } from "react";
import { useDockStore } from "@/stores/useDockStore";
import { BASE_DOCK_HEIGHT, MENU_BAR_HEIGHT } from "@/themes";
import { useThemeFlags } from "./useThemeFlags";
import { isDesktop } from "@/utils/platform";

export interface WindowInsets {
  menuBarHeight: number;
  safeAreaBottom: number;
  topInset: number;
  bottomInset: number;
  dockHeight: number;
}

/**
 * Hook that computes window insets based on the platform and dock.
 * Centralizes the logic for calculating menu bar and dock heights
 * and safe areas for window positioning/sizing.
 */
export function useWindowInsets() {
  const { isAquaGlass } = useThemeFlags();
  const dockScale = useDockStore((state) => state.scale);
  const dockHiding = useDockStore((state) => state.hiding);

  const getSafeAreaBottomInset = useCallback(() => {
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    // Get the env(safe-area-inset-bottom) value or fallback to 0
    const safeAreaInset = parseInt(
      getComputedStyle(document.documentElement).getPropertyValue(
        "--sat-safe-area-bottom"
      )
    );
    // On iPadOS, the home indicator height is typically 20px
    return !isNaN(safeAreaInset) ? safeAreaInset : isMobile ? 20 : 0;
  }, []);

  const computeInsets = useCallback((): WindowInsets => {
    const safeAreaBottom = getSafeAreaBottomInset();
    // The desktop shell's menu bar is taller, to line up with the window controls.
    const menuBarHeight = isDesktop() ? 32 : MENU_BAR_HEIGHT;

    // Use scaled dock height for accurate constraints (0 if dock hiding is enabled)
    let dockHeight = dockHiding ? 0 : Math.round(BASE_DOCK_HEIGHT * dockScale);

    // The Aqua glass dock is taller than the classic dock (8px vertical padding
    // per side vs 4px, see MacDock.tsx) and is lifted 6px off the screen edge
    // (margin-bottom in aqua-glass.css). Reserve that extra space so maximized
    // / resized windows don't overlap the glass dock.
    if (dockHeight > 0 && isAquaGlass) {
      const GLASS_DOCK_LIFT = 6;
      const glassExtraBarHeight =
        (Math.round(8 * dockScale) - Math.round(4 * dockScale)) * 2;
      dockHeight += glassExtraBarHeight + GLASS_DOCK_LIFT;
    }

    const topInset = menuBarHeight;
    // bottomInset includes dock for resize/maximize constraints
    const bottomInset = dockHeight + safeAreaBottom;

    return {
      menuBarHeight,
      safeAreaBottom,
      topInset,
      bottomInset,
      dockHeight,
    };
  }, [
    isAquaGlass,
    getSafeAreaBottomInset,
    dockScale,
    dockHiding,
  ]);

  return {
    computeInsets,
    getSafeAreaBottomInset,
  };
}
