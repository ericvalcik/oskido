import { RightClickMenu } from "@/components/ui/right-click-menu";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import type { DesktopProps } from "./desktopTypes";
import { useDesktop } from "./useDesktop";
import { DesktopIconGrid } from "./DesktopIconGrid";
import { DesktopDynamicWallpaper } from "./DesktopDynamicWallpaper";
import { DesktopStaticWallpaper } from "./DesktopStaticWallpaper";

export function Desktop(props: DesktopProps) {
  const d = useDesktop(props);

  return (
    <div
      ref={d.desktopRef}
      className="absolute inset-0 min-h-screen h-full z-[-1] desktop-background"
      onMouseDown={d.handleBlankMouseDown}
      onClick={d.handleDesktopClick}
      onContextMenu={d.desktopContextMenuHandler}
      onDragOver={d.handleDragOver}
      onDragLeave={d.handleDragLeave}
      onDrop={d.handleDrop}
      style={props.desktopStyles}
      {...d.longPressHandlers}
    >
      <DesktopStaticWallpaper />
      <DesktopDynamicWallpaper />
      <DesktopIconGrid
        macintoshHdName={d.macintoshHdName}
        desktopShortcuts={d.desktopShortcuts}
        getDisplayName={d.getDisplayName}
        getShortcutIcon={d.getShortcutIcon}
        isItemSelected={d.isItemSelected}
        onDesktopItemClick={d.handleDesktopItemClick}
        onFinderOpen={d.handleFinderOpen}
        onIconContextMenu={d.handleIconContextMenu}
        onShortcutContextMenu={d.handleShortcutContextMenu}
        onShortcutPointerDown={d.handlePrefetchShortcut}
        onShortcutDoubleClick={d.handleShortcutDoubleClick}
      />
      {d.isMarqueeSelecting ? (
        // Geometry is painted directly onto this element per pointer move
        // (see useDesktop) so the marquee never re-renders the desktop tree.
        <div
          ref={d.marqueeElementRef}
          className="pointer-events-none absolute z-[2] border"
          style={{
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            borderColor: "rgba(128, 128, 128, 0.6)",
            backgroundColor: "rgba(128, 128, 128, 0.15)",
          }}
        />
      ) : null}
      <RightClickMenu
        position={d.contextMenuPos}
        onClose={d.closeContextMenu}
        items={d.getContextMenuItems()}
      />
      <ConfirmDialog
        isOpen={d.isEmptyTrashDialogOpen}
        onOpenChange={d.setIsEmptyTrashDialogOpen}
        onConfirm={d.confirmEmptyTrash}
        title={d.t("apps.finder.dialogs.emptyTrash.title")}
        description={d.t("apps.finder.dialogs.emptyTrash.description")}
      />
    </div>
  );
}
