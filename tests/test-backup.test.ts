import "./local-storage-stub";
import { clearFakeIndexedDB, storedRecords } from "./fake-indexeddb";
import { expect, test } from "bun:test";
import { STORES, dbOperations, ensureIndexedDBInitialized } from "../src/utils/indexedDB";
import {
  readStoreItems,
  restoreStoreItems,
  serializeStoreItems,
} from "../src/utils/indexedDBBackup";

/** Back up a store to JSON text, empty the database and restore it. */
async function roundTrip(store: string): Promise<Record<string, unknown>> {
  const db = await ensureIndexedDBInitialized();
  const backup = JSON.stringify(await serializeStoreItems(await readStoreItems(db, store)));
  clearFakeIndexedDB();
  await restoreStoreItems(db, store, JSON.parse(backup));
  return storedRecords(store);
}

test("a backup restores texts as they were", async () => {
  await dbOperations.put(STORES.DOCUMENTS, { name: "a.md", content: "# Žluťoučký kůň 🐎" }, "1");
  expect(await roundTrip(STORES.DOCUMENTS)).toEqual({
    "1": { name: "a.md", content: "# Žluťoučký kůň 🐎" },
  });
});

test("a backup restores pictures with their type", async () => {
  const bytes = Uint8Array.from({ length: 70_000 }, (_, index) => index % 256);
  const content = new Blob([bytes], { type: "image/png" });
  await dbOperations.put(STORES.IMAGES, { name: "a.png", content }, "1");
  const restored = (await roundTrip(STORES.IMAGES))["1"] as { content: Blob };
  expect(restored.content.type).toBe("image/png");
  expect(new Uint8Array(await restored.content.arrayBuffer())).toEqual(bytes);
  expect(Object.keys(restored)).toEqual(["name", "content"]);
});

test("a backup restores books, which are stored as raw bytes", async () => {
  const bytes = new Uint8Array([0, 1, 254, 255]);
  await dbOperations.put(STORES.BOOKS, { name: "a.epub", content: bytes.buffer }, "1");
  const restored = (await roundTrip(STORES.BOOKS))["1"] as { content: ArrayBuffer };
  expect(restored.content).toBeInstanceOf(ArrayBuffer);
  expect(new Uint8Array(restored.content)).toEqual(bytes);
});
