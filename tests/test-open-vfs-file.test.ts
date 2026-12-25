import "./dom";
import { beforeEach, describe, expect, mock, test } from "bun:test";

const toastError = mock((_message: string) => {});
mock.module("sonner", () => ({ toast: { error: toastError } }));
const { openVfsFile } = await import("../src/utils/openVfsFile");
const { initializeI18n } = await import("../src/lib/i18n");
await initializeI18n();

const launchApp = mock((_appId: string, _options?: unknown) => {});
const launchOrigin = { x: 1, y: 2, width: 3, height: 4 };

beforeEach(() => {
  launchApp.mockClear();
  toastError.mockClear();
});

describe("opening a file", () => {
  test("an application starts that app", () => {
    openVfsFile(
      { path: "/Applications/Control Panels", name: "Control Panels", appId: "control-panels" },
      launchApp,
      launchOrigin
    );
    expect(launchApp.mock.calls).toEqual([["control-panels", { launchOrigin }]]);
  });

  test("a picture opens in Image Viewer, whichever folder it is in", () => {
    for (const path of [
      "/Images/a.png",
      "/Images/Trip/b.JPG",
      "/Downloads/c.webp",
      "/Documents/d.gif",
    ]) {
      launchApp.mockClear();
      openVfsFile({ path, name: path.split("/").pop() ?? "" }, launchApp, launchOrigin);
      expect(launchApp.mock.calls).toEqual([
        ["image-viewer", { initialData: { path }, launchOrigin }],
      ]);
    }
    expect(toastError).not.toHaveBeenCalled();
  });

  test("a picture without an extension is known by its type", () => {
    openVfsFile({ path: "/Images/scan", name: "scan", type: "png" }, launchApp);
    expect(launchApp).toHaveBeenCalledTimes(1);
  });

  test("anything else says that no app can open it", () => {
    for (const name of ["README.md", "song.mp3", "book.epub", "page.html"]) {
      openVfsFile({ path: `/Documents/${name}`, name }, launchApp);
      expect(toastError.mock.lastCall?.[0]).toContain(name);
    }
    expect(launchApp).not.toHaveBeenCalled();
  });
});
