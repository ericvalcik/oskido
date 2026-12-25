import { useMemo, useRef, useState, type CSSProperties } from "react";
import { TrafficLightButton } from "@/components/shared/TrafficLightButton";
import { useResizeObserverWithRef } from "@/hooks/useResizeObserver";
import { useWallpaper } from "@/hooks/useWallpaper";
import { INDEXEDDB_PREFIX } from "@/stores/useDisplaySettingsStore";
import {
  getDayNightGradientCss,
  isDayNightGradientWallpaper,
  isDynamicWallpaper,
} from "@/utils/dynamicWallpaper";
import { cn } from "@/lib/utils";
import {
  MACOSX_PREVIEW_CANVAS_HEIGHT,
  MACOSX_PREVIEW_CANVAS_WIDTH,
  MACOSX_PREVIEW_INSET,
  computeMacosxPreviewWindowLeft,
} from "./appearancePreviewLayout";
import type { AquaMaterial } from "@/themes";

const noopClick = () => {};

export type AppearanceMacosxPreviewSceneProps = {
  t: (key: string, opts?: Record<string, unknown>) => string;
  aquaMaterial: AquaMaterial;
};

function isStaticImageWallpaper(source: string): boolean {
  if (!source) return false;
  if (source.startsWith(INDEXEDDB_PREFIX)) return false;
  if (isDynamicWallpaper(source)) return false;
  return true;
}

export function AppearanceMacosxPreviewScene({
  t,
  aquaMaterial,
}: AppearanceMacosxPreviewSceneProps) {
  const isGlass = aquaMaterial === "glass";
  const { wallpaperSource } = useWallpaper();

  const scaleHostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [hostWidth, setHostWidth] = useState(0);

  useResizeObserverWithRef(scaleHostRef, (entry) => {
    const { width } = entry.contentRect;
    if (width <= 0) return;
    setHostWidth(width);
    const availableWidth = width - MACOSX_PREVIEW_INSET * 2;
    // Never shrink below native — crop overflow instead of fitting the whole scene.
    const next = Math.max(1, availableWidth / MACOSX_PREVIEW_CANVAS_WIDTH);
    setScale(next);
  });

  const windowLeft = useMemo(
    () => computeMacosxPreviewWindowLeft(hostWidth, scale),
    [hostWidth, scale]
  );

  const wallpaperStyle = useMemo((): CSSProperties => {
    if (isStaticImageWallpaper(wallpaperSource)) {
      const isTiled = wallpaperSource.includes("/wallpapers/tiles/");
      return {
        backgroundImage: `url("${wallpaperSource}")`,
        backgroundSize: isTiled ? "64px 64px" : "cover",
        backgroundRepeat: isTiled ? "repeat" : "no-repeat",
        backgroundPosition: "center",
      };
    }
    if (isDayNightGradientWallpaper(wallpaperSource)) {
      return { backgroundImage: getDayNightGradientCss() };
    }
    return {
      backgroundColor: "var(--os-color-window-bg)",
      backgroundImage: "var(--os-pinstripe-window)",
    };
  }, [wallpaperSource]);

  const titleBarStyle: CSSProperties = isGlass
    ? { background: "transparent" }
    : {
        backgroundColor: "var(--os-color-window-bg)",
        backgroundImage:
          "var(--os-pinstripe-titlebar), var(--os-pinstripe-window)",
        borderBottom:
          "1px solid var(--os-color-titlebar-border, rgba(0, 0, 0, 0.1))",
      };

  const listStyle = {
    "--os-color-selection-bg": "var(--os-accent-list-gradient, #3875d7)",
  } as CSSProperties;

  return (
    <div
      ref={scaleHostRef}
      className="control-panels-theme-preview-scale-host"
      aria-hidden="true"
    >
      <div
        className="control-panels-theme-preview-canvas"
        style={{
          width: MACOSX_PREVIEW_CANVAS_WIDTH,
          height: MACOSX_PREVIEW_CANVAS_HEIGHT,
          transform: `scale(${scale})`,
        }}
      >
        <div
          className="control-panels-theme-preview-desktop-live desktop-background"
          style={wallpaperStyle}
        />
        <div
          className={cn(
            "window control-panels-theme-preview-window-live is-foreground relative flex flex-col overflow-hidden rounded-os border-[length:var(--os-metrics-border-width)] border-os-window bg-os-window-bg shadow-os-window",
            isGlass && "window-material-glass"
          )}
          style={{ left: windowLeft }}
        >
          <div
            className="title-bar relative z-50 flex h-6 min-h-[1.25rem] shrink-0 cursor-default select-none items-center px-[0.1rem] py-[0.1rem]"
            style={titleBarStyle}
          >
            <div
              className="group/traffic relative ml-1.5 flex items-center gap-1.5"
              data-titlebar-controls
            >
              <TrafficLightButton
                color="red"
                onClick={noopClick}
                isForeground
                ariaLabel=""
              />
              <TrafficLightButton
                color="yellow"
                onClick={noopClick}
                isForeground
                ariaLabel=""
              />
              <TrafficLightButton
                color="green"
                onClick={noopClick}
                isForeground
                ariaLabel=""
              />
            </div>
            <span
              className="pointer-events-none absolute left-1/2 flex h-full max-w-[calc(100%-72px)] -translate-x-1/2 items-center justify-center overflow-hidden text-ellipsis whitespace-nowrap px-2 text-[11px] font-medium text-os-titlebar-active-text"
              style={{ textShadow: "0 2px 3px rgba(0, 0, 0, 0.25)" }}
            >
              <span className="truncate">
                {t("apps.control-panels.themePreviewWindowTitle")}
              </span>
            </span>
          </div>

          <div className="window-body control-panels-theme-preview-window-body-live flex min-h-0 flex-1 flex-col">
            <div
              className="aqua-tab-bar control-panels-theme-preview-tab-bar-live"
              role="tablist"
            >
              <button
                type="button"
                className="aqua-tab"
                data-state="active"
                tabIndex={-1}
              >
                {t("apps.control-panels.themePreviewTabs.general")}
              </button>
              <button
                type="button"
                className="aqua-tab"
                data-state="inactive"
                tabIndex={-1}
              >
                {t("apps.control-panels.themePreviewTabs.sharing")}
              </button>
            </div>

            <div
              className="control-panels-theme-preview-list-live"
              style={listStyle}
            >
              <div className="control-panels-theme-preview-list-row-live">
                {t("apps.control-panels.themePreviewFirstItem")}
              </div>
              <div className="control-panels-theme-preview-list-row-live control-panels-theme-preview-list-row-live-selected">
                {t("apps.control-panels.themePreviewSelectedItem")}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
