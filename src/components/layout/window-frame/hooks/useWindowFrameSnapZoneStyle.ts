import { useMemo } from "react";
import type { WindowInsets } from "@/hooks/useWindowInsets";

/** Where the highlighted half of the screen goes while a window is dragged to an edge. */
export function useWindowFrameSnapZoneStyle(
  snapZone: "left" | "right" | null,
  computeWindowInsets: () => WindowInsets
) {
  return useMemo(() => {
    if (!snapZone) return null;
    const { topInset, bottomInset } = computeWindowInsets();
    const height = window.innerHeight - topInset - bottomInset;
    const width = Math.floor(window.innerWidth / 2);
    return {
      top: topInset,
      height,
      width,
      left: snapZone === "left" ? 0 : width,
    };
  }, [snapZone, computeWindowInsets]);
}
