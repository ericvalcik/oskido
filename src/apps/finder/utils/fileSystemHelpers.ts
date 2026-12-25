import { FileItem as DisplayFileItem } from "../components/FileList";
import type { FileSystemItem } from "@/stores/useFilesStore";

// Type for items displayed in the UI (might include contentUrl)
export interface ExtendedDisplayFileItem
  extends Omit<DisplayFileItem, "content"> {
  content?: string | Blob; // Keep content for passing to apps
  contentUrl?: string;
  originalPath?: string; // For trash items
  deletedAt?: number; // For trash items
  status?: "active" | "trashed"; // Include status for potential UI differences
}

export const getParentPath = (path: string): string => {
  if (path === "/") return "/";
  const parts = path.split("/").filter(Boolean);
  if (parts.length <= 1) return "/";
  return `/${parts.slice(0, -1).join("/")}`;
};

/** The folder itself if it is still there, otherwise its nearest existing parent. */
export function findExistingFolder(
  path: string,
  items: Record<string, FileSystemItem>
): string {
  let folder = path;
  while (folder !== "/") {
    const item = items[folder];
    if (item?.isDirectory && item.status === "active") return folder;
    folder = getParentPath(folder);
  }
  return folder;
}

export const arePathArraysEqual = (
  first: readonly string[],
  second: readonly string[]
) =>
  first.length === second.length &&
  first.every((path, index) => path === second[index]);

const SYSTEM_FOLDERS = new Set([
  "/",
  "/Applications",
  "/Desktop",
  "/Documents",
  "/Downloads",
  "/Images",
  "/Trash",
]);

/** Whether the visitor may rename an item or move it to the Trash. */
export function canChangeItem(item: { path: string; status?: string }): boolean {
  return (
    item.status !== "trashed" &&
    !SYSTEM_FOLDERS.has(item.path) &&
    !item.path.startsWith("/Applications/")
  );
}

export const DEFAULT_FILE_PATHS = new Set([
  "/Documents/README.md",
  "/Documents/Quick Tips.md",
  "/Images/steve-jobs.png",
  "/Images/susan-kare.png",
]);

// --- Helper Functions --- //

// Get specific type from extension
export function getFileTypeFromExtension(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || "unknown";
  switch (ext) {
    case "app":
      return "application";
    case "md":
      return "markdown";
    case "txt":
      return "text";
    case "png":
      return ext;
    case "jpg":
    case "jpeg":
      return "jpg"; // Standardize to jpg for jpeg/jpg files
    case "gif":
      return ext;
    case "webp":
      return ext;
    case "bmp":
      return ext;
    case "svg":
      return ext;
    case "avif":
      return ext;
    case "html":
    case "htm":
      return "html";
    case "epub":
      return "epub";
    default:
      return "unknown";
  }
}
