import "./dom";
import { act, cleanup, render } from "./dom";
import { clearFakeIndexedDB, storedRecords } from "./fake-indexeddb";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { createElement, type ChangeEvent, type DragEvent } from "react";

const toastError = mock((_message: string) => {});
mock.module("sonner", () => ({ toast: { error: toastError } }));
const { useFinderLogic } = await import("../src/apps/finder/hooks/useFinderLogic");
const { canChangeItem, findExistingFolder } = await import("../src/apps/finder/utils/fileSystemHelpers");
const { initializeI18n } = await import("../src/lib/i18n");
const { useFilesStore } = await import("../src/stores/useFilesStore");
const { useFinderStore } = await import("../src/stores/useFinderStore");
const { STORES } = await import("../src/utils/indexedDB");
await initializeI18n();

let finder: ReturnType<typeof useFinderLogic>;
function Finder({ path }: { path?: string }) {
  finder = useFinderLogic({
    isWindowOpen: true,
    instanceId: "1",
    initialData: path ? { path } : undefined,
  });
  return null;
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
const open = async (path?: string) => {
  await render(createElement(Finder, { path }));
  await settle();
};
const files = () => useFilesStore.getState();
const addFolder = (path: string) =>
  files().addItem({ path, name: path.split("/").pop() ?? "", isDirectory: true, type: "directory" });
const pathsIn = (folder: string) => files().getItemsInPath(folder).map(({ path }) => path).sort();
const drop = async (...dropped: File[]) => {
  const event = {
    preventDefault: () => {},
    stopPropagation: () => {},
    dataTransfer: { files: dropped, types: ["Files"] },
  } as unknown as DragEvent<HTMLDivElement>;
  await act(async () => finder.handleFileDrop(event));
  await settle();
};
const content = async (path: string) => {
  const uuid = files().getItem(path)?.uuid ?? "";
  for (const store of [STORES.DOCUMENTS, STORES.IMAGES]) {
    const stored = storedRecords(store)[uuid] as { content: string | Blob } | undefined;
    if (stored) return new Response(stored.content).text();
  }
  return null;
};

beforeEach(() => {
  toastError.mockClear();
  files().reset();
  clearFakeIndexedDB();
  useFinderStore.setState({ instances: {} });
  for (const path of ["/Documents", "/Images", "/Downloads", "/Desktop", "/Trash"]) addFolder(path);
});
afterEach(cleanup);

describe("a window on a folder that is gone", () => {
  const restore = (currentPath: string, navigationHistory: string[], navigationIndex: number) => {
    const { createInstance, updateInstance } = useFinderStore.getState();
    createInstance("1", currentPath);
    updateInstance("1", { navigationHistory, navigationIndex });
  };

  test("shows the disk when a whole top folder was removed", async () => {
    restore("/Music", ["/Music"], 0);
    await open();
    expect(finder.currentPath).toBe("/");
    expect(finder.sortedFiles.map(({ path }) => path)).toContain("/Documents");
  });

  test("shows the nearest folder that is left", async () => {
    addFolder("/Documents/Work");
    restore("/Documents/Work/2020/May", ["/Documents/Work/2020/May"], 0);
    await open();
    expect(finder.currentPath).toBe("/Documents/Work");
  });

  test("keeps Back and Forward to the folders that exist", async () => {
    restore("/Videos", ["/Documents", "/Videos", "/Images"], 1);
    await open();
    expect(finder.currentPath).toBe("/");
    await act(async () => finder.navigateBack());
    expect(finder.currentPath).toBe("/Documents");
    await act(async () => finder.navigateForward());
    await act(async () => finder.navigateForward());
    expect(finder.currentPath).toBe("/Images");
  });

  test("follows when the open folder goes to the Trash", async () => {
    addFolder("/Documents/Work");
    await open("/Documents/Work");
    expect(finder.currentPath).toBe("/Documents/Work");
    await act(async () => files().removeItem("/Documents/Work"));
    await settle();
    expect(finder.currentPath).toBe("/Documents");
  });

  test("waits while the files are still loading", async () => {
    useFilesStore.setState({ items: {}, libraryState: "uninitialized" });
    restore("/Documents", ["/Documents"], 0);
    await open();
    expect(finder.currentPath).toBe("/Documents");
  });

  test("a file is not a folder", () => {
    files().addItem({ path: "/Documents/a.md", name: "a.md", isDirectory: false });
    expect(findExistingFolder("/Documents/a.md", files().items)).toBe("/Documents");
    expect(findExistingFolder("/", {})).toBe("/");
  });
});

describe("renaming", () => {
  const select = async (path: string) => {
    const file = finder.sortedFiles.find((entry) => entry.path === path);
    await act(async () => finder.handleFileSelect(file));
  };
  beforeEach(async () => {
    await open("/Documents");
    await drop(new File(["a"], "a.txt", { type: "text/plain" }));
    await drop(new File(["b"], "b.txt", { type: "text/plain" }));
    await select("/Documents/a.txt");
  });

  test("keeps the content and can be undone", async () => {
    await act(async () => finder.handleRenameSubmit(" c.txt "));
    expect(pathsIn("/Documents")).toEqual(["/Documents/b.txt", "/Documents/c.txt"]);
    expect(await content("/Documents/c.txt")).toBe("a");
    await act(async () => finder.undoFileOp());
    expect(pathsIn("/Documents")).toEqual(["/Documents/a.txt", "/Documents/b.txt"]);
  });

  test("to a name that is taken says so and changes nothing", async () => {
    await act(async () => finder.handleRename());
    await act(async () => finder.handleRenameSubmit("b.txt"));
    expect(pathsIn("/Documents")).toEqual(["/Documents/a.txt", "/Documents/b.txt"]);
    expect(toastError.mock.lastCall?.[0]).toContain("b.txt");
    expect(finder.isRenameDialogOpen).toBe(true);
    expect(finder.canUndoFileOp).toBe(false);
    expect(finder.error).toBeUndefined();
  });

  test("a slash doesn't move the file out of sight", async () => {
    await act(async () => finder.handleRenameSubmit("1/2.txt"));
    expect(pathsIn("/Documents")).toEqual(["/Documents/1:2.txt", "/Documents/b.txt"]);
  });
});

describe("files from the visitor's computer", () => {
  const picture = new File(["pixels"], "photo.png", { type: "image/png" });
  const text = new File(["words"], "note.txt", { type: "text/plain" });

  test("dropped on any folder, each kind lands where it can be opened", async () => {
    await open("/");
    await drop(picture, text);
    expect(await content("/Images/photo.png")).toBe("pixels");
    expect(await content("/Documents/note.txt")).toBe("words");
  });

  test("stay in a subfolder of the right kind", async () => {
    addFolder("/Images/Trip");
    await open("/Images/Trip");
    await drop(picture);
    expect(pathsIn("/Images/Trip")).toEqual(["/Images/Trip/photo.png"]);
    expect(finder.currentPath).toBe("/Images/Trip");
  });

  test("don't replace a file with the same name", async () => {
    await open("/Images");
    await drop(picture);
    await drop(new File(["other"], "photo.png", { type: "image/png" }));
    expect(await content("/Images/photo.png")).toBe("pixels");
    expect(await content("/Images/photo 2.png")).toBe("other");
  });

  test("of other kinds are refused with a message", async () => {
    await open("/Documents");
    await drop(new File(["zip"], "a.zip", { type: "application/zip" }));
    expect(pathsIn("/Documents")).toEqual([]);
    expect(toastError).toHaveBeenCalledTimes(1);
  });

  test("SVG and AVIF count as pictures", async () => {
    await open("/Documents");
    await drop(
      new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }),
      new File(["avif"], "photo.avif", { type: "image/avif" })
    );
    expect(pathsIn("/Images")).toEqual(["/Images/logo.svg", "/Images/photo.avif"]);
  });

  test("can also be picked with Import", async () => {
    await open("/Documents");
    const target = { files: [text], value: "note.txt" };
    await act(async () =>
      finder.handleFileInputChange({ target } as unknown as ChangeEvent<HTMLInputElement>)
    );
    expect(await content("/Documents/note.txt")).toBe("words");
  });
});

test("Duplicate copies a picture, also in Downloads", async () => {
  await open("/Downloads");
  files().addItem({
    path: "/Downloads/cat.png",
    name: "cat.png",
    isDirectory: false,
    type: "png",
    assetPath: "/assets/cat.png",
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = Object.assign(async () => new Response("meow"), { preconnect: () => {} });
  await settle();
  await act(async () => finder.handleFileSelect(finder.sortedFiles[0]));
  await act(async () => finder.handleDuplicate());
  await settle();
  globalThis.fetch = originalFetch;
  expect(pathsIn("/Downloads")).toEqual(["/Downloads/cat copy.png", "/Downloads/cat.png"]);
  expect(await content("/Downloads/cat copy.png")).toBe("meow");
});

test("sorting by size puts the largest file first", async () => {
  await open("/Images");
  await drop(
    new File(["12"], "a.png", { type: "image/png" }),
    new File(["1234"], "b.png", { type: "image/png" }),
    new File(["12"], "c.png", { type: "image/png" })
  );
  await act(async () => finder.setSortType("size"));
  expect(finder.sortedFiles.map(({ name }) => name)).toEqual(["b.png", "a.png", "c.png"]);
});

describe("Rename, Duplicate and Move to Trash", () => {
  test("are offered for the visitor's own active files and folders", () => {
    expect(canChangeItem({ path: "/Documents/note.txt", status: "active" })).toBe(true);
    expect(canChangeItem({ path: "/Applets" })).toBe(true);
  });

  test("are off for system folders, apps and trashed items", () => {
    for (const path of ["/", "/Documents", "/Images", "/Desktop", "/Applications/Finder.app"]) {
      expect(canChangeItem({ path, status: "active" })).toBe(false);
    }
    expect(canChangeItem({ path: "/Documents/note.txt", status: "trashed" })).toBe(false);
  });
});
