/** Where the content of virtual files is kept, and how to read and write it. */

import { ensureIndexedDBInitialized, STORES } from "./indexedDB";

// Structure for content stored in IndexedDB
export interface StoredContent {
  name: string;
  content: string | Blob | ArrayBuffer;
}

const IMAGE_FILE_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "svg",
  "avif",
]);

const APPLET_FILE_EXTENSIONS = new Set(["app", "html", "htm"]);

const BOOK_FILE_EXTENSIONS = new Set(["epub"]);

const BOOK_FILE_TYPES = new Set([
  "epub",
  "book",
  "application/epub+zip",
]);

const IMAGE_FILE_TYPES = new Set([
  "image",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "svg",
  "avif",
]);

const APPLET_FILE_TYPES = new Set(["html", "htm", "app", "applet"]);

const getExtension = (value?: string): string => {
  if (!value) return "";
  const normalized = value.split("?")[0];
  return normalized.split(".").pop()?.toLowerCase() || "";
};

/**
 * Save file content to IndexedDB.
 * @param uuid - Unique identifier for the content
 * @param name - Filename
 * @param content - Content to store (string or Blob)
 * @param storeName - Which store to use (STORES.DOCUMENTS, STORES.IMAGES, etc.)
 */
export async function saveFileContent(
  uuid: string,
  name: string,
  content: string | Blob,
  storeName: string
): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await ensureIndexedDBInitialized();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const putReq = store.put({ name, content } as StoredContent, uuid);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    });
  } finally {
    if (db) db.close();
  }
}

/**
 * Load file content from IndexedDB.
 * @param uuid - Unique identifier for the content
 * @param storeName - Which store to load from
 * @returns The stored content or null if not found
 */
export async function loadFileContent(
  uuid: string,
  storeName: string
): Promise<StoredContent | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await ensureIndexedDBInitialized();
    const result = await new Promise<StoredContent | null>((resolve, reject) => {
      const tx = db!.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.get(uuid);
      req.onsuccess = () => resolve(req.result as StoredContent | null);
      req.onerror = () => reject(req.error);
    });
    return result;
  } finally {
    if (db) db.close();
  }
}

/** Whether a file is a picture, going by its type or its extension. */
export function isImageFile(file: { name?: string; type?: string }): boolean {
  return (
    IMAGE_FILE_TYPES.has(file.type?.toLowerCase() ?? "") ||
    IMAGE_FILE_EXTENSIONS.has(getExtension(file.name))
  );
}

/** The object store that holds a file's content, or null for virtual paths. */
export function getStoreForFile(
  filePath: string,
  options: { name?: string; type?: string } = {}
): string | null {
  if (filePath.startsWith("/Documents/")) return STORES.DOCUMENTS;
  if (filePath.startsWith("/Images/")) return STORES.IMAGES;
  if (filePath.startsWith("/Books/")) return STORES.BOOKS;
  if (filePath.startsWith("/Applets/")) return STORES.APPLETS;
  if (!filePath.startsWith("/Downloads/")) return null;

  const extension = getExtension(options.name || filePath);
  const normalizedType = options.type?.toLowerCase() || "";

  if (isImageFile({ name: options.name || filePath, type: options.type })) {
    return STORES.IMAGES;
  }

  if (
    BOOK_FILE_TYPES.has(normalizedType) ||
    BOOK_FILE_EXTENSIONS.has(extension)
  ) {
    return STORES.BOOKS;
  }

  if (
    APPLET_FILE_TYPES.has(normalizedType) ||
    APPLET_FILE_EXTENSIONS.has(extension)
  ) {
    return STORES.APPLETS;
  }

  return STORES.DOCUMENTS;
}
