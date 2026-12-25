import type { MenuBarProps } from "./menu-bar/menuBarTypes";
import { MacTopMenuBar } from "./menu-bar/MacTopMenuBar";

export type { MenuBarProps } from "./menu-bar/menuBarTypes";

export function MenuBar({ children }: MenuBarProps) {
  return <MacTopMenuBar>{children}</MacTopMenuBar>;
}
