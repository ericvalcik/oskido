import { shell } from "electron";

const EXTERNAL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/** Open a web or mail link in the system's default app; ignore anything else. */
export function openExternalUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }

  if (EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
    void shell.openExternal(parsed.href);
  }
}
