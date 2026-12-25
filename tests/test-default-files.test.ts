import "./local-storage-stub";
import { clearFakeIndexedDB, storedRecords } from "./fake-indexeddb";
import { afterAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import defaults from "../public/data/filesystem.json";
import { loadImageBlob } from "../src/apps/image-viewer/utils/loadImage";
import { useFilesStore } from "../src/stores/useFilesStore";
import { STORES } from "../src/utils/indexedDB";

const PICTURE = "/Images/steve-jobs.png";
let online = true;
const originalFetch = globalThis.fetch;
globalThis.fetch = Object.assign(
  async (input: RequestInfo | URL) => {
    const url = String(input);
    if (!online) return new Response(null, { status: 503 });
    if (url.endsWith("/filesystem.json")) return Response.json(defaults);
    return new Response(url, { headers: { "Content-Type": "image/png" } });
  },
  { preconnect: () => {} }
);
afterAll(() => {
  globalThis.fetch = originalFetch;
});

const store = () => useFilesStore.getState();
const paths = () => Object.keys(store().items);
const shortcut = () =>
  store()
    .getItemsInPath("/Desktop")
    .filter((item) => item.aliasTarget === "image-viewer");

beforeEach(() => {
  store().reset();
  clearFakeIndexedDB();
});

// First in this file: a successful load of the defaults is kept for the session.
test("when the defaults can't be loaded, the next start tries again", async () => {
  const consoleError = spyOn(console, "error").mockImplementation(() => {});
  online = false;
  await store().initializeLibrary();
  online = true;
  consoleError.mockRestore();

  expect(store().libraryState).toBe("uninitialized");
  expect(paths()).toEqual(["/Downloads"]);

  await store().initializeLibrary();
  expect(store().libraryState).toBe("loaded");
  expect(paths()).toContain("/Documents/README.md");
});

describe("the first start", () => {
  test("creates everything in filesystem.json", async () => {
    await store().initializeLibrary();
    for (const { path } of [...defaults.directories, ...defaults.files]) {
      expect(store().getItem(path)?.status).toBe("active");
    }
  });

  test("puts texts in the content store and not in the file list", async () => {
    await store().initializeLibrary();
    const readme = store().getItem("/Documents/README.md");
    expect(readme).not.toHaveProperty("content");
    expect(storedRecords(STORES.DOCUMENTS)[readme?.uuid ?? ""]).toEqual({
      name: "README.md",
      content: defaults.files[0].content,
    });
  });

  test("keeps a file that was saved while the defaults were loading", async () => {
    const loading = store().initializeLibrary();
    store().addItem({ path: "/mine.txt", name: "mine.txt", isDirectory: false });
    await loading;
    expect(paths()).toEqual(expect.arrayContaining(["/mine.txt", "/Documents"]));
  });

  test("adds a shortcut for Image Viewer to the desktop", async () => {
    await store().initializeLibrary();
    expect(shortcut()).toHaveLength(1);
  });
});

describe("later starts", () => {
  test("bring back missing system folders and leave the rest alone", async () => {
    await store().initializeLibrary();
    store().addItem({ path: "/Documents/mine.txt", name: "mine.txt", isDirectory: false });
    const before = store().items;
    const { "/Images": _images, "/Documents/README.md": _readme, ...rest } = before;
    useFilesStore.setState({ items: rest });

    await store().syncRootDirectoriesFromDefaults();
    expect(store().getItem("/Images")?.status).toBe("active");
    expect(store().getItem("/Documents/README.md")).toBeUndefined();
    expect(store().getItem("/Documents/mine.txt")).toBe(before["/Documents/mine.txt"]);
  });

  test("don't bring back a shortcut that is in the Trash", async () => {
    await store().initializeLibrary();
    store().removeItem(shortcut()[0].path);
    await store().ensureDefaultDesktopShortcuts();
    expect(shortcut()).toHaveLength(0);
  });

  test("don't bring back a deleted shortcut after the Trash was emptied", async () => {
    await store().initializeLibrary();
    store().removeItem(shortcut()[0].path);
    store().emptyTrash();
    await store().ensureDefaultDesktopShortcuts();
    expect(shortcut()).toHaveLength(0);
  });

  test("don't bring back default files that were deleted, even when the defaults change", async () => {
    await store().initializeLibrary();
    store().removeItem("/Documents/README.md");
    store().removeItem(PICTURE);
    store().emptyTrash();
    await store().syncRootDirectoriesFromDefaults();
    await store().ensureDefaultDesktopShortcuts();
    expect(paths()).not.toContain("/Documents/README.md");
    expect(paths()).not.toContain(PICTURE);
  });

  test("don't add the shortcut twice", async () => {
    await store().initializeLibrary();
    await store().ensureDefaultDesktopShortcuts();
    expect(shortcut()).toHaveLength(1);
  });
});

describe("a bundled picture that was never opened", () => {
  const expectPicture = async (path: string) =>
    expect(await (await loadImageBlob(path))?.text()).toBe(
      "/assets/images/steve-jobs.png"
    );

  test("isn't downloaded until it is needed", async () => {
    await store().initializeLibrary();
    expect(storedRecords(STORES.IMAGES)).toEqual({});
    await expectPicture(PICTURE);
  });

  test("still opens after it was renamed", async () => {
    await store().initializeLibrary();
    store().renameItem(PICTURE, "/Images/steve.png", "steve.png");
    await expectPicture("/Images/steve.png");
  });

  test("still opens after it was moved", async () => {
    await store().initializeLibrary();
    store().moveItem(PICTURE, "/Downloads/steve-jobs.png");
    await expectPicture("/Downloads/steve-jobs.png");
  });

  test("still opens after a trip to the Trash", async () => {
    await store().initializeLibrary();
    store().removeItem(PICTURE);
    store().restoreItem(PICTURE);
    await expectPicture(PICTURE);
  });
});
