import { useEffect, useState } from "react";
import { useWallpaper } from "@/hooks/useWallpaper";
import {
  getDayNightGradientCss,
  isDayNightGradientWallpaper,
} from "@/utils/dynamicWallpaper";

/** Recompute the day/night gradient roughly once a minute. */
const GRADIENT_REFRESH_MS = 60 * 1000;

function DayNightGradientLayer() {
  const [gradient, setGradient] = useState(() => getDayNightGradientCss());

  useEffect(() => {
    const update = () => setGradient(getDayNightGradientCss());
    update();
    const id = setInterval(update, GRADIENT_REFRESH_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <div
      className="absolute inset-0 w-full h-full z-[-10]"
      style={{
        backgroundImage: gradient,
        // Slow cross-fade between successive gradients so shifts feel ambient.
        transition: "background-image 3s linear",
      }}
    />
  );
}

/** Renders the wallpapers that can't be a single CSS background-image. */
export function DesktopDynamicWallpaper() {
  const { currentWallpaper } = useWallpaper();
  return isDayNightGradientWallpaper(currentWallpaper) ? (
    <DayNightGradientLayer />
  ) : null;
}
