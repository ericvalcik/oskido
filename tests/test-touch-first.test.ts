import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cleanup, render } from "./dom";
import { useIsTouchFirst } from "../src/hooks/useIsTouchFirst";

let isTouchFirst: boolean | undefined;
let matching: string[] = [];
const originalMatchMedia = window.matchMedia;

function Probe() {
  isTouchFirst = useIsTouchFirst();
  return null;
}

async function measure({
  width = 1280,
  touchPoints = 0,
  media = [] as string[],
} = {}): Promise<boolean | undefined> {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: width,
  });
  Object.defineProperty(navigator, "maxTouchPoints", {
    configurable: true,
    value: touchPoints,
  });
  matching = media;
  await render(createElement(Probe));
  return isTouchFirst;
}

beforeEach(() => {
  // happy-dom defines this handler; desktop browsers don't.
  Reflect.deleteProperty(window, "ontouchstart");
  window.matchMedia = (query: string) =>
    Object.assign(new EventTarget(), {
      matches: matching.includes(query),
      media: query,
    }) as MediaQueryList;
});

afterEach(async () => {
  await cleanup();
  window.matchMedia = originalMatchMedia;
});

describe("swipe instead of hover for a hidden Dock", () => {
  test("not on a desktop with a mouse", async () => {
    expect(await measure()).toBe(false);
  });

  test("on a narrow window", async () => {
    expect(await measure({ width: 400 })).toBe(true);
  });

  test("on a touch screen", async () => {
    expect(await measure({ touchPoints: 5 })).toBe(true);
  });

  test("on a coarse pointer alone, as on many Android tablets", async () => {
    expect(await measure({ media: ["(pointer: coarse)"] })).toBe(true);
  });

  test("on a phone held sideways", async () => {
    expect(await measure({ media: ["(max-height: 520px)"] })).toBe(true);
  });
});
