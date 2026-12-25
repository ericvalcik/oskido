import { useIsMobile } from "@/hooks/useIsMobile";
import { useMediaQuery } from "@/hooks/useMediaQuery";

/**
 * True on phones, tablets and small windows. There a hidden Dock is revealed by
 * swiping up: a hover zone at the bottom edge would catch taps meant for windows.
 */
export function useIsTouchFirst(): boolean {
  const isMobile = useIsMobile();
  const hasCoarsePointer = useMediaQuery("(pointer: coarse)");
  const isNarrow = useMediaQuery("(max-width: 767px)");
  const isShort = useMediaQuery("(max-height: 520px)");

  return isMobile || hasCoarsePointer || isNarrow || isShort;
}
