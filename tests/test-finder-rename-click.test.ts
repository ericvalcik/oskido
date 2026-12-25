import {
  afterEach,
  beforeEach,
  describe,
  expect,
  mock,
  test,
} from "bun:test";
import { act, cleanup, render } from "./dom";
import { createElement, useState } from "react";
import { FileList } from "../src/apps/finder/components/FileList";
import type { FileItem } from "../src/apps/finder/components/file-list/types";

/** Time between the second click and the rename, with some room. */
const RENAME_DELAY_MS = 700;

const files: FileItem[] = ["a.md", "b.md"].map((name) => ({
  name,
  isDirectory: false,
  path: `/Documents/${name}`,
}));
const folder: FileItem = {
  name: "Work",
  isDirectory: true,
  path: "/Documents/Work",
};

const onRename = mock((_path: string) => {});
const onOpen = mock((_path: string) => {});

function Harness({ viewType }: { viewType: "small" | "list" }) {
  const [selected, setSelected] = useState<string[]>([]);
  const all = [...files, folder];
  return createElement(FileList, {
    files: all,
    viewType,
    currentPath: "/Documents",
    selectedFiles: selected,
    selectedFile: all.find((file) => file.path === selected.at(-1)),
    selectionAnchorPath: selected.at(-1) ?? null,
    getFileType: () => "Text",
    onFileOpen: (file) => onOpen(file.path),
    onFileSelect: (_file, options) => setSelected(options?.selectedPaths ?? []),
    onRenameRequest: (file) => onRename(file.path),
  });
}

function item(path: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    `[data-file-path="${path}"]`
  );
  if (!element) throw new Error(`No item for ${path}`);
  return element;
}

function nameOf(path: string): HTMLElement {
  const element = item(path).querySelector<HTMLElement>("[data-file-name]");
  if (!element) throw new Error(`No name for ${path}`);
  return element;
}

const send = (target: HTMLElement, type: string) =>
  act(async () => {
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })
    );
  });

/** One full press with the mouse. */
async function press(target: HTMLElement) {
  await send(target, "mousedown");
  await send(target, "mouseup");
  await send(target, "click");
}

const wait = (ms: number) => act(() => Bun.sleep(ms));

beforeEach(() => {
  onRename.mockClear();
  onOpen.mockClear();
});
afterEach(cleanup);

for (const viewType of ["small", "list"] as const) {
  describe(`renaming by clicking, ${viewType} view`, () => {
    const [a, b] = files.map((file) => file.path);

    test("the click that selects a file does not rename it", async () => {
      await render(createElement(Harness, { viewType }));
      await press(nameOf(a));
      await wait(RENAME_DELAY_MS);
      expect(onRename).not.toHaveBeenCalled();
    });

    test("a second click on the name renames, after a pause", async () => {
      await render(createElement(Harness, { viewType }));
      await press(nameOf(a));
      await press(nameOf(a));
      expect(onRename).not.toHaveBeenCalled();
      await wait(RENAME_DELAY_MS);
      expect(onRename.mock.calls).toEqual([[a]]);
    });

    test("folders are renamed the same way", async () => {
      await render(createElement(Harness, { viewType }));
      await press(nameOf(folder.path));
      await wait(RENAME_DELAY_MS);
      expect(onRename).not.toHaveBeenCalled();
      await press(nameOf(folder.path));
      await wait(RENAME_DELAY_MS);
      expect(onRename.mock.calls).toEqual([[folder.path]]);
    });

    test("a second click beside the name does nothing", async () => {
      await render(createElement(Harness, { viewType }));
      await press(nameOf(a));
      const icon = item(a).querySelector("img");
      if (!icon) throw new Error("No icon");
      await press(icon);
      await wait(RENAME_DELAY_MS);
      expect(onRename).not.toHaveBeenCalled();
    });

    test("a double click opens the file instead", async () => {
      await render(createElement(Harness, { viewType }));
      await press(nameOf(a));
      await press(nameOf(a));
      await send(nameOf(a), "dblclick");
      await wait(RENAME_DELAY_MS);
      expect(onOpen.mock.calls).toEqual([[a]]);
      expect(onRename).not.toHaveBeenCalled();
    });

    test("selecting another file cancels the rename", async () => {
      await render(createElement(Harness, { viewType }));
      await press(nameOf(a));
      await press(nameOf(a));
      await press(nameOf(b));
      await wait(RENAME_DELAY_MS);
      expect(onRename).not.toHaveBeenCalled();
    });
  });
}
