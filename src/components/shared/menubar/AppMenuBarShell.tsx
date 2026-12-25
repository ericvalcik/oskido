import type { ReactNode } from "react";
import { MenuBar } from "@/components/layout/MenuBar";
import { AppMenuBarHelpMenu } from "@/components/shared/menubar/AppMenuBarHelpMenu";

interface AppMenuBarShellProps {
  /** App-specific menus (File, View, ...). */
  children: ReactNode;
  helpItemLabel: string;
  onShowHelp?: () => void;
}

/**
 * Standard app menubar: the app's own menus followed by the shared Help menu.
 * About and Share live in the app menu that MenuBar renders (see AppMenu).
 */
export function AppMenuBarShell({
  children,
  helpItemLabel,
  onShowHelp,
}: AppMenuBarShellProps) {
  return (
    <MenuBar>
      {children}
      <AppMenuBarHelpMenu helpItemLabel={helpItemLabel} onShowHelp={onShowHelp} />
    </MenuBar>
  );
}
