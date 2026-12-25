import type { ReactNode } from "react";
import { WindowFrame } from "@/components/layout/WindowFrame";

export type AppWindowShellProps = {
  isWindowOpen: boolean | undefined;
  isForeground: boolean | undefined;
  menuBar: ReactNode;
  children: ReactNode;
  windowFrameProps: Omit<React.ComponentProps<typeof WindowFrame>, "children">;
  /** Rendered before WindowFrame (e.g. hidden file inputs). */
  leading?: ReactNode;
  /** Rendered after WindowFrame (dialogs, portals). */
  trailing?: ReactNode;
};

/**
 * Standard app window layout: the window plus, while it is in the foreground,
 * the app's menus in the menu bar.
 */
export function AppWindowShell({
  isWindowOpen,
  isForeground,
  menuBar,
  windowFrameProps,
  children,
  leading,
  trailing,
}: AppWindowShellProps) {
  if (!isWindowOpen) return null;

  return (
    <>
      {leading}
      {isForeground && menuBar}
      <WindowFrame {...windowFrameProps}>{children}</WindowFrame>
      {trailing}
    </>
  );
}
