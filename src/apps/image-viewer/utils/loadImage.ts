import { ensureFileContentLoaded, useFilesStore } from "@/stores/useFilesStore";
import { STORES } from "@/utils/indexedDB";
import { getStoreForFile, loadFileContent } from "@/utils/indexedDBOperations";

/** Read an image from the virtual file system, fetching bundled defaults once. */
export async function loadImageBlob(path: string): Promise<Blob | null> {
  const item = useFilesStore.getState().getItem(path);
  if (!item?.uuid) return null;

  const storeName = getStoreForFile(path, item);
  if (!storeName) return null;

  // Trashing a file moves its content, but not that of files in a trashed folder
  const trashed =
    item.status === "trashed"
      ? await loadFileContent(item.uuid, STORES.TRASH)
      : null;
  if (!trashed) await ensureFileContentLoaded(path, item.uuid);
  const content = (trashed ?? (await loadFileContent(item.uuid, storeName)))
    ?.content;
  if (!content) return null;
  if (content instanceof Blob) return content;
  if (typeof content === "string") {
    return content.startsWith("data:") ? (await fetch(content)).blob() : null;
  }
  return new Blob([content]);
}
