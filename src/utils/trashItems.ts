import { canChangeItem } from "@/apps/finder/utils/fileSystemHelpers";
import { useFilesStore, type FileSystemItem } from "@/stores/useFilesStore";
import { STORES, dbOperations } from "./indexedDB";
import { getStoreForFile, type StoredContent } from "./indexedDBOperations";

async function moveContent(uuid: string, from: string, to: string) {
  const content = await dbOperations.get<StoredContent>(from, uuid);
  if (!content) return;
  await dbOperations.put(to, content, uuid);
  await dbOperations.delete(from, uuid);
}

const getOwnStore = ({ path, name, type }: FileSystemItem) =>
  getStoreForFile(path, { name, type });

/**
 * Move an item to the Trash, a file together with its stored content. The
 * content of files inside a trashed folder stays where it is.
 */
export async function moveToTrash(path: string): Promise<void> {
  const { getItem, removeItem } = useFilesStore.getState();
  const item = getItem(path);
  if (!item || !canChangeItem(item)) return;

  removeItem(path);
  const ownStore = getOwnStore(item);
  if (item.uuid && ownStore) await moveContent(item.uuid, ownStore, STORES.TRASH);
}

/** Put an item back, with the content of every file that returns with it. */
export async function restoreFromTrash(path: string): Promise<void> {
  const { getTrashItems, restoreItem } = useFilesStore.getState();
  const trashed = getTrashItems();
  restoreItem(path);

  for (const item of trashed) {
    const ownStore = getOwnStore(item);
    if (!item.uuid || !ownStore) continue;
    if (useFilesStore.getState().getItem(item.path)?.status !== "active") continue;
    await moveContent(item.uuid, STORES.TRASH, ownStore);
  }
}
