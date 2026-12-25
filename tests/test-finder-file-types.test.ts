import { describe, expect, test } from "bun:test";
import { getFileTypeFromExtension } from "../src/apps/finder/utils/fileSystemHelpers";
import { getIconPath } from "../src/apps/finder/components/file-list/fileListUtils";
import { isImageFile } from "../src/utils/indexedDBOperations";

const file = (name: string, extra: { type?: string; icon?: string } = {}) => ({
  name,
  isDirectory: false,
  path: `/Documents/${name}`,
  ...extra,
});

describe("Finder file types", () => {
  test("come from the extension, whatever its case", () => {
    expect(getFileTypeFromExtension("Note.TXT")).toBe("text");
    expect(getFileTypeFromExtension("README.md")).toBe("markdown");
    expect(getFileTypeFromExtension("photo.jpeg")).toBe("jpg");
    expect(getFileTypeFromExtension("Meditations.epub")).toBe("epub");
    expect(getFileTypeFromExtension("archive.zip")).toBe("unknown");
    expect(getFileTypeFromExtension("LICENSE")).toBe("unknown");
  });

  test("images are recognised by extension or by type", () => {
    expect(isImageFile(file("photo.WEBP"))).toBe(true);
    expect(isImageFile(file("photo", { type: "png" }))).toBe(true);
    expect(isImageFile(file("note.md"))).toBe(false);
  });

  test("icons: own icon first, then text, folder and plain file", () => {
    expect(getIconPath(file("a.md", { icon: "/icons/x.png" }))).toBe("/icons/x.png");
    expect(getIconPath(file("a.md"))).toBe("/icons/file-text.png");
    expect(getIconPath(file("a.epub"))).toBe("/icons/file.png");
    expect(getIconPath({ ...file("Folder"), isDirectory: true })).toBe(
      "/icons/directory.png"
    );
  });
});
