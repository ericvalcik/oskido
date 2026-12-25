#!/usr/bin/env bun

import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { applyLanguage, initializeI18n } from "../src/lib/i18n";
import {
  compareFinderItemsByDisplayName,
  getFinderDisplayName,
  type FinderDisplayItem,
} from "../src/utils/finderDisplay";

const applications: FinderDisplayItem[] = [
  {
    name: "Image Viewer.app",
    isDirectory: false,
    path: "/Applications/Image Viewer.app",
    appId: "image-viewer",
  },
  {
    name: "Control Panels.app",
    isDirectory: false,
    path: "/Applications/Control Panels.app",
    appId: "control-panels",
  },
];

describe("finder localized display sorting", () => {
  const originalNavigator = globalThis.navigator;

  beforeAll(async () => {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        language: "en",
        languages: ["en"],
      },
    });

    await initializeI18n();
  });

  afterAll(async () => {
    await applyLanguage("en");

    if (originalNavigator) {
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: originalNavigator,
      });
      return;
    }

    Reflect.deleteProperty(globalThis, "navigator");
  });

  test("uses translated application names for display", async () => {
    await applyLanguage("ja");

    expect(getFinderDisplayName(applications[0])).toBe("画像ビューア");
    expect(getFinderDisplayName(applications[1])).toBe("システム環境設定");
  });

  test("sorts application entries by translated name instead of source filename", async () => {
    await applyLanguage("en");
    const englishOrder = [...applications]
      .sort(compareFinderItemsByDisplayName)
      .map((file) => getFinderDisplayName(file));

    await applyLanguage("ja");
    const japaneseOrder = [...applications]
      .sort(compareFinderItemsByDisplayName)
      .map((file) => getFinderDisplayName(file));

    expect(englishOrder).toEqual(["Image Viewer", "System Preferences"]);
    expect(japaneseOrder).toEqual(["システム環境設定", "画像ビューア"]);
  });
});
