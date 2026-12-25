import { useTranslation } from "react-i18next";
import { AppMenuBarShell } from "@/components/shared/menubar/AppMenuBarShell";
import { AppMenuBarMenus } from "@/components/shared/menubar/AppMenuBarMenus";
import { useLaunchApp } from "@/hooks/useLaunchApp";

interface ImageViewerMenuBarProps {
  hasImage: boolean;
  isFit: boolean;
  onClose: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onActualSize: () => void;
  onFitToWindow: () => void;
  onShowHelp: () => void;
}

export function ImageViewerMenuBar({
  hasImage,
  isFit,
  onClose,
  onZoomIn,
  onZoomOut,
  onActualSize,
  onFitToWindow,
  onShowHelp,
}: ImageViewerMenuBarProps) {
  const { t } = useTranslation();
  const launchApp = useLaunchApp();

  return (
    <AppMenuBarShell
      helpItemLabel={t("apps.image-viewer.menu.help")}
      onShowHelp={onShowHelp}
    >
      <AppMenuBarMenus
        menus={[
          {
            label: t("common.menu.file"),
            items: [
              {
                type: "action",
                label: t("apps.image-viewer.menu.openImages"),
                onClick: () => launchApp("finder", { initialPath: "/Images" }),
              },
              { type: "separator" },
              {
                type: "action",
                label: t("common.menu.close"),
                onClick: onClose,
                shortcutId: "close",
              },
            ],
          },
          {
            label: t("common.menu.view"),
            items: [
              {
                type: "action",
                label: t("apps.image-viewer.menu.zoomIn"),
                onClick: onZoomIn,
                disabled: !hasImage,
              },
              {
                type: "action",
                label: t("apps.image-viewer.menu.zoomOut"),
                onClick: onZoomOut,
                disabled: !hasImage,
              },
              { type: "separator" },
              {
                type: "action",
                label: t("apps.image-viewer.menu.actualSize"),
                onClick: onActualSize,
                disabled: !hasImage,
              },
              {
                type: "checkbox",
                label: t("apps.image-viewer.menu.fitToWindow"),
                checked: isFit,
                onChange: onFitToWindow,
                disabled: !hasImage,
              },
            ],
          },
        ]}
      />
    </AppMenuBarShell>
  );
}
