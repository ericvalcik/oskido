import { AppMenuBarShell } from "@/components/shared/menubar/AppMenuBarShell";
import { AppMenuBarMenus } from "@/components/shared/menubar/AppMenuBarMenus";
import { useTranslation } from "react-i18next";

interface ControlPanelsMenuBarProps {
  onClose: () => void;
  onShowHelp: () => void;
}

export function ControlPanelsMenuBar({
  onClose,
  onShowHelp,
}: ControlPanelsMenuBarProps) {
  const { t } = useTranslation();

  return (
    <AppMenuBarShell
      helpItemLabel={t("apps.control-panels.menu.controlPanelsHelp")}
      onShowHelp={onShowHelp}
    >
      <AppMenuBarMenus
        menus={[
          {
            label: t("common.menu.file"),
            items: [
              {
                type: "action",
                label: t("common.menu.close"),
                onClick: onClose,
                shortcutId: "close",
              },
            ],
          },
        ]}
      />
    </AppMenuBarShell>
  );
}
