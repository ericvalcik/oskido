import { useFilesStore } from "@/stores/useFilesStore";
import { STORES, dbOperations } from "./indexedDB";
import { getStoreForFile } from "./indexedDBOperations";

/** Permanently delete everything in the Trash, with the stored contents. */
export async function emptyTrash(): Promise<void> {
  const store = useFilesStore.getState();
  const trashedFiles = store.getTrashItems().filter((item) => !item.isDirectory);
  store.emptyTrash();

  for (const { path, name, type, uuid } of trashedFiles) {
    if (!uuid) continue;
    await dbOperations.delete(STORES.TRASH, uuid);
    // Files inside a trashed folder never moved to the TRASH store.
    const ownStore = getStoreForFile(path, { name, type });
    if (ownStore) await dbOperations.delete(ownStore, uuid);
  }
}
