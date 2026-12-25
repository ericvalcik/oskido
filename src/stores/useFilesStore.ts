import { create } from "zustand";
import { debug } from "@/utils/debug";
import { useStoreShallow } from "./helpers";
import { persist } from "zustand/middleware";
import { createDebouncedPersistStorage } from "@/utils/debouncedPersistStorage";
import { v4 as uuidv4 } from "uuid";
import { ensureIndexedDBInitialized } from "@/utils/indexedDB";
import {
  getStoreForFile,
  loadFileContent,
  saveFileContent,
  type StoredContent,
} from "@/utils/indexedDBOperations";
import { getAppBasicInfoList, resolveAppId } from "@/config/appRegistryData";
import { abortableFetch } from "@/utils/abortableFetch";

// Define the structure for a file system item (metadata)
export interface FileSystemItem {
  path: string; // Full path, unique identifier (e.g., "/Documents/My Folder/My File.txt")
  name: string; // Just the file/folder name (e.g., "My File.txt")
  isDirectory: boolean;
  icon?: string; // Optional: Specific icon override
  type?: string; // File type (e.g., 'text', 'png', 'folder') - derived if not folder
  appId?: string; // For launching applications or associated apps
  uuid?: string; // Unique identifier for content storage (only for files, not directories)
    // File properties
    size?: number; // File size in bytes (only for files, not directories)
    // Timestamp properties
    createdAt?: number; // Timestamp when file was created
    modifiedAt?: number; // Timestamp when file was last modified
    // Trash properties
    status: "active" | "trashed";
    originalPath?: string; // Path before being moved to trash
    deletedAt?: number; // Timestamp when moved to trash
    // Alias/shortcut properties
    aliasTarget?: string; // Path or appId that the alias points to
    aliasType?: "file" | "app"; // What the alias points to
  // Bundled defaults: where to fetch the content the first time it is needed
  assetPath?: string;
  // Content is NOT stored here, only metadata
}

// Define a type for JSON file entries
interface FileSystemItemData extends Omit<FileSystemItem, "status"> {
  content?: string; // For documents
}

// Define the JSON structure
interface FileSystemData {
  directories: FileSystemItemData[];
  files: FileSystemItemData[];
}

const REQUIRED_ROOT_DIRECTORIES: FileSystemItemData[] = [
  {
    path: "/Downloads",
    name: "Downloads",
    isDirectory: true,
    type: "directory",
    icon: "/icons/default/downloads.png",
  },
];

type LibraryState = "uninitialized" | "loaded" | "cleared";

// Define the state structure
interface FilesStoreState {
  items: Record<string, FileSystemItem>; // path -> item map
  libraryState: LibraryState;
  /** Apps that got a desktop shortcut once; a deleted shortcut stays deleted. */
  offeredShortcuts: string[];
  // Actions
  addItem: (item: Omit<FileSystemItem, "status">) => void; // Status defaults to active
  removeItem: (path: string, permanent?: boolean) => void; // Add flag for permanent deletion
  restoreItem: (path: string) => void;
  emptyTrash: () => string[]; // Returns UUIDs of items whose content should be deleted
  renameItem: (oldPath: string, newPath: string, newName: string) => void;
  moveItem: (sourcePath: string, destinationPath: string) => boolean; // Add moveItem method
  getItemsInPath: (path: string) => FileSystemItem[];
  getItem: (path: string) => FileSystemItem | undefined;
  getTrashItems: () => FileSystemItem[]; // Helper to get all trashed items
  createAlias: (
    targetPath: string,
    aliasName: string,
    aliasType: "file" | "app",
    targetAppId?: string
  ) => void; // Create an alias/shortcut in /Desktop
  reset: () => void;
  initializeLibrary: () => Promise<void>;
  /** Ensure all root directories from filesystem.json exist in the store */
  syncRootDirectoriesFromDefaults: () => Promise<void>;
  /** Ensure default desktop app shortcuts exist (user can add more). */
  ensureDefaultDesktopShortcuts: () => Promise<void>;
}

// ============================================================================
// CACHING & PRELOADING SYSTEM
// ============================================================================

// In-memory cache for JSON data to avoid repeated fetches
let cachedFileSystemData: FileSystemData | null = null;
let fileSystemDataPromise: Promise<FileSystemData | null> | null = null;

// Preload status tracking
let preloadStarted = false;

function withRequiredRootDirectories(
  data: FileSystemData | null
): FileSystemData {
  const directories = [...(data?.directories ?? [])];

  for (const requiredDir of REQUIRED_ROOT_DIRECTORIES) {
    const alreadyExists = directories.some((dir) => dir.path === requiredDir.path);
    if (!alreadyExists) {
      directories.push(requiredDir);
    }
  }

  return { directories, files: data?.files ?? [] };
}

function createDefaultItems(
  data: FileSystemData
): Record<string, FileSystemItem> {
  const now = Date.now();
  return Object.fromEntries(
    [...data.directories, ...data.files].map(({ content: _content, ...item }) => [
      item.path,
      {
        ...item,
        status: "active" as const,
        uuid: item.isDirectory ? undefined : uuidv4(),
        createdAt: now,
        modifiedAt: now,
      },
    ])
  );
}

/**
 * Preload filesystem data early (can be called before React mounts).
 * This starts fetching JSON files in parallel without blocking.
 * Call this as early as possible in your app's entry point.
 */
export function preloadFileSystemData(): void {
  if (preloadStarted) return;
  preloadStarted = true;
  
  // Start fetching the default file list (non-blocking)
  loadDefaultFiles();
}

// Function to load default files from JSON (with caching)
async function loadDefaultFiles(): Promise<FileSystemData | null> {
  // Return cached data immediately if available
  if (cachedFileSystemData) {
    return cachedFileSystemData;
  }
  
  // Return existing promise if fetch is in progress (deduplication)
  if (fileSystemDataPromise) {
    return fileSystemDataPromise;
  }
  
  // Start new fetch
  fileSystemDataPromise = (async () => {
    try {
      const res = await abortableFetch("/data/filesystem.json", {
        timeout: 15000,
        retry: { maxAttempts: 2, initialDelayMs: 500 },
      });
      const data = await res.json();
      cachedFileSystemData = data as FileSystemData;
      return cachedFileSystemData;
    } catch (err) {
      console.error("Failed to load filesystem.json", err);
      return null;
    } finally {
      fileSystemDataPromise = null;
    }
  })();
  
  return fileSystemDataPromise;
}

// Helper function to get parent path
const getParentPath = (path: string): string => {
  if (path === "/") return "/";
  const parts = path.split("/").filter(Boolean);
  if (parts.length <= 1) return "/"; // Parent of /Documents is /
  return "/" + parts.slice(0, -1).join("/");
};

type PathQueryCache = {
  itemsRef: Record<string, FileSystemItem> | null;
  activeChildrenByParent: Map<string, FileSystemItem[]>;
  trashedItems: FileSystemItem[];
};

const pathQueryCache: PathQueryCache = {
  itemsRef: null,
  activeChildrenByParent: new Map(),
  trashedItems: [],
};

const rebuildPathQueryCache = (items: Record<string, FileSystemItem>) => {
  const activeChildrenByParent = new Map<string, FileSystemItem[]>();
  const trashedItems: FileSystemItem[] = [];

  for (const item of Object.values(items)) {
    if (item.status === "trashed") {
      trashedItems.push(item);
      continue;
    }

    if (item.status !== "active" || item.path === "/") {
      continue;
    }

    const parentPath = getParentPath(item.path);
    const existingBucket = activeChildrenByParent.get(parentPath);
    if (existingBucket) {
      existingBucket.push(item);
    } else {
      activeChildrenByParent.set(parentPath, [item]);
    }
  }

  pathQueryCache.itemsRef = items;
  pathQueryCache.activeChildrenByParent = activeChildrenByParent;
  pathQueryCache.trashedItems = trashedItems;
};

const ensurePathQueryCache = (items: Record<string, FileSystemItem>) => {
  if (pathQueryCache.itemsRef !== items) {
    rebuildPathQueryCache(items);
  }
};

// Fetches in progress, so opening the same file twice only downloads it once
const loadingAssets = new Map<string, Promise<boolean>>();

/**
 * Make sure a file's content is in IndexedDB, fetching bundled defaults the
 * first time they are needed. The item remembers its asset, so this also works
 * after the file was renamed, moved or restored from the Trash.
 * Returns false when there is no content to be had.
 */
export async function ensureFileContentLoaded(
  filePath: string,
  uuid: string
): Promise<boolean> {
  const inProgress = loadingAssets.get(uuid);
  if (inProgress) return inProgress;

  const loading = loadFileContentOnce(filePath, uuid)
    .catch((err) => {
      console.error(`[FilesStore] Error loading content for ${filePath}:`, err);
      return false;
    })
    .finally(() => loadingAssets.delete(uuid));
  loadingAssets.set(uuid, loading);
  return loading;
}

async function loadFileContentOnce(
  filePath: string,
  uuid: string
): Promise<boolean> {
  const item = useFilesStore.getState().items[filePath];
  const storeName = getStoreForFile(filePath, item);
  if (!storeName) return false;
  if (await loadFileContent(uuid, storeName)) return true;

  const assetPath =
    item?.assetPath ??
    (await loadDefaultFiles())?.files.find((file) => file.path === filePath)
      ?.assetPath;
  if (!assetPath) return false;

  const response = await abortableFetch(assetPath, {
    timeout: 20000,
    retry: { maxAttempts: 2, initialDelayMs: 500 },
  });
  await saveFileContent(
    uuid,
    item?.name ?? filePath.split("/").pop() ?? filePath,
    await response.blob(),
    storeName
  );
  return true;
}

// Save default file contents into IndexedDB using generated UUIDs
// Only text is saved right away; binary assets are fetched when first opened
async function saveDefaultContents(
  files: FileSystemItemData[],
  items: Record<string, FileSystemItem>
) {
  const textFiles = files.filter((file) => file.content);
  if (textFiles.length === 0) return;
  
  let db: IDBDatabase | null = null;
  
  try {
    db = await ensureIndexedDBInitialized();
    
    // Group files by store for batch operations
    const filesByStore = new Map<string, { file: FileSystemItemData; uuid: string }[]>();
    
    for (const file of textFiles) {
      const meta = items[file.path];
      const uuid = meta?.uuid;
      if (!uuid) continue;

      const storeName = getStoreForFile(file.path, file);
      if (!storeName) continue;

      if (!filesByStore.has(storeName)) {
        filesByStore.set(storeName, []);
      }
      filesByStore.get(storeName)!.push({ file, uuid });
    }
    
    // Process each store with batched operations
    for (const [storeName, storeFiles] of filesByStore) {
      // First, check which UUIDs already exist (batch read)
      const existingUUIDs = new Set<string>();
      await new Promise<void>((resolve) => {
        const tx = db!.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        let completed = 0;
        
        for (const { uuid } of storeFiles) {
          const req = store.get(uuid);
          req.onsuccess = () => {
            if (req.result) existingUUIDs.add(uuid);
            completed++;
            if (completed === storeFiles.length) resolve();
          };
          req.onerror = () => {
            completed++;
            if (completed === storeFiles.length) resolve();
          };
        }
        
        if (storeFiles.length === 0) resolve();
      });
      
      // Filter out existing files and batch write new ones
      const newFiles = storeFiles.filter(({ uuid }) => !existingUUIDs.has(uuid));
      if (newFiles.length === 0) continue;
      
      // Batch write in a single transaction
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        
        for (const { file, uuid } of newFiles) {
          if (file.content) {
            store.put({ name: file.name, content: file.content } as StoredContent, uuid);
          }
        }
        
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  } catch (err) {
    console.error("[FilesStore] Error saving default contents:", err);
  } finally {
    // Bug fix: Ensure db is always closed, even on errors
    if (db) {
      db.close();
    }
  }
}

// Function to generate an empty initial state (just for typing)
const getEmptyFileSystemState = (): Record<string, FileSystemItem> => ({});

const STORE_VERSION = 17; // Remember which desktop shortcuts were offered
const STORE_NAME = "ryos:files";

const REMOVED_ROOT_FOLDERS = ["/Music", "/Videos", "/Sites", "/Applets", "/Books"];

/** The EPUB that older builds put in every library, as opposed to a visitor's own file. */
function isRemovedDefaultBook(path: string, item: FileSystemItem): boolean {
  return (
    path === "/Books/Meditations - Marcus Aurelius.epub" &&
    item.size === 1378157
  );
}

/**
 * v15/v16: drop entries that belong to removed apps. Folders that still hold
 * the user's own files, active or trashed, are kept as ordinary folders.
 */
export function dropRemovedAppItems(
  items: Record<string, FileSystemItem>
): Record<string, FileSystemItem> {
  const kept = Object.entries(items).filter(([path, item]) => {
    if (isRemovedDefaultBook(path, item)) return false;
    if (item.aliasType === "app" && !resolveAppId(item.aliasTarget ?? "")) {
      return false;
    }
    const hiddenOnThemes = (item as { hiddenOnThemes?: string[] })
      .hiddenOnThemes;
    return !hiddenOnThemes?.includes("macosx");
  });

  const result = Object.fromEntries(kept);
  for (const folder of REMOVED_ROOT_FOLDERS) {
    const item = result[folder];
    if (!item) continue;
    if (kept.some(([path]) => path.startsWith(`${folder}/`))) {
      result[folder] = { ...item, type: "directory" };
    } else {
      delete result[folder];
    }
  }
  return result;
}

type PersistedFiles = {
  items: Record<string, FileSystemItem>;
  libraryState?: LibraryState;
};

function migrateBeforeV8(
  persistedState: unknown,
  version: number
): PersistedFiles {
  if (version < 5) {
    const oldState = persistedState as {
      items: Record<string, FileSystemItem>;
      libraryState?: LibraryState;
    };
    const newState: Record<string, FileSystemItem> = {};

    for (const path in oldState.items) {
      const oldItem = oldState.items[path];
      newState[path] = {
        ...oldItem,
        status: oldItem.status || "active", // Add default status
        // Add UUID for files that don't have one
        uuid:
          !oldItem.isDirectory && !oldItem.uuid ? uuidv4() : oldItem.uuid,
      };
    }
    // Ensure /Trash exists with active status
    if (!newState["/Trash"]) {
      newState["/Trash"] = {
        path: "/Trash",
        name: "Trash",
        isDirectory: true,
        type: "directory",
        icon: "/icons/trash-empty.png",
        status: "active",
      };
    }

    // IMPORTANT: For migrations from older versions without libraryState,
    // we should assume the library is already loaded if there are ANY items
    // (including just the Trash directory). This prevents accidental re-initialization
    // that would override user data with defaults.
    const hasAnyItems = Object.keys(newState).length > 0;

    return {
      items: newState,
      libraryState: (oldState.libraryState ||
        (hasAnyItems ? "loaded" : "uninitialized")) as LibraryState,
    };
  }

  if (version < 6) {
    const oldState = persistedState as {
      items: Record<string, FileSystemItem>;
      libraryState?: LibraryState;
    };
    const newState: Record<string, FileSystemItem> = {};
    const now = Date.now();

    for (const path in oldState.items) {
      const oldItem = oldState.items[path];
      newState[path] = {
        ...oldItem,
        // Add timestamps to existing items
        createdAt: oldItem.createdAt || oldItem.deletedAt || now,
        modifiedAt: oldItem.modifiedAt || oldItem.deletedAt || now,
      };
    }

    return {
      items: newState,
      libraryState: oldState.libraryState || "loaded",
    };
  }

  if (version < 7) {
    const oldState = persistedState as {
      items: Record<string, FileSystemItem>;
      libraryState?: LibraryState;
    };
    const newState: Record<string, FileSystemItem> = {};

    for (const path in oldState.items) {
      const oldItem = oldState.items[path];
      newState[path] = {
        ...oldItem,
        // Size will be updated on next save for existing files
        size: oldItem.size || undefined,
      };
    }

    return {
      items: newState,
      libraryState: oldState.libraryState || "loaded",
    };
  }

  return persistedState as PersistedFiles;
}

const initialFilesData: Pick<
  FilesStoreState,
  "items" | "libraryState" | "offeredShortcuts"
> = {
  items: getEmptyFileSystemState(),
  libraryState: "uninitialized",
  offeredShortcuts: [],
};

export const useFilesStore = create<FilesStoreState>()(
  persist(
    (set, get) => ({
      ...initialFilesData,

      addItem: (itemData) => {
        // Add item with default 'active' status and UUID for files
        const now = Date.now();
        const newItem: FileSystemItem = {
          ...itemData,
          status: "active",
          // Preserve existing UUID if passed, otherwise generate new one for files (not directories)
          uuid: itemData.uuid || (!itemData.isDirectory ? uuidv4() : undefined),
          // Set timestamps
          createdAt: itemData.createdAt || now,
          modifiedAt: itemData.modifiedAt || now,
        };
        debug(`[FilesStore:addItem] Attempting to add:`, newItem); // Log item being added
        set((state) => {
          const parentPath = getParentPath(newItem.path);
          if (
            parentPath !== "/" &&
            (!state.items[parentPath] ||
              !state.items[parentPath].isDirectory ||
              state.items[parentPath].status === "trashed")
          ) {
            console.warn(
              `[FilesStore] Cannot add item. Parent directory "${parentPath}" does not exist or is trashed.`
            );
            return state;
          }

          // Check if item already exists
          const existingItem = state.items[newItem.path];
          if (existingItem) {
            // Update existing item, preserving UUID and createdAt
            debug(
              `[FilesStore] Updating existing item at path "${newItem.path}"`
            );
            const updatedItem: FileSystemItem = {
              ...existingItem,
              ...newItem,
              uuid: existingItem.uuid || newItem.uuid, // Preserve existing UUID
              createdAt: existingItem.createdAt || newItem.createdAt, // Preserve original creation time
              modifiedAt: newItem.modifiedAt || now, // Always update modification time
            };

            return {
              items: { ...state.items, [newItem.path]: updatedItem },
              libraryState: "loaded",
            };
          }

          // Add new item
          const updatedItems = { ...state.items, [newItem.path]: newItem };

          // Update trash icon if adding to trash (shouldn't happen via addItem, but safety check)
          if (
            parentPath === "/Trash" &&
            state.items["/Trash"]?.icon !== "/icons/trash-full.png"
          ) {
            updatedItems["/Trash"] = {
              ...state.items["/Trash"],
              icon: "/icons/trash-full.png",
            };
          }
          debug(
            `[FilesStore:addItem] Successfully added: ${newItem.path}`
          ); // Log success
          return { items: updatedItems, libraryState: "loaded" };
        });
      },

      // Modified removeItem: Marks as trashed by default, permanently deletes if flag set or already trashed
      removeItem: (path, permanent = false) => {
        set((state) => {
          const itemToRemove = state.items[path];
          if (!itemToRemove) {
            console.warn(
              `[FilesStore] Cannot remove item. Path "${path}" does not exist.`
            );
            return state; // Item doesn't exist
          }

          const newItems = { ...state.items };
          const itemsToDelete = [path];
          const deletedContentPaths: string[] = []; // Track paths of deleted file content

          // If it's a directory, find all children
          if (itemToRemove.isDirectory) {
            Object.keys(newItems).forEach((itemPath) => {
              if (itemPath.startsWith(path + "/")) {
                itemsToDelete.push(itemPath);
              }
            });
          }

          // Determine if this is a permanent deletion or move to trash
          const isPermanentDelete =
            permanent || itemToRemove.status === "trashed";

          itemsToDelete.forEach((p) => {
            const currentItem = newItems[p];
            if (!currentItem) return;

            if (isPermanentDelete) {
              // Actually delete metadata
              if (!currentItem.isDirectory) {
                deletedContentPaths.push(p); // Mark content for deletion by hook
              }
              delete newItems[p];
            } else if (currentItem.status === "active") {
              // Mark as trashed
              newItems[p] = {
                ...currentItem,
                status: "trashed",
                originalPath: p,
                deletedAt: Date.now(),
              };
            }
          });

          // Update trash icon state
          const trashIsEmpty = Object.values(newItems).every(
            (item) => item.status !== "trashed"
          );
          if (newItems["/Trash"]) {
            newItems["/Trash"] = {
              ...newItems["/Trash"],
              icon: trashIsEmpty
                ? "/icons/trash-empty.png"
                : "/icons/trash-full.png",
            };
          }

          return { items: newItems };
        });
        // Note: We don't return deletedContentPaths here, hook needs to manage content separately
      },

      restoreItem: (path) => {
        set((state) => {
          const itemToRestore = state.items[path];
          if (!itemToRestore || itemToRestore.status !== "trashed") {
            console.warn(
              `[FilesStore] Cannot restore item. Path "${path}" not found or not in trash.`
            );
            return state;
          }

          const newItems = { ...state.items };
          const itemsToRestore = [path];

          // A file from a trashed folder needs its folder back to be visible
          for (
            let folder = getParentPath(path);
            newItems[folder]?.status === "trashed";
            folder = getParentPath(folder)
          ) {
            itemsToRestore.push(folder);
          }

          // If it's a directory, find all children marked as trashed *within this original path*
          if (itemToRestore.isDirectory) {
            Object.keys(newItems).forEach((itemPath) => {
              if (
                itemPath.startsWith(path + "/") &&
                newItems[itemPath]?.status === "trashed"
              ) {
                itemsToRestore.push(itemPath);
              }
            });
          }

          itemsToRestore.forEach((p) => {
            const currentItem = newItems[p];
            if (currentItem && currentItem.status === "trashed") {
              newItems[p] = {
                ...currentItem,
                status: "active",
                originalPath: undefined,
                deletedAt: undefined,
              };
            }
          });

          // Update trash icon state
          const trashIsEmpty = Object.values(newItems).every(
            (item) => item.status !== "trashed"
          );
          if (newItems["/Trash"]) {
            newItems["/Trash"] = {
              ...newItems["/Trash"],
              icon: trashIsEmpty
                ? "/icons/trash-empty.png"
                : "/icons/trash-full.png",
            };
          }

          return { items: newItems };
        });
      },

      emptyTrash: () => {
        const trashedItems = get().getTrashItems();
        const contentUUIDsToDelete: string[] = [];
        trashedItems.forEach((item) => {
          get().removeItem(item.path, true); // Call internal remove with permanent flag
          if (!item.isDirectory && item.uuid) {
            contentUUIDsToDelete.push(item.uuid); // Collect UUIDs for content deletion
          }
        });
        return contentUUIDsToDelete; // Return UUIDs of files whose content should be deleted
      },

      renameItem: (oldPath, newPath, newName) => {
        set((state) => {
          const itemToRename = state.items[oldPath];
          // Only allow renaming active items
          if (!itemToRename || itemToRename.status !== "active") {
            console.warn(
              `[FilesStore] Cannot rename item. Path "${oldPath}" not found or not active.`
            );
            return state;
          }
          if (state.items[newPath]) {
            console.warn(
              `[FilesStore] Cannot rename item. New path "${newPath}" already exists.`
            );
            return state;
          }

          const newItems = { ...state.items };
          delete newItems[oldPath]; // Remove old entry

          const updatedItem = { ...itemToRename, path: newPath, name: newName };
          newItems[newPath] = updatedItem;

          // If it's a directory, rename all children paths (including trashed ones within)
          if (itemToRename.isDirectory) {
            Object.keys(state.items).forEach((itemPath) => {
              if (itemPath.startsWith(oldPath + "/")) {
                const relativePath = itemPath.substring(oldPath.length);
                const childNewPath = newPath + relativePath;
                const childItem = state.items[itemPath];
                delete newItems[itemPath];
                // Update originalPath if the child is trashed
                const updatedOriginalPath =
                  childItem.status === "trashed" ? childNewPath : undefined;
                newItems[childNewPath] = {
                  ...childItem,
                  path: childNewPath,
                  originalPath: updatedOriginalPath,
                };
              }
            });
          }

          return { items: newItems };
        });
      },

      moveItem: (sourcePath, destinationPath) => {
        let success = false;
        set((state) => {
          const sourceItem = state.items[sourcePath];
          if (!sourceItem || sourceItem.status !== "active") {
            console.warn(
              `[FilesStore] Cannot move item. Source path "${sourcePath}" not found or not active.`
            );
            return state;
          }

          const destinationParent = getParentPath(destinationPath);
          if (
            !state.items[destinationParent] ||
            !state.items[destinationParent].isDirectory
          ) {
            console.warn(
              `[FilesStore] Cannot move item. Destination parent "${destinationParent}" not found or not a directory.`
            );
            return state;
          }

          if (state.items[destinationPath]) {
            console.warn(
              `[FilesStore] Cannot move item. Destination path "${destinationPath}" already exists.`
            );
            return state;
          }

          // Check if we're trying to move a directory to its own subdirectory
          if (
            sourceItem.isDirectory &&
            destinationPath.startsWith(sourcePath + "/")
          ) {
            console.warn(
              `[FilesStore] Cannot move directory into its own subdirectory.`
            );
            return state;
          }

          const newItems = { ...state.items };

          // Remove source entry
          delete newItems[sourcePath];

          // Add destination entry
          const movedItem = { ...sourceItem, path: destinationPath };
          newItems[destinationPath] = movedItem;

          // If it's a directory, move all its children
          if (sourceItem.isDirectory) {
            Object.keys(state.items).forEach((itemPath) => {
              if (itemPath.startsWith(sourcePath + "/")) {
                const relativePath = itemPath.substring(sourcePath.length);
                const childNewPath = destinationPath + relativePath;
                const childItem = state.items[itemPath];

                delete newItems[itemPath];

                newItems[childNewPath] = {
                  ...childItem,
                  path: childNewPath,
                };
              }
            });
          }

          success = true;
          return { items: newItems };
        });

        return success;
      },

      getItemsInPath: (path) => {
        const currentItems = get().items;
        ensurePathQueryCache(currentItems);

        if (path === "/Trash") {
          return pathQueryCache.trashedItems.slice();
        }

        return (pathQueryCache.activeChildrenByParent.get(path) || []).slice();
      },

      getItem: (path) => get().items[path],

      getTrashItems: () => {
        const currentItems = get().items;
        ensurePathQueryCache(currentItems);
        return pathQueryCache.trashedItems.slice();
      },

      createAlias: (targetPath, aliasName, aliasType, targetAppId) => {
        set((state) => {
          // Ensure /Desktop directory exists
          if (!state.items["/Desktop"] || !state.items["/Desktop"].isDirectory) {
            console.warn(
              "[FilesStore] Cannot create alias. /Desktop directory does not exist."
            );
            return state;
          }

          const newItems: Record<string, FileSystemItem> = { ...state.items };

          // Get the original item to copy icon/name from
          let originalItem: FileSystemItem | undefined;
          let icon: string | undefined;
          let name: string = aliasName;

          if (aliasType === "app" && targetAppId) {
            // For apps, don't set icon here - let Desktop component resolve it via getAppIconPath
            icon = undefined;
          } else {
            // For files, get from the file system
            originalItem = state.items[targetPath];
            if (originalItem) {
              icon = originalItem.icon;
              // Use original name if aliasName not provided
              if (!aliasName || aliasName === originalItem.name) {
                name = originalItem.name;
              }
            } else {
              icon = "/icons/default/file.png";
            }
          }

          // Create unique alias path
          const aliasPath = `/Desktop/${name}`;
          let finalAliasPath = aliasPath;
          let counter = 1;

          const isActiveAtPath = (path: string): boolean => {
            const existing = newItems[path];
            return !!existing && existing.status === "active";
          };

          // If there is a trashed item at the base alias path, permanently
          // free that path so a new alias can reuse the original name.
          const existingAtAliasPath = newItems[aliasPath];
          if (existingAtAliasPath && existingAtAliasPath.status === "trashed") {
            delete newItems[aliasPath];
          }

          // Ensure unique name, only considering active items
          while (isActiveAtPath(finalAliasPath)) {
            const ext = name.includes(".")
              ? `.${name.split(".").pop()}`
              : "";
            const baseName = ext ? name.slice(0, -ext.length) : name;
            finalAliasPath = `/Desktop/${baseName} ${counter}${ext}`;
            counter++;
          }

          const now = Date.now();
          const aliasItem: FileSystemItem = {
            path: finalAliasPath,
            name: finalAliasPath.split("/").pop() || name,
            isDirectory: false,
            icon: icon,
            type: aliasType === "app" ? "application" : originalItem?.type || "alias",
            aliasTarget: aliasType === "app" && targetAppId ? targetAppId : targetPath,
            aliasType: aliasType,
            appId: aliasType === "app" ? targetAppId : undefined,
            status: "active",
            createdAt: now,
            modifiedAt: now,
          };

          return {
            items: {
              ...newItems,
              [finalAliasPath]: aliasItem,
            },
          };
        });
      },

      initializeLibrary: async () => {
        if (get().libraryState !== "uninitialized") return;

        const loaded = await loadDefaultFiles();
        const data = withRequiredRootDirectories(loaded);
        // Anything saved while the defaults were loading wins over them
        const items = { ...createDefaultItems(data), ...get().items };

        // Without the defaults, stay uninitialized so the next start retries
        set({ items, libraryState: loaded ? "loaded" : get().libraryState });
        if (!loaded) return;

        await saveDefaultContents(data.files, items);

        // Create default desktop shortcuts after directories are set up
        await get().ensureDefaultDesktopShortcuts();
      },

      syncRootDirectoriesFromDefaults: async () => {
        try {
          const data = withRequiredRootDirectories(await loadDefaultFiles());
          const now = Date.now();
          set((state) => {
            const newItems = { ...state.items };
            // Ensure all root-level directories (including "/") exist
            for (const dir of data.directories) {
              if (!(dir.path === "/" || getParentPath(dir.path) === "/")) {
                continue;
              }

              const existing = newItems[dir.path];
              if (!existing) {
                newItems[dir.path] = {
                  ...dir,
                  status: "active",
                  createdAt: now,
                  modifiedAt: now,
                };
              } else {
                // If it exists but is trashed or missing essential fields, bring it back and align minimal metadata
                const needsUpdate =
                  existing.status !== "active" ||
                  existing.isDirectory !== true ||
                  !existing.name ||
                  !existing.type ||
                  existing.icon !== (dir.icon || existing.icon);
                if (needsUpdate) {
                  newItems[dir.path] = {
                    ...existing,
                    name: dir.name || existing.name,
                    isDirectory: true,
                    type: dir.type || existing.type || "directory",
                    icon: dir.icon || existing.icon,
                    status: "active",
                    modifiedAt: now,
                  };
                }
              }
            }
            return { items: newItems };
          });
        } catch (err) {
          console.error(
            "[FilesStore] Failed to sync root directories from defaults:",
            err
          );
        }
      },

      ensureDefaultDesktopShortcuts: async () => {
        try {
          const state = get();
          // Ensure Desktop folder exists
          if (!state.items["/Desktop"] || !state.items["/Desktop"].isDirectory) {
            return;
          }

          const desktopItems = Object.values(state.items).filter(
            (item) =>
              item.status === "active" && getParentPath(item.path) === "/Desktop"
          );
          const trashedItems = Object.values(state.items).filter(
            (item) => item.status === "trashed"
          );

          // Process all apps in registry except Finder and Control Panels
          // Use lightweight app data to avoid importing heavy component registry
          const apps = getAppBasicInfoList().filter(
            (app) => app.id !== "finder" && app.id !== "control-panels"
          );

          // Collect all shortcuts to create in a single batch update
          const shortcutsToCreate: Array<{
            appId: string;
            appName: string;
          }> = [];

          for (const app of apps) {
            const appId = app.id;

            // Check existence
            const hasActiveShortcut = desktopItems.some(
              (item) => item.aliasType === "app" && item.aliasTarget === appId
            );
            const hasTrashedShortcut = trashedItems.some(
              (item) =>
                item.aliasType === "app" &&
                item.aliasTarget === appId &&
                item.originalPath?.startsWith("/Desktop/")
            );

            if (
              !hasActiveShortcut &&
              !hasTrashedShortcut &&
              !state.offeredShortcuts.includes(appId)
            ) {
              shortcutsToCreate.push({
                appId,
                appName: app.name,
              });
            }
          }

          // Batch create all shortcuts in a single state update
          if (shortcutsToCreate.length > 0) {
            set((currentState) => {
              const newItems = { ...currentState.items };
              const now = Date.now();

              for (const shortcut of shortcutsToCreate) {
                const aliasPath = `/Desktop/${shortcut.appName}`;
                let finalAliasPath = aliasPath;
                let counter = 1;

                // Ensure unique path
                while (newItems[finalAliasPath] && newItems[finalAliasPath].status === "active") {
                  finalAliasPath = `/Desktop/${shortcut.appName} ${counter}`;
                  counter++;
                }

                const aliasItem: FileSystemItem = {
                  path: finalAliasPath,
                  name: finalAliasPath.split("/").pop() || shortcut.appName,
                  isDirectory: false,
                  icon: undefined, // Let Desktop component resolve via getAppIconPath
                  type: "application",
                  aliasTarget: shortcut.appId,
                  aliasType: "app",
                  appId: shortcut.appId,
                  status: "active",
                  createdAt: now,
                  modifiedAt: now,
                };

                newItems[finalAliasPath] = aliasItem;
              }

              return { items: newItems };
            });
          }

          if (apps.some((app) => !state.offeredShortcuts.includes(app.id))) {
            set({ offeredShortcuts: apps.map((app) => app.id) });
          }
        } catch (err) {
          console.error("[FilesStore] Failed to ensure default desktop shortcuts:", err);
        }
      },

      reset: () =>
        set({
          items: getEmptyFileSystemState(),
          libraryState: "uninitialized",
          offeredShortcuts: [],
        }),
    }),
    {
      name: STORE_NAME,
      version: STORE_VERSION,
      // Write-behind storage: the whole VFS used to be JSON.stringify'd and
      // written synchronously on every metadata mutation (rename, move,
      // trash). Serialization now happens once per quiet window.
      storage: createDebouncedPersistStorage(),
      partialize: (state) => ({
        items: state.items, // Persist the entire file structure
        libraryState: state.libraryState,
        offeredShortcuts: state.offeredShortcuts,
      }),
      migrate: (persistedState: unknown, version: number) => {
        const migrated = migrateBeforeV8(persistedState, version);
        const items = migrated.items ?? {};
        return {
          ...migrated,
          items: version >= 16 ? items : dropRemovedAppItems(items),
          offeredShortcuts: [],
        };
      },
      onRehydrateStorage: () => {
        return (state, error) => {
          if (error) {
            console.error("Error rehydrating files store:", error);
            return;
          }
          
          if (!state) return;

          if (state.libraryState === "uninitialized") {
            // For new users: initializeLibrary handles everything including
            // creating directories and desktop shortcuts in proper order
            Promise.resolve(state.initializeLibrary()).catch((err) =>
              console.error("Files initialization failed on rehydrate", err)
            );
          } else {
            // For existing users: sync root directories and ensure desktop shortcuts
            // This handles cases where new apps are added in updates
            state
              .syncRootDirectoriesFromDefaults()
              .then(() => state.ensureDefaultDesktopShortcuts())
              .catch((err) =>
                console.error(
                  "Files root directory sync failed on rehydrate",
                  err
                )
              );
          }
        };
      },
    }
  )
);

/**
 * Shallow-equality selector hook for this store. Co-located with the store
 * (rather than a central helpers barrel) so importing it doesn't pull other
 * stores into the bundle.
 */
export function useFilesStoreShallow<T>(
  selector: (state: ReturnType<typeof useFilesStore.getState>) => T
): T {
  return useStoreShallow(useFilesStore, selector);
}
