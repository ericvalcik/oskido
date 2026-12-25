import "./dom";
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { saveBlobToDevice } from "../src/utils/nativeFileDialogs";
import type { RyosDesktopApi } from "../src/types/ryos-desktop";

describe("saveBlobToDevice", () => {
  const click = spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    () => {}
  );

  afterEach(() => {
    delete window.ryosDesktop;
    click.mockClear();
  });

  test("downloads in the browser", async () => {
    await saveBlobToDevice(new Blob(["x"]), "backup.gz");
    expect(click).toHaveBeenCalledTimes(1);
  });

  test("canceling the desktop dialog does not start a download", async () => {
    window.ryosDesktop = {
      saveFile: async () => ({ canceled: true }),
    } as unknown as RyosDesktopApi;
    await saveBlobToDevice(new Blob(["x"]), "backup.gz");
    expect(click).not.toHaveBeenCalled();
  });
});
