import { describe, expect, test } from "bun:test";
import {
  dropRemovedAppItems,
  type FileSystemItem,
} from "../src/stores/useFilesStore";
import defaults from "../public/data/filesystem.json";

const item = (
  path: string,
  extra: Partial<FileSystemItem> = {}
): [string, FileSystemItem] => [
  path,
  {
    path,
    name: path.split("/").pop() ?? path,
    isDirectory: false,
    status: "active",
    ...extra,
  },
];
const folder = (path: string, type = "directory") =>
  item(path, { isDirectory: true, type });
const defaultBook = item("/Books/Meditations - Marcus Aurelius.epub", {
  type: "epub",
  size: 1378157,
});

const REMOVED = ["/Music", "/Videos", "/Sites", "/Applets", "/Books"];

describe("folders of removed apps", () => {
  test("are not in the default file system", () => {
    const paths = [...defaults.directories, ...defaults.files].map((i) => i.path);
    for (const path of REMOVED) {
      expect(paths.some((p) => p === path || p.startsWith(`${path}/`))).toBe(false);
    }
  });

  test("go away when they only hold defaults", () => {
    const result = dropRemovedAppItems(
      Object.fromEntries([
        folder("/Documents"),
        ...REMOVED.map((path) => folder(path, "directory-virtual")),
        defaultBook,
      ])
    );
    expect(Object.keys(result)).toEqual(["/Documents"]);
  });

  test("stay as ordinary folders when they hold the visitor's files", () => {
    const result = dropRemovedAppItems(
      Object.fromEntries([
        folder("/Books"),
        defaultBook,
        item("/Books/mine.epub"),
        folder("/Applets"),
        item("/Applets/old.html", { status: "trashed" }),
        folder("/Music", "directory-virtual"),
        item("/Music/song.mp3"),
      ])
    );
    expect(Object.keys(result).sort()).toEqual([
      "/Applets",
      "/Applets/old.html",
      "/Books",
      "/Books/mine.epub",
      "/Music",
      "/Music/song.mp3",
    ]);
    expect(result["/Music"].type).toBe("directory");
  });

  test("a visitor's own file with the default book's name is kept", () => {
    const own = item(defaultBook[0], { type: "epub", size: 42 });
    const result = dropRemovedAppItems(Object.fromEntries([folder("/Books"), own]));
    expect(Object.keys(result)).toEqual(["/Books", own[0]]);
  });
});
