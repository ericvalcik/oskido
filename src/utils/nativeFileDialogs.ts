import type { RyosDesktopFileFilter } from "@/types/ryos-desktop";

type NativeFileFilter = RyosDesktopFileFilter;

interface SaveNativeFileOptions {
  title?: string;
  defaultPath: string;
  filters?: NativeFileFilter[];
}

function getDesktopApi() {
  return typeof window !== "undefined" ? window.ryosDesktop : undefined;
}

/** False when there is no native dialog; true once it was shown, even if canceled. */
async function saveBlobWithNativeDialog(
  blob: Blob,
  options: SaveNativeFileOptions
): Promise<boolean> {
  const api = getDesktopApi();
  if (!api?.saveFile) {
    return false;
  }

  await api.saveFile({
    title: options.title,
    defaultPath: options.defaultPath,
    filters: options.filters,
    data: await blob.arrayBuffer(),
  });

  return true;
}

export async function saveBlobToDevice(
  blob: Blob,
  filename: string,
  options: Omit<SaveNativeFileOptions, "defaultPath"> = {}
): Promise<void> {
  const handled = await saveBlobWithNativeDialog(blob, {
    ...options,
    defaultPath: filename,
  });

  if (handled) {
    return;
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
