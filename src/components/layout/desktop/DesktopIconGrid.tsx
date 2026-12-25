import type { MouseEvent as ReactMouseEvent } from "react";
import { FileIcon } from "@/apps/finder/components/FileIcon";
import type { FileSystemItem } from "@/stores/useFilesStore";
import { cn } from "@/lib/utils";
import { OS_SHELL_TEXT_SCALE_CLASS } from "@/lib/themeChrome";
import { prefetchAppChunk } from "@/config/lazyAppComponent";
import {
  getDesktopAppItemId,
  getDesktopShortcutItemId,
} from "./desktopConstants";
import type { DesktopItemId } from "./desktopTypes";

export interface DesktopIconGridProps {
  macintoshHdName: string;
  desktopShortcuts: FileSystemItem[];
  getDisplayName: (shortcut: FileSystemItem) => string;
  getShortcutIcon: (shortcut: FileSystemItem) => string;
  isItemSelected: (itemId: DesktopItemId) => boolean;
  onDesktopItemClick: (
    itemId: DesktopItemId,
    event: ReactMouseEvent<HTMLDivElement>
  ) => void;
  onFinderOpen: (e: ReactMouseEvent<HTMLDivElement>) => void;
  onIconContextMenu: (appId: string, e: ReactMouseEvent) => void;
  onShortcutContextMenu: (shortcutPath: string, e: ReactMouseEvent) => void;
  onShortcutPointerDown: (shortcut: FileSystemItem) => void;
  onShortcutDoubleClick: (
    shortcut: FileSystemItem,
    e: ReactMouseEvent<HTMLDivElement>
  ) => void;
}

export function DesktopIconGrid({
  macintoshHdName,
  desktopShortcuts,
  getDisplayName,
  getShortcutIcon,
  isItemSelected,
  onDesktopItemClick,
  onFinderOpen,
  onIconContextMenu,
  onShortcutContextMenu,
  onShortcutPointerDown,
  onShortcutDoubleClick,
}: DesktopIconGridProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-end relative z-[1] pt-8", // Account for top menubar
        OS_SHELL_TEXT_SCALE_CLASS
      )}
      style={{
        height: "calc(100% - 2rem)",
        padding: "1rem",
        paddingTop: "2rem",
        paddingLeft: "calc(1rem + env(safe-area-inset-left, 0px))",
        paddingRight: "calc(1rem + env(safe-area-inset-right, 0px))",
        paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))",
      }}
    >
      <div className="flex flex-col flex-wrap-reverse justify-start content-start h-full gap-x-3 gap-y-3">
        <div data-desktop-item-id={getDesktopAppItemId("macintosh-hd")}>
          <FileIcon
            name={macintoshHdName}
            isDirectory={true}
            icon="/icons/default/disk.png"
            onClick={(e) =>
              onDesktopItemClick(getDesktopAppItemId("macintosh-hd"), e)
            }
            onDoubleClick={onFinderOpen}
            onPointerDown={() => prefetchAppChunk("finder")}
            onContextMenu={(e: ReactMouseEvent<HTMLDivElement>) =>
              onIconContextMenu("macintosh-hd", e)
            }
            isSelected={isItemSelected(getDesktopAppItemId("macintosh-hd"))}
            size="large"
          />
        </div>
        {/* Display desktop shortcuts */}
        {desktopShortcuts.map((shortcut) => (
          <div
            key={shortcut.path}
            data-desktop-item-id={getDesktopShortcutItemId(shortcut.path)}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData(
                "application/json",
                JSON.stringify({
                  path: shortcut.path,
                  name: shortcut.name,
                  appId: shortcut.appId,
                  aliasType: shortcut.aliasType,
                  aliasTarget: shortcut.aliasTarget,
                })
              );
              // Set drag image
              const dragImage = e.currentTarget.cloneNode(true) as HTMLElement;
              dragImage.style.position = "absolute";
              dragImage.style.top = "-1000px";
              document.body.appendChild(dragImage);
              e.dataTransfer.setDragImage(
                dragImage,
                e.nativeEvent.offsetX,
                e.nativeEvent.offsetY
              );
              setTimeout(() => document.body.removeChild(dragImage), 0);
            }}
          >
            <FileIcon
              name={getDisplayName(shortcut)}
              isDirectory={
                shortcut.aliasType === "file" &&
                shortcut.aliasTarget === "/Applications"
              }
              icon={getShortcutIcon(shortcut)}
              onClick={(e) =>
                onDesktopItemClick(
                  getDesktopShortcutItemId(shortcut.path),
                  e
                )
              }
              onDoubleClick={(e) => onShortcutDoubleClick(shortcut, e)}
              onPointerDown={() => onShortcutPointerDown(shortcut)}
              onContextMenu={(e: ReactMouseEvent<HTMLDivElement>) =>
                onShortcutContextMenu(shortcut.path, e)
              }
              isSelected={isItemSelected(
                getDesktopShortcutItemId(shortcut.path)
              )}
              size="large"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
