import "./local-storage-stub";
import { storedRecords } from "./fake-indexeddb";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import {
  MAX_SCALE,
  MIN_SCALE,
  clampOffset,
  clampScale,
  getFitScale,
  getPinch,
  getPinchView,
  getZoomOffset,
} from "../src/apps/image-viewer/utils/geometry";
import { loadImageBlob } from "../src/apps/image-viewer/utils/loadImage";
import { useFilesStore } from "../src/stores/useFilesStore";
import { STORES, dbOperations } from "../src/utils/indexedDB";

const viewport = { width: 400, height: 300 };

describe("image viewer geometry", () => {
  test("large images are fitted by their tighter side", () => {
    expect(getFitScale({ width: 800, height: 300 }, viewport)).toBe(0.5);
    expect(getFitScale({ width: 400, height: 1200 }, viewport)).toBe(0.25);
  });

  test("small images are not enlarged", () => {
    expect(getFitScale({ width: 32, height: 32 }, viewport)).toBe(1);
  });

  test("sizes that aren't known yet don't give a zero or infinite scale", () => {
    expect(getFitScale({ width: 0, height: 0 }, viewport)).toBe(1);
    expect(getFitScale({ width: 10, height: 10 }, { width: 0, height: 0 })).toBe(1);
  });

  test("zoom stays within its limits", () => {
    expect(clampScale(1000)).toBe(MAX_SCALE);
    expect(clampScale(0)).toBe(MIN_SCALE);
    expect(clampScale(2)).toBe(2);
  });

  test("an image that fits can't be moved off center", () => {
    const image = { width: 100, height: 100 };
    const offset = clampOffset({ x: 50, y: -50 }, image, viewport, 1);
    expect(Math.abs(offset.x)).toBe(0);
    expect(Math.abs(offset.y)).toBe(0);
  });

  test("a larger image stops at its edges", () => {
    const image = { width: 600, height: 500 };
    expect(clampOffset({ x: 999, y: -999 }, image, viewport, 1)).toEqual({
      x: 100,
      y: -100,
    });
    expect(clampOffset({ x: 20, y: 30 }, image, viewport, 1)).toEqual({
      x: 20,
      y: 30,
    });
  });

  test("zooming keeps the point under the cursor in place", () => {
    const pointer = { x: 80, y: -40 };
    const before = { x: 10, y: 20 };
    const after = getZoomOffset(before, pointer, 1, 2.5);
    const imagePoint = (offset: typeof before, scale: number) => ({
      x: (pointer.x - offset.x) / scale,
      y: (pointer.y - offset.y) / scale,
    });
    expect(imagePoint(after, 2.5)).toEqual(imagePoint(before, 1));
  });

  test("pinching zooms by the fingers' distance and follows them", () => {
    const start = {
      ...getPinch({ x: -50, y: 0 }, { x: 50, y: 0 }),
      scale: 1,
      offset: { x: 0, y: 0 },
    };
    expect(getPinchView(start, getPinch({ x: -100, y: 0 }, { x: 100, y: 0 }))).toEqual({
      scale: 2,
      offset: { x: 0, y: 0 },
    });
    expect(getPinchView(start, getPinch({ x: -30, y: 20 }, { x: 70, y: 20 }))).toEqual({
      scale: 1,
      offset: { x: 20, y: 20 },
    });
  });
});

const PATH = "/Images/photo.png";
const originalFetch = globalThis.fetch;
const addPhoto = (extra: { assetPath?: string } = {}) => {
  const { addItem, getItem } = useFilesStore.getState();
  addItem({ path: "/Images", name: "Images", isDirectory: true });
  addItem({ path: PATH, name: "photo.png", isDirectory: false, type: "png", ...extra });
  return getItem(PATH)?.uuid ?? "";
};

describe("loading a picture", () => {
  beforeEach(() => useFilesStore.getState().reset());
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test("returns the stored blob", async () => {
    const uuid = addPhoto();
    const blob = new Blob(["pixels"], { type: "image/png" });
    await dbOperations.put(STORES.IMAGES, { name: "photo.png", content: blob }, uuid);
    expect(await loadImageBlob(PATH)).toBe(blob);
  });

  test("finds a picture that is in the Trash, or in a trashed folder", async () => {
    const uuid = addPhoto();
    const blob = new Blob(["pixels"]);
    useFilesStore.getState().removeItem(PATH);
    await dbOperations.put(STORES.TRASH, { name: "photo.png", content: blob }, uuid);
    expect(await loadImageBlob(PATH)).toBe(blob);

    await dbOperations.delete(STORES.TRASH, uuid);
    await dbOperations.put(STORES.IMAGES, { name: "photo.png", content: blob }, uuid);
    expect(await loadImageBlob(PATH)).toBe(blob);
  });

  test("reads pictures stored as raw bytes or as a data URL", async () => {
    const uuid = addPhoto();
    const content = new TextEncoder().encode("pixels").buffer;
    await dbOperations.put(STORES.IMAGES, { name: "photo.png", content }, uuid);
    expect(await (await loadImageBlob(PATH))?.text()).toBe("pixels");

    await dbOperations.put(
      STORES.IMAGES,
      { name: "photo.png", content: `data:image/png;base64,${btoa("inline")}` },
      uuid
    );
    expect(await (await loadImageBlob(PATH))?.text()).toBe("inline");
  });

  test("gives null for a missing file, missing content and text", async () => {
    expect(await loadImageBlob("/Images/none.png")).toBeNull();
    globalThis.fetch = Object.assign(
      async () => Response.json({ directories: [], files: [] }),
      { preconnect: () => {} }
    );
    const uuid = addPhoto();
    expect(await loadImageBlob(PATH)).toBeNull();
    await dbOperations.put(STORES.IMAGES, { name: "x", content: "not a picture" }, uuid);
    expect(await loadImageBlob(PATH)).toBeNull();
  });

  test("fetches a bundled picture once, then keeps it", async () => {
    const uuid = addPhoto({ assetPath: "/assets/images/photo.png" });
    const requests = mock((url: string) => new Response(`from ${url}`));
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => requests(String(input)),
      { preconnect: () => {} }
    );

    const [first, second] = await Promise.all([
      loadImageBlob(PATH),
      loadImageBlob(PATH),
    ]);
    expect(await first?.text()).toBe("from /assets/images/photo.png");
    expect(await second?.text()).toBe("from /assets/images/photo.png");
    await loadImageBlob(PATH);
    expect(requests).toHaveBeenCalledTimes(1);
    expect(Object.keys(storedRecords(STORES.IMAGES))).toContain(uuid);
  });
});
