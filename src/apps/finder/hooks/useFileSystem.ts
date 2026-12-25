import { debug } from "@/utils/debug";
import { useState, useEffect, useCallback, useRef } from "react";
import { STORES, dbOperations } from "@/utils/indexedDB";
import { getNonFinderApps, AppId, getAppIconPath } from "@/config/appRegistry";
import { useLaunchApp } from "@/hooks/useLaunchApp";
import { useFilesStore, FileSystemItem } from "@/stores/useFilesStore";
import type { LaunchOriginRect } from "@/stores/useAppStore";
import { useFinderStore } from "@/stores/useFinderStore";
import { useFilesStoreShallow } from "@/stores/useFilesStore";
import {
  getStoreForFile,
  isImageFile,
  type StoredContent,
} from "@/utils/indexedDBOperations";
import { emptyTrash as deleteTrashedFiles } from "@/utils/emptyTrash";
import {
  moveToTrash as moveItemToTrash,
  restoreFromTrash as restoreItemFromTrash,
} from "@/utils/trashItems";
import { openVfsFile } from "@/utils/openVfsFile";
import i18n from "@/lib/i18n";
import { toast } from "sonner";
import {
  ExtendedDisplayFileItem,
  getParentPath,
  arePathArraysEqual,
  findExistingFolder,
  DEFAULT_FILE_PATHS,
  getFileTypeFromExtension,
} from "../utils/fileSystemHelpers";

// Interface for content stored in IndexedDB. The persisted shape is the shared
// StoredContent ({ name, content }); contentUrl is a runtime-only Blob URL.
interface DocumentContent extends StoredContent {
  contentUrl?: string; // URL for Blob content (managed temporarily)
}

// --- Helper Functions --- //

// Get icon based on FileSystemItem metadata
function getFileIcon(item: FileSystemItem): string {
  // Handle aliases/shortcuts first
  if (item.aliasType && item.aliasTarget) {
    if (item.aliasType === "app") {
      // For app aliases, resolve icon from app registry
      try {
        const iconPath = getAppIconPath(item.aliasTarget as AppId);
        if (iconPath) {
          return iconPath;
        }
      } catch (err) {
        console.warn(`[getFileIcon] Failed to resolve icon for app alias ${item.aliasTarget}:`, err);
      }
      return "/icons/default/application.png";
    } else if (item.aliasType === "file") {
      // For file aliases, resolve icon from target file
      const fileStore = useFilesStore.getState();
      const targetFile = fileStore.getItem(item.aliasTarget);
      if (targetFile) {
        // Recursively get icon for target (in case target is also an alias)
        return getFileIcon(targetFile);
      }
      return "/icons/default/file.png";
    }
  }

  // Use stored icon if available (but only if not an alias, since aliases should resolve)
  if (item.icon && item.icon.trim() !== "") {
    return item.icon;
  }

  if (item.isDirectory) {
    // Special handling for Trash icon based on content
    if (item.path === "/Trash") {
      // We need a way to know if trash is empty. We'll use local state for now.
      // This will be updated when trashItems state changes.
      return "/icons/trash-empty.png"; // Placeholder, will be updated by effect
    }
    return "/icons/directory.png";
  }

  switch (item.type) {
    case "png":
    case "jpg":
    case "jpeg":
    case "gif":
    case "webp":
    case "bmp":
      return "/icons/image.png";
    case "markdown":
    case "text":
      return "/icons/file-text.png";
    case "application": // Should ideally use item.icon from registry
      return item.icon || "/icons/file.png"; // Use item.icon if available
    default:
      return "/icons/file.png";
  }
}

const showNameTaken = (name: string) =>
  toast.error(i18n.t("apps.finder.messages.nameTaken", { name }));

const loggedInitializationPaths = new Set<string>();

// --- useFileSystem Hook --- //
interface UseFileSystemOptions {
  /**
   * Instance ID for multi-window support
   */
  instanceId?: string;
}

export function useFileSystem(
  initialPath: string = "/",
  options: UseFileSystemOptions = {}
) {
  const { instanceId } = options;

  // --------------------------------------------
  // Development-time logging (deduplicated)
  // --------------------------------------------
  if (
    import.meta.env?.MODE === "development" &&
    !loggedInitializationPaths.has(initialPath)
  ) {
    debug(`[useFileSystem] Hook initialized for path: ${initialPath}`);
    loggedInitializationPaths.add(initialPath);
  }

  // Finder store selectors
  const finderInstances = useFinderStore((state) => state.instances);
  const updateFinderInstance = useFinderStore((state) => state.updateInstance);
  const getViewTypeForPath = useFinderStore(
    (state) => state.getViewTypeForPath
  );
  const items = useFilesStore((state) =>
    state.libraryState === "loaded" ? state.items : null
  );
  const finderInstance = instanceId ? finderInstances[instanceId] : null;

  // Use instance-based state if available, otherwise use local state
  // When using instances, initialize local state from instance data if available
  const [localCurrentPath, setLocalCurrentPath] = useState(
    finderInstance?.currentPath || initialPath
  );
  const [localHistory, setLocalHistory] = useState<string[]>(
    finderInstance?.navigationHistory || [initialPath]
  );
  const [localHistoryIndex, setLocalHistoryIndex] = useState(
    finderInstance?.navigationIndex || 0
  );
  const [localSelectedFiles, setLocalSelectedFiles] = useState<string[]>(
    finderInstance?.selectedFiles ||
      (finderInstance?.selectedFile ? [finderInstance.selectedFile] : [])
  );
  const [localSelectionAnchorPath, setLocalSelectionAnchorPath] = useState<
    string | null
  >(finderInstance?.selectionAnchorPath || finderInstance?.selectedFile || null);
  const [localSelectedFilePath, setLocalSelectedFilePath] = useState<
    string | null
  >(finderInstance?.selectedFile || null);
  const [selectedFile, setSelectedFile] = useState<ExtendedDisplayFileItem>();

  // Determine which state to use
  const currentPath = finderInstance?.currentPath || localCurrentPath;
  const history = finderInstance?.navigationHistory || localHistory;
  const historyIndex = finderInstance?.navigationIndex || localHistoryIndex;
  const selectedFilePath = finderInstance?.selectedFile || localSelectedFilePath;
  const selectedFiles = finderInstance?.selectedFiles || localSelectedFiles;
  const selectionAnchorPath =
    finderInstance?.selectionAnchorPath || localSelectionAnchorPath;

  // State setters that work with both instance and local mode
  const setCurrentPath = useCallback(
    (path: string) => {
      if (instanceId && finderInstance) {
        const nextViewType = getViewTypeForPath(path);
        updateFinderInstance(instanceId, {
          currentPath: path,
          viewType: nextViewType,
        });
      } else {
        setLocalCurrentPath(path);
      }
    },
    [instanceId, finderInstance, updateFinderInstance, getViewTypeForPath]
  );

  const setHistory = useCallback(
    (updater: string[] | ((prev: string[]) => string[])) => {
      if (instanceId && finderInstance) {
        const newHistory =
          typeof updater === "function"
            ? updater(finderInstance.navigationHistory)
            : updater;
        updateFinderInstance(instanceId, { navigationHistory: newHistory });
      } else {
        setLocalHistory(updater);
      }
    },
    [instanceId, finderInstance, updateFinderInstance]
  );

  const setHistoryIndex = useCallback(
    (updater: number | ((prev: number) => number)) => {
      if (instanceId && finderInstance) {
        const newIndex =
          typeof updater === "function"
            ? updater(finderInstance.navigationIndex)
            : updater;
        updateFinderInstance(instanceId, { navigationIndex: newIndex });
      } else {
        setLocalHistoryIndex(updater);
      }
    },
    [instanceId, finderInstance, updateFinderInstance]
  );

  const syncSelectionState = useCallback(
    (
      primaryPath: string | null,
      paths: string[],
      anchorPath: string | null
    ) => {
      if (instanceId && finderInstance) {
        updateFinderInstance(instanceId, {
          selectedFile: primaryPath,
          selectedFiles: paths,
          selectionAnchorPath: anchorPath,
        });
      } else {
        setLocalSelectedFilePath(primaryPath);
        setLocalSelectedFiles(paths);
        setLocalSelectionAnchorPath(anchorPath);
      }
    },
    [instanceId, finderInstance, updateFinderInstance]
  );

  // A window saved open on a folder that is gone shows the nearest one left
  const folderToShow =
    finderInstance && items ? findExistingFolder(currentPath, items) : currentPath;
  useEffect(() => {
    if (!instanceId || !items || folderToShow === currentPath) return;
    const past: string[] = [];
    let navigationIndex = 0;
    history.forEach((path, index) => {
      const folder = findExistingFolder(path, items);
      if (past.at(-1) !== folder) past.push(folder);
      if (index === historyIndex) navigationIndex = past.length - 1;
    });
    updateFinderInstance(instanceId, {
      currentPath: folderToShow,
      navigationHistory: past,
      navigationIndex,
      viewType: getViewTypeForPath(folderToShow),
    });
  }, [
    currentPath,
    folderToShow,
    getViewTypeForPath,
    history,
    historyIndex,
    instanceId,
    items,
    updateFinderInstance,
  ]);

  // Local UI state (not persisted to store)
  const [files, setFiles] = useState<ExtendedDisplayFileItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>();
  const objectUrlsRef = useRef<Set<string>>(new Set());

  // Files store selectors (avoid broad store subscriptions)
  const {
    getItem: getFileItem,
    getItemsInPath,
    addItem: addFileItem,
    moveItem: moveFileItem,
    renameItem: renameFileItem,
    reset: resetFilesStore,
  } = useFilesStoreShallow((state) => ({
    getItem: state.getItem,
    getItemsInPath: state.getItemsInPath,
    addItem: state.addItem,
    moveItem: state.moveItem,
    renameItem: state.renameItem,
    reset: state.reset,
  }));
  const launchApp = useLaunchApp();
  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current.clear();
    };
  }, []);

  // --- REORDERED useCallback DEFINITIONS --- //

  // Define navigateToPath first
  const navigateToPath = useCallback(
    (path: string) => {
      const normalizedPath = path.startsWith("/") ? path : `/${path}`;
      setSelectedFile(undefined);
      syncSelectionState(null, [], null);
      if (normalizedPath !== currentPath) {
        setHistory((prev) => {
          const newHistory = prev.slice(0, historyIndex + 1);
          newHistory.push(normalizedPath);
          return newHistory;
        });
        setHistoryIndex((prev) => prev + 1);
        setCurrentPath(normalizedPath);
      }
    },
    [
      currentPath,
      historyIndex,
      syncSelectionState,
      setHistory,
      setHistoryIndex,
      setCurrentPath,
    ]
  );

  // Define loadFiles next
  const loadFiles = useCallback(async () => {
    setIsLoading(true);
    setError(undefined);

    try {
      let displayFiles: ExtendedDisplayFileItem[] = [];
      const nextObjectUrls = new Set<string>();

      // 1. Handle Virtual Directories
      if (currentPath === "/Applications") {
        displayFiles = getNonFinderApps().map((app) => ({
          name: app.name,
          isDirectory: false,
          path: `/Applications/${app.name}`,
          icon: app.icon,
          appId: app.id,
          type: "application",
        }));
      } else if (currentPath === "/Trash") {
        // 2. Handle Trash Directory (Uses fileStore)
        const itemsMetadata = getItemsInPath(currentPath);
        displayFiles = itemsMetadata.map((item) => ({
          ...item,
          icon: getFileIcon(item), // Get icon based on metadata
          modifiedAt: item.modifiedAt ? new Date(item.modifiedAt) : undefined,
        }));
      }
      // 3. Handle Real Directories (Uses useFilesStore)
      else {
        const itemsMetadata = getItemsInPath(currentPath);
        const visibleItemsMetadata =
          currentPath === "/Desktop"
            ? [
                {
                  path: "/",
                  name: "Macintosh HD",
                  isDirectory: true,
                  icon: "/icons/default/disk.png",
                  type: "directory",
                  status: "active" as const,
                },
                ...itemsMetadata,
              ]
            : itemsMetadata;
        // Map metadata to display items. Content fetching happens on open.
        displayFiles = visibleItemsMetadata.map((item) => ({
          ...item,
          icon: getFileIcon(item),
          appId: item.appId,
          modifiedAt: item.modifiedAt ? new Date(item.modifiedAt) : undefined,
        }));

        // --- START EDIT: Fetch content URLs for /Images path and its subdirectories ---
        if (currentPath === "/Images" || currentPath.startsWith("/Images/")) {
          displayFiles = await Promise.all(
            itemsMetadata.map(async (item) => {
              let contentUrl: string | undefined;
              if (!item.isDirectory && item.uuid) {
                try {
                  debug(
                    `[useFileSystem:loadFiles] Fetching content for ${item.name}, UUID: ${item.uuid}, type: ${item.type}`
                  );
                  const contentData = await dbOperations.get<DocumentContent>(
                    STORES.IMAGES,
                    item.uuid // Use UUID instead of name
                  );

                  if (contentData?.content instanceof Blob) {
                    debug(
                      `[useFileSystem:loadFiles] Found Blob content for ${item.name}, creating URL`
                    );
                    contentUrl = URL.createObjectURL(contentData.content);
                    nextObjectUrls.add(contentUrl);
                    debug(
                      `[useFileSystem:loadFiles] Created URL: ${contentUrl}`
                    );
                  } else {
                    debug(
                      `[useFileSystem:loadFiles] No Blob content found for ${item.name} with UUID ${item.uuid}`
                    );
                  }
                } catch (err) {
                  console.error(
                    `Error fetching image content for ${item.name} (UUID: ${item.uuid}):`,
                    err
                  );
                }
              }

              // Ensure the item type is properly set for image files
              const fileExt = item.name.split(".").pop()?.toLowerCase();
              const type = isImageFile(item) ? fileExt || item.type : item.type;

              return {
                ...item,
                icon: getFileIcon(item),
                appId: item.appId,
                contentUrl: contentUrl,
                type: type, // Ensure type is correctly set
                modifiedAt: item.modifiedAt
                  ? new Date(item.modifiedAt)
                  : undefined,
              };
            })
          );
        }
        // --- END EDIT ---
      }

      // Revoke stale object URLs from previous runs before replacing file list.
      objectUrlsRef.current.forEach((previousUrl) => {
        if (!nextObjectUrls.has(previousUrl)) {
          URL.revokeObjectURL(previousUrl);
        }
      });
      objectUrlsRef.current = nextObjectUrls;

      setFiles(displayFiles);
    } catch (err) {
      console.error("[useFileSystem] Error loading files:", err);
      setError(err instanceof Error ? err.message : "Failed to load files");
    } finally {
      setIsLoading(false);
    }
    // Add fileStore dependency to re-run if items change
  }, [
    currentPath,
    getItemsInPath,
  ]);

  // Define handleFileOpen
  const handleFileOpen = useCallback(
    async (file: ExtendedDisplayFileItem, launchOrigin?: LaunchOriginRect) => {
      // 0. Handle Aliases/Shortcuts first - resolve to target before processing
      // Handle nested aliases by resolving until we get to the actual target
      let currentFile = file;
      let resolved = false;
      const visitedPaths = new Set<string>();
      const maxDepth = 10; // Prevent infinite loops from circular aliases
      let depth = 0;
      
      while (!resolved && depth < maxDepth) {
        depth++;
          const fileMetadata = getFileItem(currentFile.path);
        if (fileMetadata?.aliasType && fileMetadata?.aliasTarget) {
          // Check for circular references
          if (visitedPaths.has(currentFile.path)) {
            console.warn(`[useFileSystem] Circular alias detected at ${currentFile.path}`);
            return;
          }
          visitedPaths.add(currentFile.path);
          
          if (fileMetadata.aliasType === "app") {
            // Launch app directly
            const appId = fileMetadata.aliasTarget as AppId;
            launchApp(appId, { launchOrigin });
            return;
          } else {
            // Open file - need to resolve the original file
            const targetPath = fileMetadata.aliasTarget;
            const targetFile = getFileItem(targetPath);
            
            if (!targetFile) {
              console.warn(`[useFileSystem] Target file not found: ${targetPath}`);
              return;
            }

            // Replace currentFile with target file and check if it's also an alias
            currentFile = {
              ...targetFile,
              icon: getFileIcon(targetFile),
              modifiedAt: targetFile.modifiedAt ? new Date(targetFile.modifiedAt) : undefined,
            } as ExtendedDisplayFileItem;
            // Continue loop to check if target is also an alias
          }
        } else {
          // Not an alias, use this file
          resolved = true;
        }
      }
      
      if (depth >= maxDepth) {
        console.warn(`[useFileSystem] Maximum alias resolution depth reached for ${file.path}`);
        return;
      }
      
      // Use the resolved file for the rest of the function
      file = currentFile;

      // 1. Handle Directories (Virtual and Real)
      if (file.isDirectory) {
        if (file.type === "directory" || file.type === "directory-virtual") {
          navigateToPath(file.path);
        }
        return;
      }

      // 2. Launch the app that handles this file

      openVfsFile(file, launchApp, launchOrigin);
    },
    [launchApp, navigateToPath, getFileItem]
  );

  // Load files whenever dependencies change
  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  // Re-run loadFiles when the file store's items change (e.g., move-to-trash, restore, empty-trash).
  // The loadFiles callback depends on stable function references from the store, so it won't
  // re-create when items mutate—this subscription bridges that gap.
  useEffect(() => {
    const unsubscribe = useFilesStore.subscribe((state, prevState) => {
      if (state.items !== prevState.items) {
        loadFiles();
      }
    });

    return unsubscribe;
  }, [loadFiles]);

  useEffect(() => {
    const filesByPath = new Map(files.map((file) => [file.path, file]));
    const nextSelectedFiles = selectedFiles.filter((path) => filesByPath.has(path));
    const nextPrimaryPath =
      selectedFilePath && filesByPath.has(selectedFilePath)
        ? selectedFilePath
        : nextSelectedFiles[0] ?? null;
    const nextAnchorPath =
      selectionAnchorPath && filesByPath.has(selectionAnchorPath)
        ? selectionAnchorPath
        : nextPrimaryPath;
    const nextSelectedFile = nextPrimaryPath
      ? filesByPath.get(nextPrimaryPath)
      : undefined;

    if (selectedFile?.path !== nextSelectedFile?.path) {
      setSelectedFile(nextSelectedFile);
    } else if (selectedFile !== nextSelectedFile) {
      setSelectedFile(nextSelectedFile);
    }

    if (
      !arePathArraysEqual(nextSelectedFiles, selectedFiles) ||
      nextPrimaryPath !== selectedFilePath ||
      nextAnchorPath !== selectionAnchorPath
    ) {
      syncSelectionState(nextPrimaryPath, nextSelectedFiles, nextAnchorPath);
    }
  }, [
    files,
    selectedFile,
    selectedFilePath,
    selectedFiles,
    selectionAnchorPath,
    syncSelectionState,
  ]);

  // --- handleFileSelect, Navigation Functions --- //
  const handleFileSelect = useCallback(
    (
      file: ExtendedDisplayFileItem | undefined,
      options?: {
        selectedPaths?: string[];
        anchorPath?: string | null;
      }
    ) => {
      const primaryPath = file?.path || null;
      const nextSelectedFiles =
        options?.selectedPaths || (primaryPath ? [primaryPath] : []);
      const nextAnchorPath =
        options?.anchorPath !== undefined
          ? options.anchorPath
          : primaryPath;

      setSelectedFile(file);
      syncSelectionState(primaryPath, nextSelectedFiles, nextAnchorPath);
    },
    [syncSelectionState]
  );
  const navigateUp = useCallback(() => {
    if (currentPath === "/") return;
    const parentPath = getParentPath(currentPath);
    navigateToPath(parentPath); // navigateToPath is defined above
  }, [currentPath, navigateToPath]);
  const navigateBack = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex(historyIndex - 1);
      setCurrentPath(history[historyIndex - 1]);
    }
  }, [history, historyIndex, setCurrentPath, setHistoryIndex]);
  const navigateForward = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(historyIndex + 1);
      setCurrentPath(history[historyIndex + 1]);
    }
  }, [history, historyIndex, setCurrentPath, setHistoryIndex]);
  const canNavigateBack = useCallback(() => historyIndex > 0, [historyIndex]);
  const canNavigateForward = useCallback(
    () => historyIndex < history.length - 1,
    [historyIndex, history]
  );

  // --- File Operations (Refactored) --- //

  const saveFile = useCallback(
    async (fileData: {
      path: string;
      name: string;
      content: string | Blob;
      type?: string;
      icon?: string;
    }) => {
      const { path, name, content } = fileData;
      debug(`[useFileSystem:saveFile] Attempting to save: ${path}`);
      setError(undefined);

      const isDirectory = false;
      const fileType = fileData.type || getFileTypeFromExtension(name);

      // Check if file already exists to preserve UUID
      const existingItem = getFileItem(path);
      const uuid = existingItem?.uuid;

      // 1. Create the full metadata object first
      const now = Date.now();

      // Calculate file size
      let fileSize: number;
      if (content instanceof Blob) {
        fileSize = content.size;
      } else if (typeof content === "string") {
        // Convert string to blob to get accurate byte size
        fileSize = new Blob([content]).size;
      } else {
        fileSize = 0;
      }

      const metadata: FileSystemItem = {
        path: path,
        name: name,
        isDirectory: isDirectory,
        type: fileType,
        status: "active", // Explicitly set status
        uuid: uuid, // Preserve existing UUID if updating
        // Set timestamps
        createdAt: existingItem?.createdAt || now,
        modifiedAt: now,
        // Include file size
        size: fileSize,
        // Now call getFileIcon with the complete metadata object
        icon:
          fileData.icon ||
          getFileIcon({
            path,
            name,
            isDirectory,
            type: fileType,
            status: "active",
          } as FileSystemItem),
      };

      // 2. Add/Update Metadata in FileStore (will generate UUID if new)
      try {
        debug(
          `[useFileSystem:saveFile] Updating metadata store for: ${path}`
        );
        // Pass the complete metadata object to addItem
        addFileItem(metadata);

        // Get the item again to get the UUID (in case it was newly generated)
        const savedItem = getFileItem(path);
        if (!savedItem?.uuid) {
          throw new Error("Failed to get UUID for saved item");
        }

        debug(
          `[useFileSystem:saveFile] Metadata store updated for: ${path} with UUID: ${savedItem.uuid}`
        );

        // 3. Save Content to IndexedDB using UUID
        debug(
          `[useFileSystem:saveFile] Determining store for path: ${path}`
        );
        const storeName = getStoreForFile(path, { name, type: fileType });
        debug(`[useFileSystem:saveFile] Selected store: ${storeName}`);
        if (storeName) {
          try {
            const contentToStore: DocumentContent = {
              name: name,
              content:
                storeName === STORES.BOOKS && content instanceof Blob
                  ? await content.arrayBuffer()
                  : content,
            };
            debug(
              `[useFileSystem:saveFile] Saving content to IndexedDB (${storeName}) with UUID: ${savedItem.uuid}`
            );
            await dbOperations.put<DocumentContent>(
              storeName,
              contentToStore,
              savedItem.uuid
            );
            debug(
              `[useFileSystem:saveFile] Content saved to IndexedDB with UUID: ${savedItem.uuid}`
            );
          } catch (err) {
            console.error(
              `[useFileSystem:saveFile] Error saving content to IndexedDB for ${path}:`,
              err
            );
            setError(`Failed to save file content for ${name}`);
          }
        } else {
          console.warn(
            `[useFileSystem:saveFile] No valid content store for path: ${path}`
          );
        }
      } catch (metaError) {
        console.error(
          `[useFileSystem:saveFile] Error updating metadata store for ${path}:`,
          metaError
        );
        setError(`Failed to save file metadata for ${name}`);
        return;
      }
    },
    [getFileItem, addFileItem]
  );

  const moveFile = useCallback(
    async (sourceFile: FileSystemItem, targetFolderPath: string) => {
      if (!sourceFile || sourceFile.isDirectory) {
        console.error(
          "[useFileSystem:moveFile] Invalid source file or attempting to move a directory"
        );
        setError("Cannot move this item");
        return false;
      }

      const targetFolder = getFileItem(targetFolderPath);
      if (!targetFolder || !targetFolder.isDirectory) {
        console.error(
          `[useFileSystem:moveFile] Target is not a valid directory: ${targetFolderPath}`
        );
        setError("Invalid target folder");
        return false;
      }

      // Determine new path
      const newPath = `${targetFolderPath}/${sourceFile.name}`;

      // Check if destination already exists
      if (getFileItem(newPath)) {
        console.error(
          `[useFileSystem:moveFile] A file with the same name already exists at destination: ${newPath}`
        );
        showNameTaken(sourceFile.name);
        return false;
      }

      try {
        // Determine source and target stores for content
        const sourcePath = sourceFile.path;
        const sourceStoreName = getStoreForFile(sourcePath, {
          name: sourceFile.name,
          type: sourceFile.type,
        });
        const targetStoreName = getStoreForFile(newPath, {
          name: sourceFile.name,
          type: sourceFile.type,
        });

        // If content needs to move between different stores
        if (
          sourceStoreName &&
          targetStoreName &&
          sourceStoreName !== targetStoreName &&
          sourceFile.uuid
        ) {
          // Get content from source store
          const content = await dbOperations.get<DocumentContent>(
            sourceStoreName,
            sourceFile.uuid // Use UUID
          );
          if (content) {
            // Save to target store
            await dbOperations.put<DocumentContent>(
              targetStoreName,
              content,
              sourceFile.uuid
            );
            // Delete from source store
            await dbOperations.delete(sourceStoreName, sourceFile.uuid);
          }
        }

        // Update metadata in file store
        moveFileItem(sourcePath, newPath);
        debug(
          `[useFileSystem:moveFile] Successfully moved ${sourcePath} to ${newPath}`
        );
        return true;
      } catch (err) {
        console.error(`[useFileSystem:moveFile] Error moving file: ${err}`);
        setError("Failed to move file");
        return false;
      }
    },
    [getFileItem, moveFileItem]
  );

  const renameFile = useCallback(
    async (oldPath: string, newName: string): Promise<boolean> => {
      const itemToRename = getFileItem(oldPath);
      if (!itemToRename) {
        console.error("Error: Item to rename not found in FileStore");
        setError("Failed to rename file");
        return false;
      }

      const parentPath = getParentPath(oldPath);
      const newPath = `${parentPath === "/" ? "" : parentPath}/${newName}`;

      if (getFileItem(newPath)) {
        showNameTaken(newName);
        return false;
      }

      // 1. Rename Metadata in FileStore (preserves UUID)
      renameFileItem(oldPath, newPath, newName);

      // 2. Update content metadata (name field) in IndexedDB if it's a file with content
      if (!itemToRename.isDirectory && itemToRename.uuid) {
        const storeName = getStoreForFile(oldPath, {
          name: itemToRename.name,
          type: itemToRename.type,
        });
        if (storeName) {
          try {
            const content = await dbOperations.get<DocumentContent>(
              storeName,
              itemToRename.uuid // Use UUID
            );
            if (content) {
              // Update the name field in the content
              await dbOperations.put<DocumentContent>(
                storeName,
                {
                  ...content,
                  name: newName,
                },
                itemToRename.uuid
              ); // Keep same UUID
            } else {
              console.warn(
                "Warning: Content not found in IndexedDB for renaming"
              );
            }
          } catch (err) {
            console.error("Error renaming file:", err);
            setError("Failed to rename file");
          }
        }
      }
      return true;
    },
    [getFileItem, renameFileItem]
  );

  // --- Create Folder --- //
  const createFolder = useCallback(
    (folderData: { path: string; name: string }) => {
      const { path, name } = folderData;
      if (getFileItem(path)) {
        showNameTaken(name);
        return;
      }
      const newFolderItem: Omit<FileSystemItem, "status"> = {
        path: path,
        name: name,
        isDirectory: true,
        type: "directory",
        icon: "/icons/directory.png",
      };
      addFileItem(newFolderItem);
      setError(undefined); // Clear previous error
    },
    [getFileItem, addFileItem]
  );

  const moveToTrash = useCallback(async (file: { path: string }) => {
    try {
      await moveItemToTrash(file.path);
    } catch (err) {
      console.error("Error moving content to trash:", err);
      setError("Failed to move content to trash");
    }
  }, []);

  const restoreFromTrash = useCallback(async (file: { path: string }) => {
    try {
      await restoreItemFromTrash(file.path);
    } catch (err) {
      console.error("Error restoring content from trash:", err);
      setError("Failed to restore content from trash");
    }
  }, []);

  const emptyTrash = useCallback(async () => {
    try {
      await deleteTrashedFiles();
    } catch (err) {
      console.error("Error clearing trash content from IndexedDB:", err);
      setError("Failed to empty trash storage.");
    }
  }, []);

  // --- Format File System (Refactored) --- //
  const formatFileSystem = useCallback(async () => {
    try {
      await Promise.all([
        dbOperations.clear(STORES.DOCUMENTS),
        dbOperations.clear(STORES.IMAGES),
        dbOperations.clear(STORES.BOOKS),
        dbOperations.clear(STORES.APPLETS),
        dbOperations.clear(STORES.TRASH),
        dbOperations.clear(STORES.CUSTOM_WALLPAPERS),
      ]);

      // Clear the size/timestamp sync flag so it will run again after reset
      localStorage.removeItem("ryos:file-size-timestamp-sync-v1");

      // Reset metadata store (this will trigger re-initialization with new UUIDs)
      resetFilesStore();

      // Re-initialization will happen automatically via the store's onRehydrateStorage
      // The default files will be loaded with new UUIDs by initializeLibrary

      setCurrentPath("/");
      setHistory(["/"]);
      setHistoryIndex(0);
      setSelectedFile(undefined);
      syncSelectionState(null, [], null);
      setError(undefined);
    } catch (err) {
      console.error("Error formatting file system:", err);
      setError("Failed to format file system");
    }
  }, [
    resetFilesStore,
    setCurrentPath,
    setHistory,
    setHistoryIndex,
    syncSelectionState,
  ]);

  // Calculate trash count based on store data
  const trashItemsCount = getItemsInPath("/Trash").length;

  // --- One-time sync for file sizes and timestamps --- //
  useEffect(() => {
    const syncFileSizesAndTimestamps = async () => {
      // Check if we've already done this sync
      const syncKey = "ryos:file-size-timestamp-sync-v1";
      if (localStorage.getItem(syncKey)) {
        return;
      }

      debug(
        "[useFileSystem] Starting one-time file size and timestamp sync..."
      );

      try {
        const fileStoreState = useFilesStore.getState();
        const allItems = Object.values(fileStoreState.items);

        // Process all files (not directories)
        for (const item of allItems) {
          if (!item.isDirectory && item.uuid && item.status === "active") {
            let updateNeeded = false;
            const updates: Partial<FileSystemItem> = {};

            // Calculate size if missing
            if (item.size === undefined || item.size === null) {
              const storeName = getStoreForFile(item.path, {
                name: item.name,
                type: item.type,
              });

              if (storeName) {
                try {
                  const content = await dbOperations.get<DocumentContent>(
                    storeName,
                    item.uuid
                  );

                  if (content?.content) {
                    let size: number;
                    if (content.content instanceof Blob) {
                      size = content.content.size;
                    } else if (content.content instanceof ArrayBuffer) {
                      size = content.content.byteLength;
                    } else if (typeof content.content === "string") {
                      // Convert string to blob to get accurate byte size
                      size = new Blob([content.content]).size;
                    } else {
                      size = 0;
                    }

                    updates.size = size;
                    updateNeeded = true;
                    debug(
                      `[useFileSystem] Updated size for ${item.path}: ${size} bytes`
                    );
                  }
                } catch (err) {
                  console.warn(
                    `[useFileSystem] Could not get content for ${item.path}:`,
                    err
                  );
                }
              }
            }

            // Set reasonable timestamps if missing
            if (!item.createdAt || !item.modifiedAt) {
              const now = Date.now();
              // For default files, use a date in the past
              const isDefaultFile = DEFAULT_FILE_PATHS.has(item.path);

              const baseTime = isDefaultFile
                ? now - 30 * 24 * 60 * 60 * 1000 // 30 days ago for default files
                : now;

              if (!item.createdAt) {
                updates.createdAt = baseTime;
                updateNeeded = true;
              }
              if (!item.modifiedAt) {
                updates.modifiedAt = baseTime;
                updateNeeded = true;
              }
            }

            // Apply updates if needed
            if (updateNeeded) {
              fileStoreState.addItem({
                ...item,
                ...updates,
              });
            }
          }
        }

        // Mark sync as complete
        localStorage.setItem(syncKey, "done");
        debug("[useFileSystem] File size and timestamp sync complete");
      } catch (err) {
        console.error(
          "[useFileSystem] Error during file size/timestamp sync:",
          err
        );
      }
    };

    // Run sync after a short delay to avoid blocking initial render
    const timer = setTimeout(syncFileSizesAndTimestamps, 500);
    return () => clearTimeout(timer);
  }, []); // Run once on mount

  return {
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
    trashItemsCount, // Provide count derived from store
    navigateBack,
    navigateForward,
    canNavigateBack,
    canNavigateForward,
    saveFile,
    setSelectedFile: handleFileSelect,
    renameFile,
    createFolder,
    formatFileSystem,
    moveFile,
  };
}
