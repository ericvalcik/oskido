import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AppProps, ImageViewerInitialData } from "@/apps/base/types";
import { HelpDialog } from "@/components/dialogs/HelpDialog";
import { AppWindowShell } from "@/components/shared/AppWindowShell";
import { useTranslatedHelpItems } from "@/hooks/useTranslatedHelpItems";
import { getTranslatedAppName } from "@/utils/i18n";
import { useImageViewerLogic } from "../hooks/useImageViewerLogic";
import { helpItems } from "../metadata";
import { ImageViewerMenuBar } from "./ImageViewerMenuBar";

export function ImageViewerAppComponent({
  isWindowOpen,
  onClose,
  isForeground,
  skipInitialSound,
  initialData,
  instanceId,
  onNavigateNext,
  onNavigatePrevious,
}: AppProps<ImageViewerInitialData>) {
  const { t } = useTranslation();
  const translatedHelpItems = useTranslatedHelpItems("image-viewer", helpItems);
  const [isHelpDialogOpen, setIsHelpDialogOpen] = useState(false);
  const path = initialData?.path;
  const viewer = useImageViewerLogic(instanceId, path);
  const fileName = path?.split("/").pop() ?? "";

  const message =
    viewer.loadState === "empty"
      ? t("apps.image-viewer.empty")
      : viewer.loadState === "error"
        ? t("apps.image-viewer.loadError")
        : null;

  return (
    <AppWindowShell
      isWindowOpen={isWindowOpen}
      isForeground={isForeground}
      menuBar={
        <ImageViewerMenuBar
          hasImage={viewer.loadState === "ready"}
          isFit={viewer.isFit}
          onClose={onClose}
          onZoomIn={viewer.zoomIn}
          onZoomOut={viewer.zoomOut}
          onActualSize={viewer.showActualSize}
          onFitToWindow={viewer.fitToWindow}
          onShowHelp={() => setIsHelpDialogOpen(true)}
        />
      }
      windowFrameProps={{
        title: fileName || getTranslatedAppName("image-viewer"),
        onClose,
        isForeground,
        appId: "image-viewer",
        skipInitialSound,
        instanceId,
        onNavigateNext,
        onNavigatePrevious,
      }}
      trailing={
        <HelpDialog
          isOpen={isHelpDialogOpen}
          onOpenChange={setIsHelpDialogOpen}
          helpItems={translatedHelpItems}
          appId="image-viewer"
        />
      }
    >
      <div
        ref={viewer.setViewportElement}
        className="relative w-full h-full overflow-hidden bg-neutral-900 select-none"
        style={{
          touchAction: "none",
          cursor: viewer.canPan
            ? viewer.isPanning
              ? "grabbing"
              : "grab"
            : undefined,
        }}
        onPointerDown={viewer.handlePointerDown}
        onPointerMove={viewer.handlePointerMove}
        onPointerUp={viewer.handlePointerEnd}
        onPointerCancel={viewer.handlePointerEnd}
        onDoubleClick={viewer.toggleActualSize}
      >
        {viewer.imageUrl && viewer.loadState !== "error" && (
          <img
            src={viewer.imageUrl}
            alt={fileName}
            draggable={false}
            onLoad={(event) =>
              viewer.handleImageLoad({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })
            }
            onError={viewer.handleImageError}
            className="absolute left-1/2 top-1/2 max-w-none"
            style={{
              width: viewer.imageSize.width || undefined,
              height: viewer.imageSize.height || undefined,
              visibility: viewer.loadState === "ready" ? "visible" : "hidden",
              transform: `translate(-50%, -50%) translate(${viewer.offset.x}px, ${viewer.offset.y}px) scale(${viewer.scale})`,
            }}
          />
        )}
        {message && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[13px] text-neutral-300 font-geneva-12">
            {message}
          </div>
        )}
      </div>
    </AppWindowShell>
  );
}
