import "./local-storage-stub";
import { describe, expect, test } from "bun:test";
import {
  sanitizeAppIdsInAppStore,
  useAppStore,
  type AppInstance,
} from "../src/stores/useAppStore";
import { useDisplaySettingsStore } from "../src/stores/useDisplaySettingsStore";
import { useDockStore } from "../src/stores/useDockStore";
import { useFilesStore, type FileSystemItem } from "../src/stores/useFilesStore";

/** What a visitor of an older version, with all its apps, has in storage. */
const item = (path: string, extra: Partial<FileSystemItem> = {}): FileSystemItem => ({
  path,
  name: path.split("/").pop() ?? path,
  isDirectory: false,
  status: "active",
  ...extra,
});
const folder = (path: string) => item(path, { isDirectory: true, type: "directory" });
const byPath = (items: FileSystemItem[]) =>
  Object.fromEntries(items.map((entry) => [entry.path, entry]));

type Persist<T> = {
  persist: { getOptions: () => { version?: number; migrate?: (s: unknown, v: number) => unknown; merge?: (s: unknown, c: T) => T } };
};
const migrate = <T>(store: Persist<T>, state: unknown, from: number) => {
  const run = store.persist.getOptions().migrate;
  if (!run) throw new Error("This store has no migration");
  return run(structuredClone(state), from) as T;
};

describe("files", () => {
  const own = [
    item("/Documents/letter.md", { uuid: "a", size: 12 }),
    item("/Images/Trip/beach.jpg", { uuid: "b" }),
    item("/Documents/old.txt", { uuid: "c", status: "trashed", originalPath: "/Documents/old.txt" }),
    item("/Applets/my-applet.html", { uuid: "d", type: "html" }),
  ];
  const saved = {
    libraryState: "loaded",
    items: byPath([
      ...["/", "/Documents", "/Images", "/Images/Trip", "/Desktop", "/Trash"].map(folder),
      ...["/Music", "/Videos", "/Sites", "/Applets", "/Books"].map(folder),
      item("/Desktop/iPod", { aliasType: "app", aliasTarget: "ipod" }),
      item("/Desktop/Control Panels", { aliasType: "app", aliasTarget: "control-panels" }),
      item("/Desktop/letter.md", { aliasType: "file", aliasTarget: "/Documents/letter.md" }),
      ...own,
    ]),
  };

  for (const version of [7, 14, 15]) {
    test(`from version ${version}: the visitor's own files are unchanged`, () => {
      const { items, libraryState } = migrate(useFilesStore, saved, version);
      for (const file of own) expect(items[file.path]).toEqual(file);
      expect(libraryState).toBe("loaded");
    });
  }

  test("empty folders and shortcuts of removed apps go, others stay", () => {
    const paths = Object.keys(migrate(useFilesStore, saved, 14).items);
    for (const gone of ["/Music", "/Videos", "/Sites", "/Books", "/Desktop/iPod"]) {
      expect(paths).not.toContain(gone);
    }
    expect(paths).toEqual(
      expect.arrayContaining(["/Applets", "/Desktop/Control Panels", "/Desktop/letter.md"])
    );
  });

  test("the very first format gets ids, states and a Trash, and keeps its files", () => {
    const { items, libraryState } = migrate(
      useFilesStore,
      { items: { "/Documents/a.txt": { path: "/Documents/a.txt", name: "a.txt", isDirectory: false } } },
      1
    );
    expect(items["/Documents/a.txt"]).toMatchObject({ status: "active", uuid: expect.any(String) });
    expect(items["/Trash"].isDirectory).toBe(true);
    expect(libraryState).toBe("loaded");
  });

  test("version 16 only starts to remember which shortcuts were offered", () => {
    expect(migrate<unknown>(useFilesStore, saved, 16)).toEqual({
      ...saved,
      offeredShortcuts: [],
    });
  });
});

describe("windows and recent items", () => {
  const window = (instanceId: string, appId: string) =>
    ({ instanceId, appId, isOpen: true, position: { x: 1, y: 1 }, size: { width: 9, height: 9 } }) as unknown as AppInstance;
  const saved = {
    instances: { "1": window("1", "finder"), "2": window("2", "ipod"), "3": window("3", "chats") },
    instanceOrder: ["1", "2", "3"],
    foregroundInstanceId: "3",
    recentApps: [{ appId: "textedit", timestamp: 2 }, { appId: "finder", timestamp: 1 }],
    recentDocuments: [
      { appId: "textedit", path: "/Documents/a.md", name: "a.md", timestamp: 1 },
    ],
  };

  test("of removed apps are dropped", () => {
    const state = structuredClone(saved) as unknown as Parameters<
      typeof sanitizeAppIdsInAppStore
    >[0];
    sanitizeAppIdsInAppStore(state);
    expect(Object.keys(state.instances ?? {})).toEqual(["1"]);
    expect(state.recentApps?.map(({ appId }) => String(appId))).toEqual(["finder"]);
    expect(state.recentDocuments).toEqual([]);
  });

  test("a saved session opens with its remaining windows", async () => {
    const { version } = useAppStore.persist.getOptions();
    localStorage.setItem(
      "ryos:app-store",
      JSON.stringify({ state: saved, version })
    );
    await useAppStore.persist.rehydrate();
    const state = useAppStore.getState();
    expect(Object.keys(state.instances)).toEqual(["1"]);
    expect(state.instanceOrder).toEqual(["1"]);
    expect(state.foregroundInstanceId).toBe("1");
  });
});

describe("dock", () => {
  test("pins of removed apps go, order and settings stay", () => {
    const pins = ["finder", "chats", "control-panels", "ipod", "image-viewer"];
    const state = migrate(
      useDockStore,
      { pinnedItems: pins.map((id) => ({ type: "app", id })), scale: 1.2, hiding: true },
      0
    );
    expect(state.pinnedItems.map(({ id }) => id)).toEqual([
      "finder",
      "control-panels",
      "image-viewer",
    ]);
    expect(state).toMatchObject({ scale: 1.2, hiding: true });
  });

  test("links to files and websites, which older docks could hold, go too", () => {
    const state = migrate(
      useDockStore,
      { pinnedItems: [{ type: "file", id: "/Applets/a.html" }, { type: "app", id: "finder" }] },
      0
    );
    expect(state.pinnedItems).toEqual([{ type: "app", id: "finder" }]);
  });
});

describe("wallpaper", () => {
  const restore = (currentWallpaper: string) => {
    const merge = useDisplaySettingsStore.persist.getOptions().merge;
    return merge?.(
      { currentWallpaper, wallpaperSource: currentWallpaper, screenSaverIdleTime: 9 },
      useDisplaySettingsStore.getInitialState()
    );
  };
  const fallback = useDisplaySettingsStore.getInitialState().currentWallpaper;

  test("a removed one is replaced by the default", () => {
    for (const removed of ["/wallpapers/videos/clouds.mp4", "/wallpapers/photos/ryos/nope.jpg"]) {
      expect(restore(removed)).toMatchObject({
        currentWallpaper: fallback,
        wallpaperSource: fallback,
        screenSaverIdleTime: 9,
      });
    }
  });

  test("the visitor's own picture is kept", () => {
    const own = "indexeddb://custom_1_beach.jpg";
    expect(restore(own)).toMatchObject({ currentWallpaper: own, wallpaperSource: own });
  });
});
