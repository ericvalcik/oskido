#!/usr/bin/env bun

import "./local-storage-stub";
import { clearFakeIndexedDB, storedRecords } from "./fake-indexeddb";
import { beforeEach, describe, expect, test } from "bun:test";
import { useFilesStore, type FileSystemItem } from "../src/stores/useFilesStore";
import { emptyTrash } from "../src/utils/emptyTrash";
import { moveToTrash, restoreFromTrash } from "../src/utils/trashItems";
import { STORES, dbOperations } from "../src/utils/indexedDB";

const makeDirectory = (path: string, name: string): FileSystemItem => ({
  path,
  name,
  isDirectory: true,
  type: "directory",
  status: "active",
});

const makeDocument = (path: string, name: string): FileSystemItem => ({
  path,
  name,
  isDirectory: false,
  type: "text",
  uuid: `${name}-uuid`,
  status: "active",
});

describe("finder trash store", () => {
  beforeEach(() => {
    useFilesStore.setState({
      items: {
        "/Trash": {
          ...makeDirectory("/Trash", "Trash"),
          icon: "/icons/trash-empty.png",
        },
        "/Documents": makeDirectory("/Documents", "Documents"),
        "/Documents/Note.txt": makeDocument("/Documents/Note.txt", "Note.txt"),
      },
      libraryState: "loaded",
    });
  });

  test("restores trashed items to their original path metadata", () => {
    const store = useFilesStore.getState();

    store.removeItem("/Documents/Note.txt");

    expect(store.getItemsInPath("/Documents").map((item) => item.path)).toEqual([]);
    expect(store.getItemsInPath("/Trash").map((item) => item.path)).toEqual([
      "/Documents/Note.txt",
    ]);
    expect(store.getItem("/Documents/Note.txt")).toMatchObject({
      status: "trashed",
      originalPath: "/Documents/Note.txt",
    });

    store.restoreItem("/Documents/Note.txt");

    expect(store.getItemsInPath("/Trash")).toEqual([]);
    expect(store.getItemsInPath("/Documents").map((item) => item.path)).toEqual([
      "/Documents/Note.txt",
    ]);
    expect(store.getItem("/Documents/Note.txt")).toMatchObject({
      status: "active",
      originalPath: undefined,
      deletedAt: undefined,
    });
  });

  const addWorkFolder = () => {
    const store = useFilesStore.getState();
    store.addItem(makeDirectory("/Documents/Work", "Work"));
    store.addItem(makeDirectory("/Documents/Work/Old", "Old"));
    store.addItem(makeDocument("/Documents/Work/Plan.txt", "Plan.txt"));
    store.addItem(makeDocument("/Documents/Work/Old/Draft.txt", "Draft.txt"));
    return store;
  };

  test("putting back a file from a trashed folder brings its folders back too", () => {
    const store = addWorkFolder();
    store.removeItem("/Documents/Work");
    store.restoreItem("/Documents/Work/Old/Draft.txt");

    expect(store.getItemsInPath("/Trash").map((item) => item.path)).toEqual([
      "/Documents/Work/Plan.txt",
    ]);
    store.emptyTrash();
    expect(store.getItem("/Documents/Work/Old/Draft.txt")?.status).toBe("active");
    expect(store.getItem("/Documents/Work")?.status).toBe("active");
  });

  test("emptying the Trash deletes stored contents, also of files in a trashed folder", async () => {
    clearFakeIndexedDB();
    const store = addWorkFolder();
    const put = (storeName: string, name: string) =>
      dbOperations.put(storeName, { name, content: name }, `${name}-uuid`);
    await put(STORES.DOCUMENTS, "Plan.txt");
    await put(STORES.TRASH, "Note.txt");
    store.addItem(makeDocument("/Documents/Keep.txt", "Keep.txt"));
    await put(STORES.DOCUMENTS, "Keep.txt");
    store.removeItem("/Documents/Work");
    store.removeItem("/Documents/Note.txt");

    await emptyTrash();
    expect(store.getItemsInPath("/Trash")).toEqual([]);
    expect(Object.keys(storedRecords(STORES.TRASH))).toEqual([]);
    expect(Object.keys(storedRecords(STORES.DOCUMENTS))).toEqual(["Keep.txt-uuid"]);
  });

  const putContent = (name: string) =>
    dbOperations.put(STORES.DOCUMENTS, { name, content: name }, `${name}-uuid`);

  test("a trashed file takes its content to the Trash and back", async () => {
    clearFakeIndexedDB();
    await putContent("Note.txt");

    await moveToTrash("/Documents/Note.txt");
    expect(Object.keys(storedRecords(STORES.DOCUMENTS))).toEqual([]);
    expect(Object.keys(storedRecords(STORES.TRASH))).toEqual(["Note.txt-uuid"]);

    await restoreFromTrash("/Documents/Note.txt");
    expect(Object.keys(storedRecords(STORES.DOCUMENTS))).toEqual(["Note.txt-uuid"]);
    expect(Object.keys(storedRecords(STORES.TRASH))).toEqual([]);
  });

  test("putting back a folder also brings back the content of files trashed before it", async () => {
    clearFakeIndexedDB();
    const store = addWorkFolder();
    await putContent("Plan.txt");
    await putContent("Draft.txt");

    await moveToTrash("/Documents/Work/Plan.txt");
    await moveToTrash("/Documents/Work");
    await restoreFromTrash("/Documents/Work");

    expect(store.getItem("/Documents/Work/Plan.txt")?.status).toBe("active");
    expect(Object.keys(storedRecords(STORES.DOCUMENTS)).sort()).toEqual([
      "Draft.txt-uuid",
      "Plan.txt-uuid",
    ]);
  });

  test("system folders and apps can't be moved to the Trash", async () => {
    await moveToTrash("/Documents");
    await moveToTrash("/Applications/Image Viewer");
    await moveToTrash("/");
    expect(useFilesStore.getState().getItemsInPath("/Trash")).toEqual([]);
  });
});
