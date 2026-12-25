import type { FileItem } from "./types";

export function getIconPath(file: FileItem): string {
  if (file.icon) return file.icon;
  if (file.isDirectory) return "/icons/directory.png";
  if (file.name.endsWith(".txt") || file.name.endsWith(".md"))
    return "/icons/file-text.png";
  return "/icons/file.png";
}
