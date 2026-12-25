import type { AppId } from "@/config/appIds";

export interface WindowFrameProps {
  children: React.ReactNode;
  title: string;
  onClose?: () => void;
  isForeground?: boolean;
  appId: AppId;
  isShaking?: boolean;
  /** Window material style: "default" (opaque), "transparent" (translucent bg), "notitlebar" (immersive, titlebar on hover), "brushedmetal" (macOS brushed aluminum) */
  material?: "default" | "transparent" | "notitlebar" | "brushedmetal";
  skipInitialSound?: boolean;
  windowConstraints?: {
    minWidth?: number;
    minHeight?: number;
    maxWidth?: number | string;
    maxHeight?: number | string;
  };
  // Instance support
  instanceId?: string;
  onNavigateNext?: () => void;
  onNavigatePrevious?: () => void;
  // Close interception support
  interceptClose?: boolean;
  // Keep content mounted when minimized (useful for audio/video apps)
  keepMountedWhenMinimized?: boolean;
  // Shows a fullscreen button in the title bar
  onFullscreenToggle?: () => void;
  // Disable auto-hide for notitlebar material (keeps titlebar always visible)
  disableTitlebarAutoHide?: boolean;
  // Custom content for the right side of the titlebar (replaces fullscreen button if provided)
  titleBarRightContent?: React.ReactNode;
}
