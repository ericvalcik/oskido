import {
  afterEach,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import { cleanup, click, getButton, render } from "./dom";
import { createElement } from "react";
import { initializeI18n } from "../src/lib/i18n";
import {
  AppErrorBoundary,
  DesktopErrorBoundary,
} from "../src/components/errors/ErrorBoundaries";

await initializeI18n();

function Crash(): never {
  throw new Error("boom");
}

const reportError = mock((_error: unknown) => {});
let consoleError: ReturnType<typeof spyOn>;

beforeEach(() => {
  reportError.mockClear();
  window.reportError = reportError;
  consoleError = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  await cleanup();
  consoleError.mockRestore();
});

const appBoundary = (
  instanceId: string,
  child: ReturnType<typeof createElement>,
  handlers: Partial<{
    onRelaunch: () => void;
    onQuit: () => void;
    onCrash: () => void;
  }> = {}
) =>
  createElement(
    AppErrorBoundary,
    {
      key: instanceId,
      appId: "image-viewer",
      appName: "Image Viewer",
      instanceId,
      onRelaunch: () => {},
      onQuit: () => {},
      ...handlers,
      children: child,
    }
  );

describe("app error boundary", () => {
  test("a crashed window leaves the others alone and is reported once", async () => {
    const onCrash = mock(() => {});
    await render([
      appBoundary("1", createElement(Crash), { onCrash }),
      appBoundary("2", createElement("p", { id: "healthy" }, "still here")),
    ]);

    expect(document.querySelector("#healthy")?.textContent).toBe("still here");
    expect(document.body.textContent).toContain(
      "Image Viewer quit unexpectedly"
    );
    expect(onCrash).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  test("offers to relaunch or quit the crashed window", async () => {
    const onRelaunch = mock(() => {});
    const onQuit = mock(() => {});
    await render(
      appBoundary("1", createElement(Crash), { onRelaunch, onQuit })
    );

    await click(getButton("Relaunch"));
    expect(onRelaunch).toHaveBeenCalledTimes(1);
    expect(onQuit).not.toHaveBeenCalled();
    await click(getButton("Quit"));
    expect(onQuit).toHaveBeenCalledTimes(1);
  });
});

describe("desktop error boundary", () => {
  test("shows a reload dialog instead of a blank page", async () => {
    await render(
      createElement(DesktopErrorBoundary, { children: createElement(Crash) })
    );

    expect(document.body.textContent).toContain("Desktop quit unexpectedly");
    expect(getButton("Reload Desktop")).toBeDefined();
    expect(reportError).toHaveBeenCalledTimes(1);
  });
});
