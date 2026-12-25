import { protocol, type Session } from "electron";
import { createReadStream, promises as fs, type Stats } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

/**
 * Serves the bundled renderer (`dist/`) from `oskido://app/`.
 *
 * A standard, secure scheme gives the page a real origin, so absolute asset
 * paths, client-side routes, workers, localStorage and IndexedDB behave as they
 * do over https. The scheme is internal to Electron: it is not registered with
 * the operating system as a URL handler.
 *
 * Renaming the scheme or host changes the origin and orphans saved user data.
 */
const APP_SCHEME = "oskido";
const APP_HOST = "app";

export const BUNDLED_APP_URL = `${APP_SCHEME}://${APP_HOST}/`;

const MIME_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".m4a": "audio/mp4",
  ".mjs": "text/javascript; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".otf": "font/otf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".wav": "audio/wav",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** Must run before the app `ready` event. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      // Service workers stay off: the files are already local, and a worker
      // could keep serving an old build after the app is replaced.
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
      },
    },
  ]);
}

/**
 * Node reports the origin of custom schemes as "null", so compare the parts.
 */
export function isBundledAppUrl(url: URL): boolean {
  return url.protocol === `${APP_SCHEME}:` && url.host === APP_HOST;
}

/** Map a URL path to a file inside `root`, or null if it would escape it. */
function resolveInside(root: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) {
    return null;
  }

  const target = path.resolve(root, `.${decoded}`);
  return target === root || target.startsWith(root + path.sep) ? target : null;
}

async function statFile(filePath: string): Promise<Stats | null> {
  try {
    const stats = await fs.stat(filePath);
    return stats.isFile() ? stats : null;
  } catch {
    return null;
  }
}

/** Client-side routes are page loads without a file extension (`/finder`). */
function isAppRoute(request: Request, pathname: string): boolean {
  return (
    path.posix.extname(pathname) === "" &&
    (request.headers.get("accept") ?? "").includes("text/html")
  );
}

/** Parse a single `bytes=` range. Null means "serve the whole file". */
function parseRange(
  header: string | null,
  size: number
): { start: number; end: number } | "unsatisfiable" | null {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) {
    return null;
  }

  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start > end || start >= size ? "unsatisfiable" : { start, end };
}

async function serveFile(
  request: Request,
  filePath: string,
  stats: Stats
): Promise<Response> {
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type":
      MIME_TYPES[path.extname(filePath).toLowerCase()] ??
      "application/octet-stream",
  });

  const range = parseRange(request.headers.get("range"), stats.size);
  if (range === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${stats.size}`);
    return new Response(null, { status: 416, headers });
  }

  const { start, end } = range ?? { start: 0, end: stats.size - 1 };
  headers.set("Content-Length", String(end - start + 1));
  if (range) {
    headers.set("Content-Range", `bytes ${start}-${end}/${stats.size}`);
  }

  const body =
    request.method === "HEAD" || stats.size === 0
      ? null
      : (Readable.toWeb(
          createReadStream(filePath, { start, end })
        ) as ReadableStream<Uint8Array>);
  return new Response(body, { status: range ? 206 : 200, headers });
}

/** Serve `distDir` to `session`. Call after the app `ready` event. */
export function handleAppProtocol(session: Session, distDir: string): void {
  const root = path.resolve(distDir);
  const indexPath = path.join(root, "index.html");

  session.protocol.handle(APP_SCHEME, async (request) => {
    const url = new URL(request.url);
    if (!isBundledAppUrl(url)) {
      return new Response("Not found", { status: 404 });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405 });
    }

    const target = resolveInside(root, url.pathname);
    if (!target) {
      return new Response("Bad request", { status: 400 });
    }

    const stats = await statFile(target);
    if (stats) {
      return serveFile(request, target, stats);
    }

    if (url.pathname === "/" || isAppRoute(request, url.pathname)) {
      const indexStats = await statFile(indexPath);
      if (indexStats) {
        return serveFile(request, indexPath, indexStats);
      }
    }
    return new Response("Not found", { status: 404 });
  });
}
