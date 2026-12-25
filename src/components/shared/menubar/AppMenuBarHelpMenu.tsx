import {
  MenubarMenu,
  MenubarTrigger,
  MenubarContent,
  MenubarItem,
} from "@/components/ui/menubar";
import { useTranslation } from "react-i18next";
import { MENUBAR_ITEM_CLASS, MENUBAR_TRIGGER_CLASS } from "./menubarStyles";

interface AppMenuBarHelpMenuProps {
  helpItemLabel: string;
  onShowHelp?: () => void;
}

export function AppMenuBarHelpMenu({
  helpItemLabel,
  onShowHelp,
}: AppMenuBarHelpMenuProps) {
  const { t } = useTranslation();

  return (
    <MenubarMenu>
      <MenubarTrigger className={MENUBAR_TRIGGER_CLASS}>
        {t("common.menu.help")}
      </MenubarTrigger>
      <MenubarContent align="start" sideOffset={1} className="px-0">
        <MenubarItem
          onClick={() => onShowHelp?.()}
          className={MENUBAR_ITEM_CLASS}
        >
          {helpItemLabel}
        </MenubarItem>
      </MenubarContent>
    </MenubarMenu>
  );
}
