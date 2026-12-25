import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Session } from "electron";

const openExternal = mock(async (_url: string) => {});
mock.module("electron", () => ({
  protocol: { registerSchemesAsPrivileged: () => {} },
  shell: { openExternal },
}));
const { BUNDLED_APP_URL, handleAppProtocol, isBundledAppUrl } = await import(
  "../electron/appProtocol"
);
const { openExternalUrl } = await import("../electron/externalLinks");

let folder = "";
let handler: (request: Request) => Promise<Response>;

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "oskido-protocol-"));
  const dist = join(folder, "dist");
  mkdirSync(join(dist, "assets"), { recursive: true });
  mkdirSync(join(folder, "dist-other"));
  writeFileSync(join(dist, "index.html"), "<title>oskido</title>");
  writeFileSync(join(dist, "assets", "app.js"), "0123456789");
  writeFileSync(join(dist, "assets", "with space.txt"), "spaced");
  writeFileSync(join(dist, "assets", "empty.css"), "");
  writeFileSync(join(folder, "secret.txt"), "secret");
  writeFileSync(join(folder, "dist-other", "secret.txt"), "secret");

  const session = {
    protocol: {
      handle: (_scheme: string, handle: typeof handler) => {
        handler = handle;
      },
    },
  };
  handleAppProtocol(session as unknown as Session, dist);
});
afterAll(() => rmSync(folder, { recursive: true }));

const get = (
  path: string,
  headers: Record<string, string> = {},
  method = "GET"
) => handler(new Request(new URL(path, BUNDLED_APP_URL), { headers, method }));
const page = { accept: "text/html,application/xhtml+xml" };

describe("serving the bundled app", () => {
  test("files come with their type and size", async () => {
    const response = await get("/assets/app.js");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(response.headers.get("content-length")).toBe("10");
    expect(await response.text()).toBe("0123456789");
  });

  test("escaped names and empty files work", async () => {
    expect(await (await get("/assets/with%20space.txt")).text()).toBe("spaced");
    const empty = await get("/assets/empty.css");
    expect(empty.status).toBe(200);
    expect(await empty.text()).toBe("");
  });

  test("the start page and app addresses give index.html", async () => {
    for (const path of ["/", "/finder", "/image-viewer/open"]) {
      const response = await get(path, page);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("oskido");
    }
  });

  test("a missing file is a 404, not the start page", async () => {
    expect((await get("/assets/gone.js")).status).toBe(404);
    expect((await get("/assets/gone.js", page)).status).toBe(404);
    expect((await get("/data/missing")).status).toBe(404);
    expect((await get("/assets")).status).toBe(404);
  });

  test("nothing outside the bundle can be read", async () => {
    for (const path of [
      "/../secret.txt",
      "/%2e%2e/secret.txt",
      "/..%2fsecret.txt",
      "/assets/..%2f..%2fsecret.txt",
      "/..%2fdist-other%2fsecret.txt",
      "/%2e%2e%2f%2e%2e%2f%2e%2e%2fetc%2fpasswd",
    ]) {
      const response = await get(path);
      expect([400, 404]).toContain(response.status);
      expect(await response.text()).not.toContain("secret");
    }
  });

  test("broken addresses are refused", async () => {
    expect((await get("/%E0%A4%A")).status).toBe(400);
    expect((await get("/assets/app.js%00.png")).status).toBe(400);
  });

  test("only reading is allowed, and only for this app's address", async () => {
    expect((await get("/", {}, "POST")).status).toBe(405);
    const head = await get("/assets/app.js", {}, "HEAD");
    expect(head.headers.get("content-length")).toBe("10");
    expect(await head.text()).toBe("");
    expect((await handler(new Request("oskido://other/index.html"))).status).toBe(404);
  });

  test("sounds and videos can ask for a part", async () => {
    const part = async (range: string) => {
      const response = await get("/assets/app.js", { range });
      return [response.status, response.headers.get("content-range"), await response.text()];
    };
    expect(await part("bytes=2-4")).toEqual([206, "bytes 2-4/10", "234"]);
    expect(await part("bytes=7-")).toEqual([206, "bytes 7-9/10", "789"]);
    expect(await part("bytes=-3")).toEqual([206, "bytes 7-9/10", "789"]);
    expect(await part("bytes=5-99")).toEqual([206, "bytes 5-9/10", "56789"]);
    expect(await part("bytes=10-")).toEqual([416, "bytes */10", ""]);
    expect(await part("items=1-2")).toEqual([200, null, "0123456789"]);
  });
});

test("isBundledAppUrl accepts this app's address only", () => {
  expect(isBundledAppUrl(new URL("oskido://app/finder"))).toBe(true);
  for (const url of ["oskido://evil/", "https://app/", "file:///app/", "oskido://app.evil/"]) {
    expect(isBundledAppUrl(new URL(url))).toBe(false);
  }
});

describe("links to the outside", () => {
  beforeEach(() => openExternal.mockClear());

  test("web and mail links open in the system's app", () => {
    for (const url of ["https://example.com/a?b=1", "http://example.com/", "mailto:a@example.com"]) {
      openExternalUrl(url);
      expect(openExternal).toHaveBeenLastCalledWith(url);
    }
  });

  test("everything else is ignored", () => {
    for (const url of [
      "file:///etc/passwd",
      "javascript:alert(1)",
      "smb://server/share",
      "x-apple.systempreferences:",
      "oskido://app/",
      "not a link",
      "",
    ]) {
      openExternalUrl(url);
    }
    expect(openExternal).not.toHaveBeenCalled();
  });
});
