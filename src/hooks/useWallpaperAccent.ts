import { useEffect } from "react";
import { useThemeStore } from "@/stores/useThemeStore";
import { useWallpaper } from "@/hooks/useWallpaper";
import { useCoverPaletteResult } from "@/hooks/useCoverPalette";
import {
  normalizeWallpaperAccentColor,
  resolveWallpaperAccentFromPalette,
} from "@/themes/wallpaperAccentColor";
import {
  getDayNightGradientColors,
  getSampleableWallpaperSource,
  isDayNightGradientWallpaper,
} from "@/utils/dynamicWallpaper";

// The gradient drifts with wall-clock time, so re-derive its accent on a slow
// interval to keep it tracking the day → night shift.
const GRADIENT_ACCENT_REFRESH_MS = 60 * 1000;

const rgbToHex = ([r, g, b]: [number, number, number]): string =>
  `#${[r, g, b]
    .map((c) =>
      Math.max(0, Math.min(255, Math.round(c)))
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`;

/**
 * Drives the `"wallpaper"` accent: when it is in use, derive a
 * representative color from the current wallpaper and feed it to the theme
 * store, which repaints the accent CSS vars.
 *
 * Image wallpapers sample a color from the picture; the day/night gradient uses
 * its live middle color. Load failures keep the classic look.
 */
export function useWallpaperAccent(): void {
  const isWallpaperAccent = useThemeStore((s) => s.accent === "wallpaper");
  const setWallpaperAccentColor = useThemeStore(
    (s) => s.setWallpaperAccentColor
  );
  const { currentWallpaper, wallpaperSource } = useWallpaper();

  const isGradient = isDayNightGradientWallpaper(currentWallpaper);
  // Dynamic descriptors (the gradient, or a shuffle that has not picked a photo
  // yet) and unresolved custom wallpapers have no image to sample.
  const sampleUrl = isWallpaperAccent
    ? getSampleableWallpaperSource(wallpaperSource)
    : null;

  const { palette, source, coverUrl } = useCoverPaletteResult(sampleUrl);

  useEffect(() => {
    if (!isWallpaperAccent || isGradient) return;
    // Only act on a palette actually extracted from an image.
    if (source !== "cover" || !coverUrl) return;
    setWallpaperAccentColor(resolveWallpaperAccentFromPalette(palette));
  }, [
    isWallpaperAccent,
    isGradient,
    source,
    coverUrl,
    palette,
    setWallpaperAccentColor,
  ]);

  // Day/night gradient: derive the accent from the live gradient's mid color
  // and refresh on an interval so it tracks the day → night transition.
  useEffect(() => {
    if (!isWallpaperAccent || !isGradient) return;

    const apply = () => {
      const [, mid] = getDayNightGradientColors(new Date());
      setWallpaperAccentColor(normalizeWallpaperAccentColor(rgbToHex(mid)));
    };

    apply();
    const id = window.setInterval(apply, GRADIENT_ACCENT_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [isWallpaperAccent, isGradient, setWallpaperAccentColor]);
}
