import { afterEach, describe, expect, test } from "bun:test";
import { act, cleanup, click, getButton, render } from "./dom";
import { createElement } from "react";
import en from "../src/lib/locales/en/translation.json";
import iconManifest from "../public/icons/manifest.json";
import { ControlPanelsMacLayout } from "../src/apps/control-panels/components/control-panels-app/ControlPanelsMacLayout";
import {
  CONTROL_PANEL_CATEGORIES,
  CONTROL_PANEL_SECTIONS,
  getControlPanelsMacWindowTitle,
  normalizeControlPanelPaneId,
  type ControlPanelMacNavigationEntry,
} from "../src/apps/control-panels/components/control-panels-app/controlPanelsCategories";
import {
  CONTROL_PANEL_SEARCH_ENTRIES,
  searchControlPanels,
} from "../src/apps/control-panels/components/control-panels-app/controlPanelsSearch";
import {
  MACOSX_PREVIEW_CANVAS_WIDTH,
  MACOSX_PREVIEW_WINDOW_WIDTH,
  computeMacosxPreviewWindowLeft,
} from "../src/apps/control-panels/components/control-panels-app/appearancePreviewLayout";

const t = (key: string): string => {
  const value = key
    .split(".")
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === "object"
          ? (node as Record<string, unknown>)[part]
          : undefined,
      en
    );
  return typeof value === "string" ? value : key;
};

afterEach(cleanup);

describe("Control Panels categories", () => {
  test("every pane is in exactly one section of the home grid", () => {
    expect(CONTROL_PANEL_SECTIONS.flatMap((section) => section.paneIds)).toEqual(
      CONTROL_PANEL_CATEGORIES.map((category) => category.id)
    );
  });

  test("pane icons exist in the Aqua icon set", () => {
    const icons = new Set(iconManifest.themes.macosx);
    for (const { icon } of CONTROL_PANEL_CATEGORIES) {
      expect(icons.has(icon)).toBe(true);
    }
  });

  test("Spotlight links and tab names of older builds open the right pane", () => {
    expect(normalizeControlPanelPaneId("sound")).toBe("sound");
    expect(normalizeControlPanelPaneId("system")).toBe("international");
    expect(normalizeControlPanelPaneId("sync")).toBe("sharing");
    expect(normalizeControlPanelPaneId("wallpaper")).toBe("desktop-screen-saver");
    expect(normalizeControlPanelPaneId("screensaver")).toBe("desktop-screen-saver");
    expect(normalizeControlPanelPaneId("accounts")).toBeUndefined();
    expect(normalizeControlPanelPaneId(undefined)).toBeUndefined();
  });

  test("the window title is the pane name, or the app name on Show All", () => {
    expect(getControlPanelsMacWindowTitle("home", t, "Preferences")).toBe(
      "Preferences"
    );
    expect(getControlPanelsMacWindowTitle("sound", t, "Preferences")).toBe(
      "Sound"
    );
  });
});

describe("Control Panels search", () => {
  test("every entry is translated", () => {
    for (const { labelKey } of CONTROL_PANEL_SEARCH_ENTRIES) {
      expect(t(labelKey)).not.toBe(labelKey);
    }
  });

  test("finds settings by name and by keyword, whatever the case", () => {
    const panes = (query: string) => [
      ...new Set(searchControlPanels(query, t).map((result) => result.paneId)),
    ];
    expect(panes("DARK MODE")).toEqual(["appearance"]);
    expect(panes("japanese")).toEqual(["international"]);
    expect(panes("backup")).toEqual(["sharing"]);
    expect(panes("  ")).toEqual([]);
    expect(panes("telegram")).toEqual([]);
  });

  test("lists each setting once", () => {
    const labels = searchControlPanels("a", t).map(
      (result) => `${result.paneId}:${result.label}`
    );
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("Control Panels navigation", () => {
  let entries: ControlPanelMacNavigationEntry[] = [];

  const layout = (defaultTab?: string) =>
    createElement(ControlPanelsMacLayout, {
      t,
      initialData: defaultTab ? { defaultTab } : undefined,
      onCurrentEntryChange: (entry) => entries.push(entry),
      renderPane: (paneId) => createElement("p", { id: "pane" }, paneId),
    });
  const mount = (defaultTab?: string) => {
    entries = [];
    return render(layout(defaultTab));
  };
  const pane = () => document.querySelector("#pane")?.textContent ?? "home";
  const back = () => getButton(t("apps.control-panels.toolbar.back"));
  const forward = () => getButton(t("apps.control-panels.toolbar.forward"));
  const showAll = () => getButton(t("apps.control-panels.toolbar.showAll"));
  const icon = (name: string) => {
    const item = [
      ...document.querySelectorAll<HTMLElement>(".control-panels-category-item"),
    ].find((candidate) => candidate.textContent?.includes(name));
    if (!item) throw new Error(`No icon named "${name}"`);
    return item;
  };

  test("starts on Show All, or on the pane of a deep link", async () => {
    await mount();
    expect(pane()).toBe("home");
    await cleanup();
    await mount("wallpaper");
    expect(pane()).toBe("desktop-screen-saver");
  });

  test("goes to the pane of a deep link while the window is open", async () => {
    const update = await mount("sound");
    await click(showAll());
    await update(layout("sound"));
    expect(pane()).toBe("sound");
    await update(layout("language"));
    expect(pane()).toBe("sound");
    await update(layout("system"));
    expect(pane()).toBe("international");
    await click(back());
    expect(pane()).toBe("sound");
  });

  test("goes back and forward through the visited panes", async () => {
    await mount();
    expect(back().disabled).toBe(true);
    expect(forward().disabled).toBe(true);

    await click(icon("Sound"));
    expect(pane()).toBe("sound");
    await click(showAll());
    await click(icon("Displays"));
    expect(pane()).toBe("displays");

    await click(back());
    expect(pane()).toBe("home");
    await click(back());
    expect(pane()).toBe("sound");
    await click(forward());
    await click(forward());
    expect(pane()).toBe("displays");
    expect(forward().disabled).toBe(true);
    expect(entries.at(-1)).toBe("displays");
  });

  test("opening another pane drops the forward history", async () => {
    await mount();
    await click(icon("Sound"));
    await click(back());
    await click(icon("Appearance"));
    expect(forward().disabled).toBe(true);
    await click(back());
    expect(pane()).toBe("home");
  });

  test("searching shows the matching icons; Enter opens the first match", async () => {
    await mount("displays");
    const input = document.querySelector("input");
    if (!input) throw new Error("No search field");

    await act(async () => {
      input.focus();
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )?.set?.call(input, "volume");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(pane()).toBe("home");
    expect(entries.at(-1)).toBe("home");
    expect(icon("Sound").className).toContain("is-spotlight-match");
    expect(icon("Appearance").className).not.toContain("is-spotlight-match");

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      );
    });
    expect(pane()).toBe("sound");
    expect(input.value).toBe("");
  });
});

describe("Appearance preview", () => {
  test("centers its window within the visible part of the canvas", () => {
    expect(computeMacosxPreviewWindowLeft(0, 1)).toBe(
      (MACOSX_PREVIEW_CANVAS_WIDTH - MACOSX_PREVIEW_WINDOW_WIDTH) / 2
    );
    expect(computeMacosxPreviewWindowLeft(400, 1)).toBe(50);
    expect(computeMacosxPreviewWindowLeft(200, 1)).toBe(0);
    expect(computeMacosxPreviewWindowLeft(960, 2)).toBe(90);
  });
});
