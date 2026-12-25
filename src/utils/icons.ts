// Utility for resolving themed icon paths using a pre-generated manifest.
// Generated manifest: public/icons/manifest.json
// Icons come from the `macosx` set, then `default`, then a generic file icon.
import { useEffect, useState } from "react";
import { ICON_THEME } from "@/themes";
import { abortableFetch } from "./abortableFetch";
//
// Note: Icon cache busting via ?v= query params was removed because:
// 1. Service worker uses ignoreSearch: true for images (query params are ignored)
// 2. Prefetching now uses cache: 'reload' to bypass browser HTTP cache
// 3. On updates, all caches are cleared before prefetching fresh icons

interface IconManifest {
  version: number;
  generatedAt: string;
  themes: Record<string, string[]>;
}

const GENERIC_ICON = "file.png";

let manifestCache: IconManifest | null = null;
let manifestPromise: Promise<IconManifest> | null = null;

async function loadManifest(): Promise<IconManifest> {
  if (manifestCache) return manifestCache;
  if (!manifestPromise) {
    manifestPromise = abortableFetch("/icons/manifest.json", {
      cache: "no-store",
      timeout: 15000,
      retry: { maxAttempts: 1, initialDelayMs: 250 },
    })
      .then((r) => {
        if (!r.ok) throw new Error(`Failed to load icon manifest: ${r.status}`);
        return r.json();
      })
      .then((data) => {
        manifestCache = data;
        return data;
      });
  }
  return manifestPromise;
}

function pickIconPath(name: string, manifest = manifestCache): string {
  // Until the manifest loads, assume the icon is in the set to avoid a flash.
  if (!manifest || manifest.themes[ICON_THEME]?.includes(name)) {
    return `/icons/${ICON_THEME}/${name}`;
  }
  if (manifest.themes.default?.includes(name)) {
    return defaultIconPathForLogicalName(name);
  }
  // Saved files can name an icon that no longer ships.
  return `/icons/${ICON_THEME}/${GENERIC_ICON}`;
}

/**
 * Icon set folders that may appear in stored paths. The last three belonged to
 * themes that no longer exist; files saved back then still point at them.
 */
const ICON_SET_FOLDERS = ["default", ICON_THEME, "system7", "xp", "win98"];

// --- Legacy-aware resolver ---
// Accepts legacy stored values like /icons/file-text.png (no theme segment) or
// themed paths (/icons/default/file-text.png) or plain logical names (file-text.png).
export function resolveIconLegacyAware(iconOrName: string): string {
  // Pass through absolute/remote URLs & data/blob URIs
  if (/^(https?:|data:|blob:|\/\/)/i.test(iconOrName)) {
    return iconOrName;
  }
  // If it's already a full /icons/... path, try to reduce to a relative name.
  if (iconOrName.startsWith("/icons/")) {
    const rest = iconOrName.slice("/icons/".length); // e.g. default/file.png OR file.png OR macpaint/brush.png
    const parts = rest.split("/");
    const maybeTheme = parts[0];
    if (ICON_SET_FOLDERS.includes(maybeTheme)) {
      const relative = parts.slice(1).join("/");
      if (!relative) return iconOrName; // nothing after the folder
      return pickIconPath(relative);
    }
    // Not an icon set folder; treat whole rest as a logical name (already relative).
    return pickIconPath(rest);
  }
  // Otherwise treat as relative logical name.
  return pickIconPath(iconOrName);
}

export function normalizeSameOriginIconPath(src: string): string | null {
  const withoutHash = src.split("#")[0];
  if (withoutHash.startsWith("/icons/")) {
    return withoutHash;
  }
  if (!/^https?:\/\//i.test(withoutHash)) {
    return null;
  }

  try {
    if (typeof window === "undefined") {
      return null;
    }
    const url = new URL(withoutHash);
    if (
      url.origin !== window.location.origin ||
      !url.pathname.startsWith("/icons/")
    ) {
      return null;
    }
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

function defaultIconPathForLogicalName(logicalName: string): string {
  return `/icons/default/${logicalName}`;
}

export function getIconRecoveryCandidates(
  failedSrc: string | null,
  logicalName: string
): string[] {
  const failedPath = failedSrc ? normalizeSameOriginIconPath(failedSrc) : null;
  return [
    ...(failedPath && !failedPath.startsWith("/icons/default/")
      ? [failedPath]
      : []),
    defaultIconPathForLogicalName(logicalName),
  ];
}

export async function createCachedIconObjectUrl(
  iconPath: string
): Promise<string | null> {
  const normalizedPath = normalizeSameOriginIconPath(iconPath);
  if (
    !normalizedPath ||
    typeof caches === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return null;
  }

  try {
    const response = await caches.match(normalizedPath, {
      ignoreSearch: true,
    });
    if (!response?.ok) {
      return null;
    }
    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  }
}

/** React hook (lazy, no suspense) that resolves an icon name to its path. */
export function useIconPath(name: string) {
  // Start with an optimistic path to prevent flash.
  const [path, setPath] = useState(pickIconPath(name));
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const m = await loadManifest();
        if (cancelled) return;
        // Re-evaluate with manifest; may fallback if icon not present.
        setPath(pickIconPath(name, m));
      } catch {
        // ignore; optimistic path already set
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [name]);
  return path;
}
