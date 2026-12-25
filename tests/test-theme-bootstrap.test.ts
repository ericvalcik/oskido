import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import "./dom";
import { useThemeStore } from "../src/stores/useThemeStore";

/**
 * index.html sets the appearance before the bundle loads, so it repeats the
 * rules of useThemeStore. The two must agree, or the page flashes on start.
 */
const html = readFileSync(join(import.meta.dir, "../index.html"), "utf8");
const bootstrap = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((match) => match[1])
  .find((script) => script.includes("ryos:theme:dark"));

const root = document.documentElement;
const matchMedia = window.matchMedia;

function reset(prefersDark: boolean) {
  localStorage.clear();
  window.matchMedia = ((query: string) => ({
    matches: prefersDark && query === "(prefers-color-scheme: dark)",
    addEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

/** Give <html> the attributes that index.html ships with. */
function resetRoot() {
  for (const { name } of [...root.attributes]) root.removeAttribute(name);
  const tag = html.match(/<html([^>]*)>/)?.[1] ?? "";
  for (const [, name, value] of tag.matchAll(/([\w-]+)="([^"]*)"/g)) {
    root.setAttribute(name, value);
  }
}

const appearance = () => ({
  theme: root.dataset.osTheme,
  material: root.dataset.osAquaMaterial,
  scheme: root.dataset.osColorScheme,
  darkClass: root.classList.contains("dark"),
});

function firstPaint() {
  resetRoot();
  new Function(bootstrap ?? "throw new Error('no bootstrap script')")();
  return appearance();
}

function afterHydration() {
  resetRoot();
  useThemeStore.getState().hydrate();
  return appearance();
}

const LIGHT = { theme: "macosx", scheme: undefined, darkClass: false };
const DARK = { theme: "macosx", scheme: "dark", darkClass: true };

beforeEach(() => reset(false));
afterEach(() => {
  window.matchMedia = matchMedia;
});

describe("first paint matches the theme store", () => {
  const cases: Array<{
    name: string;
    prefersDark?: boolean;
    stored?: Record<string, string>;
    expected: ReturnType<typeof appearance>;
  }> = [
    { name: "first visit", expected: { ...LIGHT, material: "glass" } },
    {
      name: "first visit on a dark system",
      prefersDark: true,
      expected: { ...DARK, material: "glass" },
    },
    {
      name: "chosen light on a dark system",
      prefersDark: true,
      stored: { "ryos:theme:dark": '{"macosx":"light"}' },
      expected: { ...LIGHT, material: "glass" },
    },
    {
      name: "chosen dark and classic Aqua",
      stored: {
        "ryos:theme:dark": '{"macosx":"dark"}',
        "ryos:theme:aqua-material": "classic",
      },
      expected: { ...DARK, material: undefined },
    },
    {
      name: "booleans of older builds",
      stored: { "ryos:theme:dark": '{"macosx":true}' },
      expected: { ...DARK, material: "glass" },
    },
    {
      name: "a choice made for a removed theme",
      stored: { "ryos:theme": "xp", "ryos:theme:dark": '{"xp":"dark"}' },
      expected: { ...LIGHT, material: "glass" },
    },
    {
      name: "damaged storage",
      stored: { "ryos:theme:dark": "{", "ryos:theme:aqua-material": "wood" },
      expected: { ...LIGHT, material: "glass" },
    },
  ];

  for (const { name, prefersDark = false, stored = {}, expected } of cases) {
    test(name, () => {
      reset(prefersDark);
      for (const [key, value] of Object.entries(stored)) {
        localStorage.setItem(key, value);
      }
      expect(firstPaint()).toEqual(expected);
      expect(afterHydration()).toEqual(expected);
    });
  }
});

describe("appearance of older builds", () => {
  test("the chosen theme is forgotten, dark mode and accent are kept", () => {
    localStorage.setItem("ryos:theme", "system7");
    localStorage.setItem("os_theme", "system7");
    localStorage.setItem("ryos:theme:dark", '{"system7":true,"macosx":"dark"}');
    localStorage.setItem(
      "ryos:theme:accent",
      '{"system7":"green","macosx":"purple"}'
    );

    useThemeStore.getState().hydrate();

    expect(localStorage.getItem("ryos:theme")).toBeNull();
    expect(localStorage.getItem("os_theme")).toBeNull();
    expect(useThemeStore.getState().darkModePreference).toBe("dark");
    expect(useThemeStore.getState().accent).toBe("purple");
  });

  test("an accent that no longer exists falls back to the wallpaper", () => {
    localStorage.setItem("ryos:theme:accent", '{"macosx":"blue"}');
    useThemeStore.getState().hydrate();
    expect(useThemeStore.getState().accent).toBe("wallpaper");
  });
});
