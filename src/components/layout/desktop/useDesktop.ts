import type { AppId } from "@/config/appRegistry";
import {
  useState,
  useRef,
  useCallback,
  useMemo,
  useEffect,
} from "react";
import type { DragEvent, MouseEvent as ReactMouseEvent } from "react";
import { SortType } from "@/apps/finder/components/FinderMenuBar";
import { usePointerLongPress } from "@/hooks/usePointerLongPress";
import { useFilesStore, type FileSystemItem } from "@/stores/useFilesStore";
import { useShallow } from "zustand/react/shallow";
import { useLaunchApp } from "@/hooks/useLaunchApp";
import type { LaunchOriginRect } from "@/stores/useAppStore";
import { emptyTrash } from "@/utils/emptyTrash";
import { useTranslation } from "react-i18next";
import { useShuffleWallpaper } from "@/hooks/useShuffleWallpaper";
import {
  createSelectionRect,
  getIntersectingSelectionIds,
  hasToggleModifier,
  mergeSelectionIds,
  resolveMultiSelection,
  type SelectableRect,
  type SelectionPoint,
} from "@/utils/selection";
import type { MenuItem } from "@/components/ui/right-click-menu";
import { openDesktopAlias } from "./openDesktopAlias";
import {
  getDesktopAppItemId,
  getDesktopShortcutItemId,
} from "./desktopConstants";
import { compareDesktopShortcuts } from "./desktopShortcutSort";
import {
  prefetchDesktopShortcutIntent,
  getDesktopShortcutDisplayName,
  getDesktopShortcutIcon,
} from "./desktopShortcutUtils";
import type {
  DesktopProps,
  DesktopItemId,
  DesktopItemDefinition,
} from "./desktopTypes";

export function useDesktop({
  apps,
  toggleApp,
  onClick,
}: DesktopProps) {
  const { t } = useTranslation();
  const [selectedItemIds, setSelectedItemIds] = useState<DesktopItemId[]>([]);
  const [selectionAnchorId, setSelectionAnchorId] =
    useState<DesktopItemId | null>(null);
  // Resolve shuffle wallpapers into a concrete rotating asset source.
  useShuffleWallpaper();
  const desktopRef = useRef<HTMLDivElement>(null);
  const marqueeStartRef = useRef<SelectionPoint | null>(null);
  const marqueeBaseSelectionRef = useRef<DesktopItemId[]>([]);
  const marqueeAdditiveRef = useRef(false);
  const suppressClickAfterMarqueeRef = useRef(false);
  // Marquee internals are ref-driven so pointer moves don't re-render the
  // desktop: the rect element is painted directly, item rects are captured
  // once on mousedown, and selection state only updates when the intersecting
  // set actually changes.
  const marqueeElementRef = useRef<HTMLDivElement | null>(null);
  const marqueeOriginRef = useRef<{ left: number; top: number } | null>(null);
  const marqueeItemRectsRef = useRef<SelectableRect<DesktopItemId>[]>([]);
  const lastMarqueeSelectionSigRef = useRef<string | null>(null);
  const [isMarqueeSelecting, setIsMarqueeSelecting] = useState(false);
  const [sortType, setSortType] = useState<SortType>("name");
  const [contextMenuPos, setContextMenuPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [contextMenuAppId, setContextMenuAppId] = useState<string | null>(null);
  const [contextMenuShortcutPath, setContextMenuShortcutPath] = useState<
    string | null
  >(null);
  const [isEmptyTrashDialogOpen, setIsEmptyTrashDialogOpen] = useState(false);

  const launchApp = useLaunchApp();

  const desktopItems = useFilesStore(
    useShallow((state) => {
      const result: FileSystemItem[] = [];
      for (const [path, item] of Object.entries(state.items)) {
        if (path.startsWith("/Desktop/")) {
          result.push(item);
        }
      }
      return result;
    })
  );
  const getItem = useFilesStore((state) => state.getItem);

  const handlePrefetchShortcut = useCallback(
    (shortcut: FileSystemItem) => {
      prefetchDesktopShortcutIntent(shortcut, getItem);
    },
    [getItem]
  );

  const getItemsInPath = useFilesStore((state) => state.getItemsInPath);
  const createAlias = useFilesStore((state) => state.createAlias);
  const removeItem = useFilesStore((state) => state.removeItem);
  const getTrashItems = useFilesStore((state) => state.getTrashItems);

  const desktopShortcuts = useMemo(
    () =>
      desktopItems
        .filter(
          (item) =>
            item.status === "active" &&
            item.path.startsWith("/Desktop/") &&
            !item.isDirectory
        )
        .sort((a, b) =>
          sortType === "name"
            ? getDesktopShortcutDisplayName(a, getItem).localeCompare(
                getDesktopShortcutDisplayName(b, getItem)
              )
            : compareDesktopShortcuts(a, b)
        ),
    [desktopItems, getItem, sortType]
  );

  const getDisplayName = useCallback(
    (shortcut: FileSystemItem) =>
      getDesktopShortcutDisplayName(shortcut, getItem),
    [getItem]
  );

  const getShortcutIcon = useCallback(
    (shortcut: FileSystemItem) =>
      getDesktopShortcutIcon(shortcut, getItem),
    [getItem]
  );

  const handleAliasOpen = useCallback(
    async (shortcut: FileSystemItem, launchOrigin?: LaunchOriginRect) => {
      await openDesktopAlias(shortcut, {
        toggleApp,
        launchApp,
        getItem,
        launchOrigin,
      });
    },
    [toggleApp, launchApp, getItem]
  );

  const handleDragOver = (e: DragEvent) => {
    if (e.dataTransfer.types.includes("application/json")) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      const jsonData = e.dataTransfer.getData("application/json");
      if (!jsonData) return;

      const { path, name, appId } = JSON.parse(jsonData);

      if (path && path.startsWith("/Desktop/")) {
        return;
      }

      const desktopItems = getItemsInPath("/Desktop");
      let aliasExists = false;

      if (appId || (path && path.startsWith("/Applications/"))) {
        const finalAppId = appId || getItem(path)?.appId;
        if (finalAppId) {
          aliasExists = desktopItems.some(
            (item) =>
              item.aliasType === "app" &&
              item.aliasTarget === finalAppId &&
              item.status === "active"
          );

          if (!aliasExists) {
            createAlias(path || "", name, "app", finalAppId);
          }
        }
      } else if (path) {
        const sourceItem = getItem(path);
        if (sourceItem) {
          aliasExists = desktopItems.some(
            (item) =>
              item.aliasType === "file" &&
              item.aliasTarget === path &&
              item.status === "active"
          );

          if (!aliasExists) {
            createAlias(path, name, "file");
          }
        }
      }
    } catch (err) {
      console.error("[Desktop] Error handling drop:", err);
    }
  };

  const desktopLongPress = usePointerLongPress((event) => {
    const target = event.target as HTMLElement;
    const iconContainer = target.closest("[data-desktop-icon]");
    if (iconContainer) {
      return;
    }

    setContextMenuPos({ x: event.clientX, y: event.clientY });
    setContextMenuAppId(null);
  });
  const longPressHandlers = {
    onMouseMove: desktopLongPress.onMouseMove,
    onMouseUp: desktopLongPress.onMouseUp,
    onMouseLeave: desktopLongPress.onMouseLeave,
    onTouchStart: desktopLongPress.onTouchStart,
    onTouchMove: desktopLongPress.onTouchMove,
    onTouchEnd: desktopLongPress.onTouchEnd,
    onTouchCancel: desktopLongPress.onTouchCancel,
  };

  const clearSelection = useCallback(() => {
    setSelectedItemIds([]);
    setSelectionAnchorId(null);
  }, []);

  const applySelection = useCallback(
    (nextSelectedIds: DesktopItemId[], nextAnchorId: DesktopItemId | null) => {
      setSelectedItemIds(nextSelectedIds);
      setSelectionAnchorId(nextAnchorId);
    },
    []
  );

  const handleFinderOpen = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    localStorage.setItem("ryos:app:finder:initial-path", "/");
    const finderApp = apps.find((app) => app.id === "finder");
    if (finderApp) {
      const rect = e.currentTarget.getBoundingClientRect();
      const launchOrigin: LaunchOriginRect = {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      };
      toggleApp(finderApp.id, undefined, launchOrigin);
    }
    clearSelection();
  };

  const handleIconContextMenu = (appId: string, e: ReactMouseEvent) => {
    const itemId = getDesktopAppItemId(appId);
    e.preventDefault();
    e.stopPropagation();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setContextMenuAppId(appId);
    setContextMenuShortcutPath(null);
    if (!selectedItemIds.includes(itemId)) {
      applySelection([itemId], itemId);
    }
  };

  const handleShortcutContextMenu = (
    shortcutPath: string,
    e: ReactMouseEvent
  ) => {
    const itemId = getDesktopShortcutItemId(shortcutPath);
    e.preventDefault();
    e.stopPropagation();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setContextMenuShortcutPath(shortcutPath);
    setContextMenuAppId(null);
    if (!selectedItemIds.includes(itemId)) {
      applySelection([itemId], itemId);
    }
  };

  const handleShortcutDelete = () => {
    if (!contextMenuShortcutPath) return;
    const shortcut = getItem(contextMenuShortcutPath);
    if (shortcut) {
      removeItem(contextMenuShortcutPath);
    }
    clearSelection();
    setContextMenuPos(null);
    setContextMenuShortcutPath(null);
  };

  const handleOpenApp = (appId: string) => {
    if (appId === "macintosh-hd") {
      localStorage.setItem("ryos:app:finder:initial-path", "/");
      const finderApp = apps.find((app) => app.id === "finder");
      if (finderApp) {
        toggleApp(finderApp.id);
      }
    } else {
      toggleApp(appId as AppId);
    }
    clearSelection();
    setContextMenuPos(null);
  };

  const handleEmptyTrash = () => {
    setIsEmptyTrashDialogOpen(true);
  };

  const confirmEmptyTrash = async () => {
    try {
      await emptyTrash();
    } catch (err) {
      console.error("Error clearing trash content from IndexedDB:", err);
    }

    setIsEmptyTrashDialogOpen(false);
  };

  const desktopItemsInOrder = useMemo<DesktopItemDefinition[]>(() => {
    const items: DesktopItemDefinition[] = [
      {
        id: getDesktopAppItemId("macintosh-hd"),
        kind: "app",
      },
      ...desktopShortcuts.map((shortcut) => ({
        id: getDesktopShortcutItemId(shortcut.path),
        kind: "shortcut" as const,
      })),
    ];

    return items;
  }, [desktopShortcuts]);

  // Paint the marquee rect element directly (no React state per pointer move).
  const paintMarqueeRect = useCallback(
    (start: SelectionPoint, end: SelectionPoint) => {
      const element = marqueeElementRef.current;
      const origin = marqueeOriginRef.current;
      if (!element || !origin) return;

      const rect = createSelectionRect(start, end);
      element.style.left = `${rect.left - origin.left}px`;
      element.style.top = `${rect.top - origin.top}px`;
      element.style.width = `${rect.right - rect.left}px`;
      element.style.height = `${rect.bottom - rect.top}px`;
    },
    []
  );

  const updateSelectionFromMarquee = useCallback(
    (start: SelectionPoint, end: SelectionPoint) => {
      const intersectingIds = getIntersectingSelectionIds(
        createSelectionRect(start, end),
        marqueeItemRectsRef.current
      );

      const nextSelectedIds = marqueeAdditiveRef.current
        ? mergeSelectionIds(
            desktopItemsInOrder.map((item) => item.id),
            marqueeBaseSelectionRef.current,
            intersectingIds
          )
        : intersectingIds;

      // Only touch React state when the intersecting set actually changes.
      const signature = nextSelectedIds.join("\u0000");
      if (signature === lastMarqueeSelectionSigRef.current) return;
      lastMarqueeSelectionSigRef.current = signature;

      const nextAnchorId = nextSelectedIds[nextSelectedIds.length - 1] ?? null;
      applySelection(nextSelectedIds, nextAnchorId);
    },
    [applySelection, desktopItemsInOrder]
  );

  useEffect(() => {
    if (!isMarqueeSelecting || !marqueeStartRef.current) return;

    // Position the freshly-mounted marquee element at its zero-size origin.
    paintMarqueeRect(marqueeStartRef.current, marqueeStartRef.current);

    const handleMouseMove = (event: MouseEvent) => {
      const start = marqueeStartRef.current;
      if (!start) return;

      const end = { x: event.clientX, y: event.clientY };
      paintMarqueeRect(start, end);
      updateSelectionFromMarquee(start, end);
    };

    const handleMouseUp = (event: MouseEvent) => {
      const start = marqueeStartRef.current;
      if (!start) return;

      const end = { x: event.clientX, y: event.clientY };
      const movedEnough =
        Math.abs(end.x - start.x) > 3 || Math.abs(end.y - start.y) > 3;

      if (movedEnough) {
        updateSelectionFromMarquee(start, end);
      } else if (!marqueeAdditiveRef.current) {
        clearSelection();
      }

      suppressClickAfterMarqueeRef.current = movedEnough;
      marqueeStartRef.current = null;
      setIsMarqueeSelecting(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp, { once: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [
    clearSelection,
    isMarqueeSelecting,
    paintMarqueeRect,
    updateSelectionFromMarquee,
  ]);

  const handleDesktopItemClick = (
    itemId: DesktopItemId,
    event: ReactMouseEvent<HTMLDivElement>
  ) => {
    event.stopPropagation();

    const nextSelection = resolveMultiSelection({
      orderedIds: desktopItemsInOrder.map((item) => item.id),
      currentSelectedIds: selectedItemIds,
      clickedId: itemId,
      anchorId: selectionAnchorId,
      modifiers: {
        shiftKey: event.shiftKey,
        toggleKey: hasToggleModifier(event),
      },
    });

    applySelection(nextSelection.selectedIds, nextSelection.anchorId);
  };

  const handleBlankMouseDown = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    desktopLongPress.onMouseDown(event);
    const target = event.target as HTMLElement;
    if (target.closest("[data-desktop-icon]")) return;

    const start = { x: event.clientX, y: event.clientY };
    marqueeStartRef.current = start;
    marqueeBaseSelectionRef.current = selectedItemIds;
    marqueeAdditiveRef.current = event.shiftKey || hasToggleModifier(event);
    lastMarqueeSelectionSigRef.current = null;

    // Capture desktop origin + item rects once; the desktop doesn't scroll,
    // so per-move getBoundingClientRect calls are unnecessary.
    const desktop = desktopRef.current;
    const bounds = desktop?.getBoundingClientRect();
    marqueeOriginRef.current = bounds
      ? { left: bounds.left, top: bounds.top }
      : { left: 0, top: 0 };
    marqueeItemRectsRef.current = desktop
      ? Array.from(
          desktop.querySelectorAll<HTMLElement>("[data-desktop-item-id]")
        ).reduce<SelectableRect<DesktopItemId>[]>((acc, element) => {
          const id = element.dataset.desktopItemId;
          if (!id) return acc;
          const rect = element.getBoundingClientRect();
          acc.push({
            id: id as DesktopItemId,
            rect: {
              left: rect.left,
              top: rect.top,
              right: rect.right,
              bottom: rect.bottom,
            },
          });
          return acc;
        }, [])
      : [];

    setIsMarqueeSelecting(true);
  };

  const handleDesktopClick = () => {
    if (suppressClickAfterMarqueeRef.current) {
      suppressClickAfterMarqueeRef.current = false;
      onClick?.();
      return;
    }
    if (!marqueeStartRef.current) {
      clearSelection();
    }
    onClick?.();
  };

  const getContextMenuItems = (): MenuItem[] => {
    if (contextMenuShortcutPath) {
      return [
        {
          type: "item",
          label: t("apps.finder.contextMenu.open"),
          onSelect: () => {
            const shortcut = getItem(contextMenuShortcutPath);
            if (shortcut) {
              void handleAliasOpen(shortcut);
            }
            setContextMenuPos(null);
            setContextMenuShortcutPath(null);
          },
        },
        { type: "separator" },
        {
          type: "item",
          label: t("apps.finder.contextMenu.moveToTrash"),
          onSelect: handleShortcutDelete,
        },
      ];
    } else if (contextMenuAppId) {
      return [
        {
          type: "item",
          label: t("apps.finder.contextMenu.open"),
          onSelect: () => handleOpenApp(contextMenuAppId),
        },
      ];
    } else {
      const trashItems = getTrashItems();
      const isTrashEmpty = trashItems.length === 0;

      return [
        {
          type: "submenu",
          label: t("apps.finder.contextMenu.sortBy"),
          items: [
            {
              type: "radioGroup",
              value: sortType,
              onChange: (val) => setSortType(val as SortType),
              items: [
                { label: t("apps.finder.contextMenu.name"), value: "name" },
                { label: t("apps.finder.contextMenu.kind"), value: "kind" },
              ],
            },
          ],
        },
        { type: "separator" },
        {
          type: "item",
          label: t("apps.finder.contextMenu.emptyTrash"),
          onSelect: handleEmptyTrash,
          disabled: isTrashEmpty,
        },
        { type: "separator" },
        {
          type: "item",
          label: t("common.desktop.setWallpaper"),
          onSelect: () => toggleApp("control-panels", { defaultTab: "wallpaper" }),
        },
      ];
    }
  };

  const isItemSelected = useCallback(
    (itemId: DesktopItemId) => selectedItemIds.includes(itemId),
    [selectedItemIds]
  );

  const macintoshHdName = useMemo(() => t("apps.finder.window.macintoshHd"), [t]);

  const handleShortcutDoubleClick = useCallback(
    (shortcut: FileSystemItem, e: ReactMouseEvent<HTMLDivElement>) => {
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      const launchOrigin: LaunchOriginRect = {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      };
      void handleAliasOpen(shortcut, launchOrigin);
      clearSelection();
    },
    [handleAliasOpen, clearSelection]
  );

  const closeContextMenu = useCallback(() => {
    setContextMenuPos(null);
    setContextMenuAppId(null);
    setContextMenuShortcutPath(null);
  }, []);

  return {
    t,
    desktopRef,
    longPressHandlers,
    handleBlankMouseDown,
    handleDesktopClick,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    desktopContextMenuHandler: (e: ReactMouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      setContextMenuPos({ x: e.clientX, y: e.clientY });
      setContextMenuAppId(null);
      setContextMenuShortcutPath(null);
      clearSelection();
    },
    macintoshHdName,
    desktopShortcuts,
    getDisplayName,
    getShortcutIcon,
    isItemSelected,
    handleDesktopItemClick,
    handleFinderOpen,
    handleIconContextMenu,
    handleShortcutContextMenu,
    handlePrefetchShortcut,
    handleShortcutDoubleClick,
    contextMenuPos,
    closeContextMenu,
    getContextMenuItems,
    isMarqueeSelecting,
    marqueeElementRef,
    isEmptyTrashDialogOpen,
    setIsEmptyTrashDialogOpen,
    confirmEmptyTrash,
  };
}
