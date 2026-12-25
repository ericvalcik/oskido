import "./fake-indexeddb";
import { act, cleanup, click, render } from "./dom";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { AppSwitcher } from "../src/components/layout/AppSwitcher";
import { Desktop } from "../src/components/layout/desktop/Desktop";
import { openDesktopAlias } from "../src/components/layout/desktop/openDesktopAlias";
import { useDockDragDrop } from "../src/components/layout/dock/useDockDragDrop";
import { usePointerLongPress } from "../src/hooks/usePointerLongPress";
import { initializeI18n } from "../src/lib/i18n";
import { useFilesStore, type FileSystemItem } from "../src/stores/useFilesStore";
import { blockStrayFileDrops } from "../src/utils/strayFileDrops";

await initializeI18n();

const wait = (ms: number) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

const item = (path: string, extra: Partial<FileSystemItem> = {}): FileSystemItem => ({
  path,
  name: path.split("/").pop() ?? "",
  isDirectory: false,
  status: "active",
  ...extra,
});

const setItems = (...items: FileSystemItem[]) =>
  useFilesStore.setState({
    items: Object.fromEntries(items.map((entry) => [entry.path, entry])),
  });

const labels = () =>
  [...document.querySelectorAll("[data-desktop-item-id]")].map((element) =>
    element.textContent?.trim()
  );

function dragEvent(type: string, types: string[], target: EventTarget = document.body) {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
    dataTransfer: { types, dropEffect: "copy" },
  });
  target.dispatchEvent(event);
  return event;
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("desktop icons", () => {
  const toggleApp = mock((_appId: string, _initialData?: unknown) => {});
  const renderDesktop = () =>
    render(createElement(Desktop, { apps: [], toggleApp, desktopStyles: {} }));
  const openMenu = () =>
    act(async () => {
      document
        .querySelector(".desktop-background")
        ?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    });
  const choose = async (name: string) => {
    const choice = [...document.querySelectorAll<HTMLElement>("[role^=menuitem]")].find(
      (element) => element.textContent?.trim() === name
    );
    if (!choice) throw new Error(`No menu item named "${name}"`);
    await click(choice);
  };

  test("only the disk is left once every shortcut is deleted", async () => {
    setItems(item("/Desktop", { isDirectory: true }));
    await renderDesktop();
    expect(labels()).toEqual(["Macintosh HD"]);
  });

  test("Sort By orders the shortcuts by name or by kind", async () => {
    setItems(
      item("/Images/a.png", { type: "png" }),
      item("/Desktop/a.png", { aliasType: "file", aliasTarget: "/Images/a.png" }),
      item("/Desktop/Image Viewer", { aliasType: "app", aliasTarget: "image-viewer" })
    );
    await renderDesktop();
    expect(labels()).toEqual(["Macintosh HD", "a", "Image Viewer"]);

    await openMenu();
    await choose("Sort By");
    await choose("Kind");
    expect(labels()).toEqual(["Macintosh HD", "Image Viewer", "a"]);
  });

  test("Set Wallpaper opens the wallpaper settings", async () => {
    await renderDesktop();
    await openMenu();
    await choose("Set Wallpaper…");
    expect(toggleApp.mock.lastCall).toEqual(["control-panels", { defaultTab: "wallpaper" }]);
  });

  test("a shortcut to a folder opens Finder there", () => {
    const launchApp = mock((_appId: string, _options?: unknown) => {});
    openDesktopAlias(
      item("/Desktop/Trip", { aliasType: "file", aliasTarget: "/Images/Trip" }),
      {
        toggleApp: () => {},
        launchApp,
        getItem: (path) => item(path, { isDirectory: true }),
      }
    );
    expect(launchApp.mock.calls).toEqual([
      ["finder", { initialPath: "/Images/Trip", launchOrigin: undefined }],
    ]);
  });
});

test("the app switcher uses the same app names as the menu bar", async () => {
  await render(
    createElement(AppSwitcher, {
      isVisible: true,
      apps: [{ appId: "control-panels", instanceId: "1" }],
      selectedIndex: 0,
    })
  );
  expect(document.body.textContent).toContain("System Preferences");
});

describe("dragging", () => {
  test("cancels a long press, so its menu can't open mid-drag", async () => {
    const onLongPress = mock(() => {});
    function Probe() {
      const { onMouseDown } = usePointerLongPress(onLongPress, { delay: 10 });
      return createElement("div", { id: "probe", onMouseDown });
    }
    await render(createElement(Probe));
    const press = () =>
      document
        .getElementById("probe")
        ?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));

    press();
    dragEvent("dragstart", []);
    await wait(30);
    expect(onLongPress).not.toHaveBeenCalled();

    press();
    await wait(30);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  test("the Dock closes its gap after a drop anywhere", async () => {
    let gap: number | null = null;
    function Probe() {
      const dock = useDockDragDrop({
        pinnedItems: [{ type: "app", id: "finder" }],
        effectiveDockScale: 1,
        scaledPadding: 0,
        getFileItem: () => undefined,
        addDockItem: () => true,
        removeDockItem: () => {},
        reorderItems: () => {},
        dockBarRef: { current: null },
        iconRefsMap: { current: new Map() },
      });
      gap = dock.externalDragIndex;
      return createElement("div", { id: "dock", onDragOver: dock.handleDockDragOver });
    }
    await render(createElement(Probe));
    const dock = document.getElementById("dock") ?? document.body;
    for (const end of ["drop", "dragend"]) {
      await act(async () => void dragEvent("dragover", ["application/json"], dock));
      expect(gap).toBe(1);
      dragEvent(end, []);
      await wait(5);
      expect(gap).toBeNull();
    }
  });

  test("a computer file dropped where nothing takes it doesn't replace the page", () => {
    const remove = blockStrayFileDrops();
    const over = dragEvent("dragover", ["Files"]);
    expect(over.defaultPrevented).toBe(true);
    expect(over.dataTransfer.dropEffect).toBe("none");
    expect(dragEvent("drop", ["Files"]).defaultPrevented).toBe(true);
    expect(dragEvent("dragover", ["text/plain"]).defaultPrevented).toBe(false);

    const accept = (event: Event) => event.preventDefault();
    document.body.addEventListener("dragover", accept);
    expect(dragEvent("dragover", ["Files"]).dataTransfer.dropEffect).toBe("copy");
    document.body.removeEventListener("dragover", accept);

    remove();
    expect(dragEvent("dragover", ["Files"]).defaultPrevented).toBe(false);
  });
});
