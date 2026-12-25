export type ControlPanelPaneId =
  | "appearance"
  | "desktop-screen-saver"
  | "international"
  | "displays"
  | "sound"
  | "sharing";

type ControlPanelCategory = {
  id: ControlPanelPaneId;
  labelKey: string;
  icon: string;
};

type ControlPanelSectionId =
  | "personal"
  | "hardware-system"
  | "internet-network";

type ControlPanelSection = {
  id: ControlPanelSectionId;
  labelKey: string;
  paneIds: ControlPanelPaneId[];
};

export const CONTROL_PANEL_CATEGORIES: ControlPanelCategory[] = [
  {
    id: "appearance",
    labelKey: "apps.control-panels.panes.appearance",
    icon: "control-panels/appearance-pane.png",
  },
  {
    id: "desktop-screen-saver",
    labelKey: "apps.control-panels.panes.desktopScreenSaver",
    icon: "desktop.png",
  },
  {
    id: "international",
    labelKey: "apps.control-panels.panes.international",
    icon: "control-panels/international.png",
  },
  {
    id: "displays",
    labelKey: "apps.control-panels.panes.displays",
    icon: "control-panels/displays.png",
  },
  {
    id: "sound",
    labelKey: "apps.control-panels.panes.sound",
    icon: "sound.png",
  },
  {
    id: "sharing",
    labelKey: "apps.control-panels.panes.sharing",
    icon: "control-panels/backup-restore.png",
  },
];

/** Home grid — functional panes grouped like Mac OS X 10.3 System Preferences. */
export const CONTROL_PANEL_SECTIONS: ControlPanelSection[] = [
  {
    id: "personal",
    labelKey: "apps.control-panels.sections.personal",
    paneIds: ["appearance", "desktop-screen-saver", "international"],
  },
  {
    id: "hardware-system",
    labelKey: "apps.control-panels.sections.hardwareSystem",
    paneIds: ["displays", "sound"],
  },
  {
    id: "internet-network",
    labelKey: "apps.control-panels.sections.internetNetwork",
    paneIds: ["sharing"],
  },
];

/** Other names for panes: Spotlight deep links and tab ids of older builds. */
const PANE_ALIASES: Record<string, ControlPanelPaneId> = {
  sync: "sharing",
  system: "international",
  wallpaper: "desktop-screen-saver",
  screensaver: "desktop-screen-saver",
};

export function normalizeControlPanelPaneId(
  value: string | undefined
): ControlPanelPaneId | undefined {
  if (!value) return undefined;
  if (isControlPanelPaneId(value)) return value;
  return PANE_ALIASES[value];
}

export function getControlPanelCategory(
  paneId: ControlPanelPaneId
): ControlPanelCategory | undefined {
  return CONTROL_PANEL_CATEGORIES.find((category) => category.id === paneId);
}

export type ControlPanelMacNavigationEntry = "home" | ControlPanelPaneId;

/** macOS System Preferences window title for Show All vs an open pane. */
export function getControlPanelsMacWindowTitle(
  current: ControlPanelMacNavigationEntry,
  t: (key: string) => string,
  defaultTitle: string
): string {
  if (current === "home") return defaultTitle;
  const category = getControlPanelCategory(current);
  return category ? t(category.labelKey) : defaultTitle;
}

function isControlPanelPaneId(value: string): value is ControlPanelPaneId {
  return CONTROL_PANEL_CATEGORIES.some((category) => category.id === value);
}
