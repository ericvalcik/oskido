import { cn } from "@/lib/utils";
import { ArrowsOutSimple } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";

export interface WindowFrameTrailingTitlebarControlsProps {
  titleBarRightContent?: ReactNode;
  isNoTitlebar: boolean;
  isForeground: boolean;
  onFullscreenToggle?: () => void;
}

export function WindowFrameTrailingTitlebarControls({
  titleBarRightContent,
  isNoTitlebar,
  isForeground,
  onFullscreenToggle,
}: WindowFrameTrailingTitlebarControlsProps) {
  const { t } = useTranslation();
  if (titleBarRightContent) {
    return titleBarRightContent;
  }

  if (!onFullscreenToggle) {
    return <div style={{ width: 52 }} />;
  }

  const buttonClass = cn(
    "size-5 flex items-center justify-center",
    isNoTitlebar
      ? "text-white/80"
      : isForeground
        ? "text-neutral-500"
        : "text-neutral-400"
  );
  const buttonStyle = {
    filter: isNoTitlebar
      ? "drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6))"
      : isForeground
        ? "drop-shadow(0 1px 2px rgba(0, 0, 0, 0.2))"
        : "none",
  };

  return (
    <div
      className="flex items-center shrink-0 gap-0.5"
    >
      {onFullscreenToggle ? (
        <button
          type="button"
          aria-label={t("common.window.fullscreen")}
          onClick={(e) => {
            e.stopPropagation();
            onFullscreenToggle();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          data-titlebar-controls
          className={buttonClass}
          style={buttonStyle}
        >
          <ArrowsOutSimple size={14} weight="bold" />
        </button>
      ) : null}
    </div>
  );
}
