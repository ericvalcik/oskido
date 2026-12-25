import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import type {
  ChangeEvent,
  DragEvent,
  MouseEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { useFileSystem } from "./useFileSystem";
import { canChangeItem, getParentPath } from "../utils/fileSystemHelpers";
import {
  getStoreForFile,
  isImageFile,
  loadFileContent,
} from "@/utils/indexedDBOperations";
import { ViewType, SortType } from "../components/FinderMenuBar";
import { calculateStorageSpace } from "@/stores/useFinderStore";
import { FileItem } from "../components/FileList";
import { useFinderStore } from "@/stores/useFinderStore";
import { useAppStore } from "@/stores/useAppStore";
import { MenuItem } from "@/components/ui/right-click-menu";
import { usePointerLongPress } from "@/hooks/usePointerLongPress";
import { toast } from "sonner";
import { useTranslatedHelpItems } from "@/hooks/useTranslatedHelpItems";
import { getTranslatedFolderNameFromName } from "@/utils/i18n";
import {
  compareFinderItemsByDisplayName,
  compareFinderItemsBySize,
  compareFinderSortText,
} from "@/utils/finderDisplay";
import { helpItems } from "../index";
import {
  ensureFileContentLoaded,
  useFilesStoreShallow,
} from "@/stores/useFilesStore";
import { useDockStore } from "@/stores/useDockStore";
import {
  emitFileRenamed,
} from "@/utils/appEventBus";

type FinderUndoAction =
  | { type: "moveToTrash"; fileName: string; originalPath: string }
  | { type: "rename"; basePath: string; oldName: string; newName: string };

const SIDEBAR_HIDDEN_FOLDERS = new Set(["/Trash"]);

// Explicit sidebar folder order; any visible folders not listed here keep their
// natural order, appended after these.
const SIDEBAR_FOLDER_ORDER = [
  "/Applications",
  "/Documents",
  "/Images",
];

// Type for Finder initial data
export interface FinderInitialData {
  path?: string;
  viewType?: ViewType;
}

// Helper function to determine file type from FileItem
const getFileType = (
  file: FileItem,
  t: (key: string, options?: { defaultValue?: string }) => string
): string => {
  if (file.path === "/") {
    return t("apps.finder.fileTypes.volume", { defaultValue: "Volume" });
  }

  // Check for directory first
  if (file.isDirectory) {
    return t("apps.finder.fileTypes.folder");
  }

  // Check for application
  if (file.appId) {
    return t("apps.finder.fileTypes.application");
  }

  // Now check extension from file.name
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  switch (ext) {
    case "app":
      return t("apps.finder.fileTypes.application");
    case "png":
      return t("apps.finder.fileTypes.pngImage");
    case "jpg":
    case "jpeg":
      return t("apps.finder.fileTypes.jpegImage");
    case "gif":
      return t("apps.finder.fileTypes.gifImage");
    case "webp":
      return t("apps.finder.fileTypes.webpImage");
    case "bmp":
      return t("apps.finder.fileTypes.bmpImage");
    case "md":
      return t("apps.finder.fileTypes.document");
    case "txt":
      return t("apps.finder.fileTypes.document");
    case "mp3":
      return t("apps.finder.fileTypes.mp3Audio");
    case "mov":
      return t("apps.finder.fileTypes.quicktimeMovie");
    case "html":
      return t("apps.finder.fileTypes.htmlApplet");
    case "epub":
      return t("apps.finder.fileTypes.book");
    default:
      return t("apps.finder.fileTypes.unknown");
  }
};

const splitFileName = (name: string): { base: string; extension: string } => {
  const dot = name.lastIndexOf(".");
  return dot > 0
    ? { base: name.slice(0, dot), extension: name.slice(dot) }
    : { base: name, extension: "" };
};

/** A slash would put the item in another folder, so store it as Mac OS did. */
const toFileName = (input: string): string => input.trim().replace(/\//g, ":");

export interface UseFinderLogicProps {
  isWindowOpen: boolean;
  isForeground?: boolean;
  initialData?: FinderInitialData;
  instanceId?: string;
}

export function useFinderLogic({
  isWindowOpen,
  isForeground = true,
  initialData,
  instanceId,
}: UseFinderLogicProps) {
  const { t, i18n } = useTranslation();
  const translatedHelpItems = useTranslatedHelpItems("finder", helpItems);

  // Dialog state
  const [isEmptyTrashDialogOpen, setIsEmptyTrashDialogOpen] = useState(false);
  const [isRenameDialogOpen, setIsRenameDialogOpen] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [isNewFolderDialogOpen, setIsNewFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState(
    t("apps.finder.defaultNames.untitledFolder")
  );

  // UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [storageSpace, setStorageSpace] = useState(calculateStorageSpace());
  const [contextMenuPos, setContextMenuPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [contextMenuFile, setContextMenuFile] = useState<FileItem | null>(null);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Stores
  const {
    getItem: getFileItem,
    getItemsInPath,
    createAlias,
  } = useFilesStoreShallow((state) => ({
    getItem: state.getItem,
    getItemsInPath: state.getItemsInPath,
    createAlias: state.createAlias,
  }));
  const addDockItem = useDockStore((state) => state.addItem);
  const hasDockItem = useDockStore((state) => state.hasItem);
  const createFinderInstance = useFinderStore((state) => state.createInstance);
  const removeFinderInstance = useFinderStore((state) => state.removeInstance);
  const updateFinderInstance = useFinderStore((state) => state.updateInstance);
  const finderInstances = useFinderStore((state) => state.instances);
  const setViewTypeForPath = useFinderStore(
    (state) => state.setViewTypeForPath
  );

  // Create instance when component mounts
  useEffect(() => {
    if (!instanceId) return;

    // Check if instance already exists (from persisted state)
    const existingInstance = finderInstances[instanceId];
    if (existingInstance) {
      // Instance already exists from persisted state, don't recreate
      return;
    }

    // Get initial path from initialData or localStorage
    const typedInitialData = initialData as FinderInitialData | undefined;
    // Try new key first, fall back to legacy
    const storedPath =
      localStorage.getItem("ryos:app:finder:initial-path") ||
      localStorage.getItem("app_finder_initialPath");
    const initialPath = typedInitialData?.path || storedPath || "/";
    createFinderInstance(instanceId, initialPath);

    // Apply initial view preference if provided
    if (typedInitialData?.viewType) {
      setViewTypeForPath(initialPath, typedInitialData.viewType);
      updateFinderInstance(instanceId, {
        viewType: typedInitialData.viewType,
      });
    }

    // Clear the localStorage if we used it
    if (storedPath) {
      localStorage.removeItem("ryos:app:finder:initial-path");
      localStorage.removeItem("app_finder_initialPath");
    }
  }, [
    instanceId,
    createFinderInstance,
    initialData,
    finderInstances,
    setViewTypeForPath,
    updateFinderInstance,
  ]);

  // Sync Finder instance cleanup with App store instance lifecycle
  useEffect(() => {
    if (!instanceId) return;

    // Listen for instance close events from the App store
    const handleInstanceClose = (event: CustomEvent) => {
      if (event.detail.instanceId === instanceId && !event.detail.isOpen) {
        // Only remove Finder instance when App store actually closes it
        removeFinderInstance(instanceId);
      }
    };

    window.addEventListener(
      "instanceStateChange",
      handleInstanceClose as EventListener
    );
    return () => {
      window.removeEventListener(
        "instanceStateChange",
        handleInstanceClose as EventListener
      );
    };
  }, [instanceId, removeFinderInstance]);

  // Get current instance data
  const currentInstance = instanceId ? finderInstances[instanceId] : null;

  // Instance state
  const viewType = currentInstance?.viewType || "list";
  const sortType = currentInstance?.sortType || "name";

  const setSortType = useCallback(
    (type: SortType) => {
      if (instanceId) {
        updateFinderInstance(instanceId, { sortType: type });
      }
    },
    [instanceId, updateFinderInstance]
  );

  // Get all functionality from useFileSystem hook
  // Use the persisted path from the instance, or initialData path, or root
  // Important: Check if instance exists from persisted state first
  const initialFileSystemPath =
    instanceId && finderInstances[instanceId]
      ? finderInstances[instanceId].currentPath
      : (initialData as FinderInitialData | undefined)?.path || "/";

  const {
    currentPath,
    files,
    selectedFile,
    selectedFiles,
    selectionAnchorPath,
    isLoading,
    error,
    handleFileOpen,
    handleFileSelect,
    navigateUp,
    navigateToPath,
    moveToTrash,
    restoreFromTrash,
    emptyTrash,
    trashItemsCount,
    navigateBack,
    navigateForward,
    canNavigateBack,
    canNavigateForward,
    saveFile,
    renameFile: originalRenameFile,
    createFolder,
    moveFile,
  } = useFileSystem(initialFileSystemPath, { instanceId });

  const setViewType = useCallback(
    (type: ViewType) => {
      // Persist per-path preference
      setViewTypeForPath(currentPath, type);
      // Keep instance state in sync for compatibility
      if (instanceId) {
        updateFinderInstance(instanceId, { viewType: type });
      }
    },
    [currentPath, instanceId, setViewTypeForPath, updateFinderInstance]
  );

  // Undo/redo state for file operations
  const [undoStack, setUndoStack] = useState<FinderUndoAction[]>([]);
  const [redoStack, setRedoStack] = useState<FinderUndoAction[]>([]);
  const canUndoFileOp = undoStack.length > 0;
  const canRedoFileOp = redoStack.length > 0;

  const pushUndoAction = useCallback((action: FinderUndoAction) => {
    setUndoStack((prev) => [...prev.slice(-19), action]);
    setRedoStack([]);
  }, []);

  const undoFileOp = useCallback(() => {
    const stack = undoStack;
    if (stack.length === 0) return;
    const action = stack[stack.length - 1];

    try {
      switch (action.type) {
        case "moveToTrash": {
          // Trashed items keep their original path in the store with status "trashed"
          const item = getFileItem(action.originalPath);
          if (item) {
            restoreFromTrash({ path: action.originalPath, name: action.fileName } as FileItem);
          } else {
            console.warn("[Finder] undo moveToTrash: item not found at", action.originalPath);
            return;
          }
          break;
        }
        case "rename": {
          const newPath = `${action.basePath}/${action.newName}`;
          originalRenameFile(newPath, action.oldName);
          emitFileRenamed({
            oldPath: newPath,
            newPath: `${action.basePath}/${action.oldName}`,
            oldName: action.newName,
            newName: action.oldName,
          });
          break;
        }
      }
    } catch (e) {
      console.error("[Finder] undo failed:", e);
      return;
    }

    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((r) => [...r, action]);
  }, [undoStack, getFileItem, restoreFromTrash, originalRenameFile]);

  const redoFileOp = useCallback(() => {
    const stack = redoStack;
    if (stack.length === 0) return;
    const action = stack[stack.length - 1];

    try {
      switch (action.type) {
        case "moveToTrash": {
          const item = getFileItem(action.originalPath);
          if (item) {
            moveToTrash({ path: action.originalPath, name: action.fileName } as FileItem);
          } else {
            console.warn("[Finder] redo moveToTrash: item not found at", action.originalPath);
            return;
          }
          break;
        }
        case "rename": {
          const oldPath = `${action.basePath}/${action.oldName}`;
          originalRenameFile(oldPath, action.newName);
          emitFileRenamed({
            oldPath,
            newPath: `${action.basePath}/${action.newName}`,
            oldName: action.oldName,
            newName: action.newName,
          });
          break;
        }
      }
    } catch (e) {
      console.error("[Finder] redo failed:", e);
      return;
    }

    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((u) => [...u, action]);
  }, [redoStack, getFileItem, moveToTrash, originalRenameFile]);

  const trackedMoveToTrash = useCallback(
    (file: FileItem) => {
      pushUndoAction({
        type: "moveToTrash",
        fileName: file.name,
        originalPath: file.path,
      });
      moveToTrash(file);
    },
    [moveToTrash, pushUndoAction]
  );

  // Update storage space periodically
  useEffect(() => {
    const interval = setInterval(() => {
      setStorageSpace(calculateStorageSpace());
    }, 15000); // Update every 15 seconds

    return () => clearInterval(interval);
  }, []);

  // Sort files
  const sortedFiles = useMemo(() => {
    const finderSortLanguage = i18n.resolvedLanguage || i18n.language;

    return [...files].sort((a, b) => {
      switch (sortType) {
        case "name":
          return compareFinderItemsByDisplayName(a, b, finderSortLanguage);
        case "kind": {
          // Sort by directory first, then by file extension
          if (a.isDirectory && !b.isDirectory) return -1;
          if (!a.isDirectory && b.isDirectory) return 1;
          const extA = a.name.split(".").pop() || "";
          const extB = b.name.split(".").pop() || "";
          return (
            compareFinderSortText(extA, extB, finderSortLanguage) ||
            compareFinderItemsByDisplayName(a, b, finderSortLanguage)
          );
        }
        case "size":
          // For now, directories are considered smaller than files
          if (a.isDirectory && !b.isDirectory) return -1;
          if (!a.isDirectory && b.isDirectory) return 1;
          return compareFinderItemsBySize(a, b, finderSortLanguage);
        case "date":
          // Sort by modified date, directories first
          if (a.isDirectory && !b.isDirectory) return -1;
          if (!a.isDirectory && b.isDirectory) return 1;

          // If both have dates, sort by date (newest first)
          if (a.modifiedAt && b.modifiedAt) {
            return (
              new Date(b.modifiedAt).getTime() -
              new Date(a.modifiedAt).getTime()
            );
          }
          // If only one has a date, put it first
          if (a.modifiedAt && !b.modifiedAt) return -1;
          if (!a.modifiedAt && b.modifiedAt) return 1;
          // If neither has a date, sort by name
          return compareFinderItemsByDisplayName(a, b, finderSortLanguage);
        default:
          return 0;
      }
    });
  }, [files, sortType, i18n.language, i18n.resolvedLanguage]);

  const filteredFiles = useMemo(() => {
    if (!searchQuery.trim()) return sortedFiles;
    const q = searchQuery.toLowerCase();
    return sortedFiles.filter((f) => f.name.toLowerCase().includes(q));
  }, [sortedFiles, searchQuery]);

  const handleEmptyTrash = () => {
    setIsEmptyTrashDialogOpen(true);
  };

  const confirmEmptyTrash = () => {
    emptyTrash();
    setIsEmptyTrashDialogOpen(false);
  };

  const handleNewWindow = () => {
    // Launch a new Finder instance with multi-window support
    // Always start at the root path
    const initialPath = "/";
    // Use the launchApp method which handles multi-window properly
    const appStore = useAppStore.getState();
    appStore.launchApp("finder", { path: initialPath }, undefined, true);
  };

  // Save a file from the visitor's device, in a folder that can hold its kind
  const importFile = async (file: File) => {
    const isImage = isImageFile({ name: file.name });
    if (!isImage && !file.type.startsWith("text/") && !file.name.endsWith(".md")) {
      toast.error(t("apps.finder.messages.importFailed"), {
        description: file.name,
      });
      return;
    }

    try {
      const isIn = (folder: string) => `${currentPath}/`.startsWith(`${folder}/`);
      const folder = isImage
        ? isIn("/Images") ? currentPath : "/Images"
        : isIn("/Documents") ? currentPath : "/Documents";
      const name = getFreeName(folder, file.name);
      const path = `${folder}/${name}`;

      await saveFile({
        name,
        path,
        content: isImage
          ? new Blob([await file.arrayBuffer()], { type: file.type })
          : await file.text(),
      });

      if (folder !== currentPath) navigateToPath(folder);
    } catch (err) {
      console.error("Error importing file:", err);
      toast.error(t("apps.finder.messages.importFailed"), {
        description: t("apps.finder.messages.importFailedDesc"),
      });
    }
  };

  // External file drop handler (from outside the app)
  const handleFileDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);

    // Without files this is an internal move, which FileList handles
    for (const file of Array.from(e.dataTransfer.files)) {
      await importFile(file);
    }
  };

  // Internal file move handler (between folders in the app)
  const handleFileMoved = (sourceFile: FileItem, targetFolder: FileItem) => {
    if (!canCreateFolder) {
      console.warn("File movement is not allowed in this directory");
      return;
    }

    if (!sourceFile || !targetFolder || !targetFolder.isDirectory) {
      console.warn("Invalid source or target for file move");
      return;
    }

    // Get the file from the filesystem using the path
    const sourceItem = getFileItem(sourceFile.path);
    if (!sourceItem) {
      console.error(`Source file not found at path: ${sourceFile.path}`);
      return;
    }

    // Execute the move
    moveFile(sourceItem, targetFolder.path);
  };

  // Handler for dropping files directly into the current directory
  const handleDropToCurrentDirectory = (sourceFile: FileItem) => {
    if (!canCreateFolder) {
      console.warn("File movement is not allowed in this directory");
      return;
    }

    if (!sourceFile) {
      console.warn("Invalid source file for move");
      return;
    }

    // Get source file from store
    const sourceItem = getFileItem(sourceFile.path);
    if (!sourceItem) {
      console.error(`Source file not found at path: ${sourceFile.path}`);
      return;
    }

    // Don't move a file to the directory it's already in
    if (getParentPath(sourceFile.path) === currentPath) {
      console.warn(`File ${sourceFile.name} is already in ${currentPath}`);
      return;
    }

    moveFile(sourceItem, currentPath);
  };

  /** The name itself, or with a number after it when the folder has it already. */
  const getFreeName = (folder: string, name: string): string => {
    const { base, extension } = splitFileName(name);
    let freeName = name;
    for (let count = 2; getFileItem(`${folder}/${freeName}`); count++) {
      freeName = `${base} ${count}${extension}`;
    }
    return freeName;
  };

  const handleImportFile = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) await importFile(file);
  };

  const handleRename = () => {
    if (!selectedFile) return;
    setRenameValue(selectedFile.name);
    setIsRenameDialogOpen(true);
  };

  const handleRenameSubmit = async (newName: string) => {
    if (!selectedFile || !newName || !newName.trim()) return;
    const trimmedNewName = toFileName(newName);
    if (selectedFile.name === trimmedNewName) {
      setIsRenameDialogOpen(false);
      return;
    }

    const basePath = currentPath === "/" ? "" : currentPath;
    const oldPathForRename = `${basePath}/${selectedFile.name}`;
    if (!(await originalRenameFile(oldPathForRename, trimmedNewName))) return;

    pushUndoAction({
      type: "rename",
      basePath,
      oldName: selectedFile.name,
      newName: trimmedNewName,
    });

    emitFileRenamed({
      oldPath: oldPathForRename,
      newPath: `${basePath}/${trimmedNewName}`,
      oldName: selectedFile.name,
      newName: trimmedNewName,
    });

    setIsRenameDialogOpen(false);
  };

  const handleDuplicate = async () => {
    if (!selectedFile || selectedFile.isDirectory) return; // Can only duplicate files
    try {
      const fileMetadata = getFileItem(selectedFile.path);
      const storeName = getStoreForFile(selectedFile.path, selectedFile);
      if (!fileMetadata?.uuid || !storeName) {
        console.error("Could not find the content of:", selectedFile.path);
        return;
      }

      await ensureFileContentLoaded(selectedFile.path, fileMetadata.uuid);
      const stored = await loadFileContent(fileMetadata.uuid, storeName);
      if (!stored) {
        console.error(
          "Could not retrieve content for duplication:",
          selectedFile.path
        );
        return;
      }
      const contentToCopy =
        stored.content instanceof ArrayBuffer
          ? new Blob([stored.content])
          : stored.content;

      const { base, extension } = splitFileName(selectedFile.name);
      const copyName = getFreeName(
        currentPath,
        `${base} ${t("apps.finder.defaultNames.copy")}${extension}`
      );
      const copyPath = `${currentPath === "/" ? "" : currentPath}/${copyName}`;

      // Use saveFile to create the duplicate
      await saveFile({
        name: copyName,
        path: copyPath,
        content: contentToCopy,
        type: selectedFile.type,
      });
    } catch (err) {
      console.error("Error duplicating file:", err);
    }
  };

  const handleRestore = () => {
    if (!selectedFile) return;
    // restoreFromTrash now expects the DisplayFileItem from the UI
    restoreFromTrash(selectedFile);
  };

  const handleNewFolder = useCallback(() => {
    // Find a unique default name
    let folderIndex = 0;
    let defaultName = t("apps.finder.defaultNames.untitledFolder");
    const basePath = currentPath === "/" ? "" : currentPath;
    let folderPath = `${basePath}/${defaultName}`;
    while (getFileItem(folderPath)) {
      folderIndex++;
      defaultName = `${t("apps.finder.defaultNames.untitledFolder")} ${folderIndex}`;
      folderPath = `${basePath}/${defaultName}`;
    }
    setNewFolderName(defaultName);
    setIsNewFolderDialogOpen(true);
  }, [currentPath, getFileItem, t]);

  const handleNewFolderSubmit = (name: string) => {
    if (!name || !name.trim()) return;
    const trimmedName = toFileName(name);
    const basePath = currentPath === "/" ? "" : currentPath;
    const newPath = `${basePath}/${trimmedName}`;

    // Use the createFolder function from the hook
    createFolder({ path: newPath, name: trimmedName });

    setIsNewFolderDialogOpen(false);
  };

  // Determine if folder creation (and thus file movement) is allowed in the current path
  const canCreateFolder =
    currentPath === "/Documents" ||
    currentPath === "/Images" ||
    currentPath === "/Books" ||
    currentPath.startsWith("/Documents/") ||
    currentPath.startsWith("/Images/") ||
    currentPath.startsWith("/Books/");

  // Get all root folders for the Go menu using fileStore
  // This will always show root folders regardless of current path
  const rootFolders = useMemo(() => {
    return getItemsInPath("/").reduce<
      { name: string; isDirectory: true; path: string; icon: string }[]
    >((acc, item) => {
      if (!item.isDirectory || item.path === "/Trash") {
        return acc;
      }
      acc.push({
        name: item.name,
        isDirectory: true,
        path: item.path,
        icon: item.icon || "/icons/default/directory.png",
      });
      return acc;
    }, []);
  }, [getItemsInPath]);

  // Add a new handler for rename requests
  const handleRenameRequest = (file: FileItem) => {
    // Only allow rename in paths where file creation is allowed
    if (!canCreateFolder) return;

    if (!canChangeItem(file)) return;

    // Set rename value and open the dialog
    setRenameValue(file.name);
    setIsRenameDialogOpen(true);
  };

  const handleItemContextMenu = (file: FileItem, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setContextMenuFile(file);
    if (!selectedFiles.includes(file.path)) {
      handleFileSelect(file);
    }
  };

  const handleBlankContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    setContextMenuPos({ x: e.clientX, y: e.clientY });
    setContextMenuFile(null);
  };

  // ------------------ Mobile long-press support (blank area) ------------------
  const blankLongPress = usePointerLongPress((event) => {
    // Check if the target is within a file item - if so, don't show blank context menu
    const target = event.target as HTMLElement;
    const fileItem = target.closest("[data-file-item]");
    if (fileItem) {
      return; // Let the file item handle its own context menu
    }

    setContextMenuPos({ x: event.clientX, y: event.clientY });
    setContextMenuFile(null);
  });
  const blankLongPressHandlers = {
    onMouseDown: blankLongPress.onMouseDown,
    onMouseMove: blankLongPress.onMouseMove,
    onMouseUp: blankLongPress.onMouseUp,
    onMouseLeave: blankLongPress.onMouseLeave,
    onTouchStart: blankLongPress.onTouchStart,
    onTouchMove: blankLongPress.onTouchMove,
    onTouchEnd: blankLongPress.onTouchEnd,
    onTouchCancel: blankLongPress.onTouchCancel,
  };

  // Inside component before return create two arrays
  const blankMenuItems: MenuItem[] = useMemo(
    () => [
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
              { label: t("apps.finder.contextMenu.date"), value: "date" },
              { label: t("apps.finder.contextMenu.size"), value: "size" },
              { label: t("apps.finder.contextMenu.kind"), value: "kind" },
            ],
          },
        ],
      },
      { type: "separator" },
      ...(currentPath === "/Trash"
        ? [
            {
              type: "item" as const,
              label: t("apps.finder.contextMenu.emptyTrash"),
              onSelect: handleEmptyTrash,
              disabled: trashItemsCount === 0,
            },
          ]
        : [
            {
              type: "item" as const,
              label: t("apps.finder.contextMenu.newFolder"),
              onSelect: handleNewFolder,
            },
          ]),
    ],
    [sortType, setSortType, currentPath, trashItemsCount, t, handleNewFolder]
  );

  const handleAddToDesktop = (file: FileItem) => {
    // Check if item is already an alias or is Desktop itself
    if (file.path.startsWith("/Desktop") || file.path === "/Desktop") {
      return;
    }

    // Check if an alias already exists for this target
    const desktopItems = getItemsInPath("/Desktop");
    let aliasExists = false;

    // Determine if this is an app or a file
    if (file.path.startsWith("/Applications/") && file.appId) {
      // Check if alias already exists for this app
      aliasExists = desktopItems.some(
        (item) =>
          item.aliasType === "app" &&
          item.aliasTarget === file.appId &&
          item.status === "active"
      );

      if (!aliasExists) {
        // It's an application - create a new fixed alias
        createAlias(file.path, file.name, "app", file.appId);
      }
    } else if (!file.isDirectory) {
      // Check if alias already exists for this file
      aliasExists = desktopItems.some(
        (item) =>
          item.aliasType === "file" &&
          item.aliasTarget === file.path &&
          item.status === "active"
      );

      if (!aliasExists) {
        // It's a file
        createAlias(file.path, file.name, "file");
      }
    }
  };

  const getDockAppId = (file: FileItem): string | undefined => {
    if (file.path.startsWith("/Applications/")) return file.appId;
    return file.aliasType === "app" ? file.aliasTarget : undefined;
  };

  const handleAddToDock = (file: FileItem) => {
    const id = getDockAppId(file);
    if (id) addDockItem({ type: "app", id });
  };

  const isDockable = (file: FileItem): boolean => !!getDockAppId(file);

  const isAlreadyInDock = (file: FileItem): boolean => {
    const id = getDockAppId(file);
    return !!id && hasDockItem(id);
  };

  const fileMenuItems = (file: FileItem): MenuItem[] => {
    const isTrashedItem = currentPath === "/Trash" || file.status === "trashed";

    return [
      {
        type: "item",
        label: t("apps.finder.contextMenu.open"),
        onSelect: () => handleFileOpen(file),
      },
      { type: "separator" },
      {
        type: "item",
        label: t("apps.finder.contextMenu.addToDesktop"),
        onSelect: () => handleAddToDesktop(file),
        disabled:
          file.isDirectory ||
          file.path.startsWith("/Desktop") ||
          file.path === "/Desktop",
      },
      {
        type: "item",
        label: t("common.dock.addToDock"),
        onSelect: () => handleAddToDock(file),
        disabled: !isDockable(file) || isAlreadyInDock(file),
      },
      { type: "separator" },
      {
        type: "item",
        label: t("apps.finder.contextMenu.rename"),
        onSelect: handleRename,
        disabled: !canChangeItem(file),
      },
      {
        type: "item",
        label: t("apps.finder.contextMenu.duplicate"),
        onSelect: handleDuplicate,
        disabled: file.isDirectory || !canChangeItem(file),
      },
      isTrashedItem
        ? {
            type: "item",
            label: t("apps.finder.contextMenu.putBack"),
            onSelect: () => restoreFromTrash(file),
          }
        : {
            type: "item",
            label: t("apps.finder.contextMenu.moveToTrash"),
            onSelect: () => trackedMoveToTrash(file),
            disabled: !canChangeItem(file),
          },
    ];
  };

  const [showSidebar, setShowSidebar] = useState(() => window.innerWidth >= 500);

  const sidebarItems = useMemo(() => {
    const visibleRootFolders = rootFolders.filter(
      (f) => !SIDEBAR_HIDDEN_FOLDERS.has(f.path)
    );

    // Order by the explicit list; unlisted folders keep their natural order
    // after the listed ones (stable sort).
    const orderRank = (path: string) => {
      const i = SIDEBAR_FOLDER_ORDER.indexOf(path);
      return i === -1 ? Number.MAX_SAFE_INTEGER : i;
    };
    visibleRootFolders.sort((a, b) => orderRank(a.path) - orderRank(b.path));

    const places = visibleRootFolders
      .map((f) => ({
        name: getTranslatedFolderNameFromName(f.name) || f.name,
        path: f.path,
        icon: f.icon,
        divider: false,
      }));
    return [
      { name: t("apps.finder.window.macintoshHd"), path: "/", icon: "/icons/default/disk.png", divider: true },
      ...places,
    ];
  }, [rootFolders, t]);

  const activeSidebarPath = useMemo(() => {
    if (currentPath === "/") return "/";
    const firstSegment = currentPath.split("/").filter(Boolean)[0];
    return "/" + firstSegment;
  }, [currentPath]);

  // Computed window title
  const windowTitle = useMemo(() => {
    if (currentPath === "/") {
      return t("apps.finder.window.macintoshHd");
    }
    // Get the last path segment and decode it
    const lastSegment = currentPath.split("/").filter(Boolean).pop() || "";
    try {
      const decodedName = decodeURIComponent(lastSegment);
      // Use localized folder name if available
      return (
        getTranslatedFolderNameFromName(decodedName) ||
        t("apps.finder.window.finder")
      );
    } catch {
      // Use localized folder name even if decode fails
      return (
        getTranslatedFolderNameFromName(lastSegment) ||
        t("apps.finder.window.finder")
      );
    }
  }, [currentPath, t]);

  // Drag handlers
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    // Only external drags, not moves inside Finder. Browsers list the files
    // themselves on drop only.
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // Check if we're leaving to a child element
    const relatedTarget = e.relatedTarget as Node | null;
    if (e.currentTarget.contains(relatedTarget)) {
      return;
    }
    setIsDraggingOver(false);
  };

  const handleDragEnd = () => {
    setIsDraggingOver(false);
  };

  const handleMouseLeave = () => {
    setIsDraggingOver(false);
  };

  return {
    // Translations
    t,
    // State
    isEmptyTrashDialogOpen,
    setIsEmptyTrashDialogOpen,
    isRenameDialogOpen,
    setIsRenameDialogOpen,
    renameValue,
    setRenameValue,
    isNewFolderDialogOpen,
    setIsNewFolderDialogOpen,
    newFolderName,
    setNewFolderName,
    isDraggingOver,
    storageSpace,
    contextMenuPos,
    setContextMenuPos,
    contextMenuFile,

    // Refs
    fileInputRef,

    // File system state
    currentPath,
    files,
    selectedFile,
    selectedFiles,
    selectionAnchorPath,
    isLoading,
    error,
    sortedFiles: filteredFiles,

    // Search
    searchQuery,
    setSearchQuery,

    // View and sort
    viewType,
    setViewType,
    sortType,
    setSortType,

    // Navigation
    navigateUp,
    navigateToPath,
    navigateBack,
    navigateForward,
    canNavigateBack,
    canNavigateForward,

    // File operations
    handleFileOpen,
    handleFileSelect,
    saveFile,
    renameFile: originalRenameFile,
    createFolder,
    moveFile,
    moveToTrash: trackedMoveToTrash,
    restoreFromTrash,
    emptyTrash,
    trashItemsCount,

    // Undo/redo for file operations
    undoFileOp,
    redoFileOp,
    canUndoFileOp,
    canRedoFileOp,

    // Handlers
    handleEmptyTrash,
    confirmEmptyTrash,
    handleNewWindow,
    handleFileDrop,
    handleFileMoved,
    handleDropToCurrentDirectory,
    handleImportFile,
    handleFileInputChange,
    handleRename,
    handleRenameSubmit,
    handleDuplicate,
    handleRestore,
    handleNewFolder,
    handleNewFolderSubmit,
    handleRenameRequest,
    handleItemContextMenu,
    handleBlankContextMenu,
    handleAddToDesktop,

    // Context menu
    blankMenuItems,
    fileMenuItems,
    blankLongPressHandlers,

    // Computed values
    canCreateFolder,
    rootFolders,
    windowTitle,

    // Sidebar
    showSidebar,
    setShowSidebar,
    sidebarItems,
    activeSidebarPath,

    // Drag handlers
    handleDragOver,
    handleDragLeave,
    handleDragEnd,
    handleMouseLeave,

    // Help items
    translatedHelpItems,

    // Helper functions
    getFileType: (file: FileItem) => getFileType(file, t),

    // Props passed through
    isWindowOpen,
    isForeground,
  };
}
