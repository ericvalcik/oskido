import { create } from "zustand";
import { DEFAULT_AQUA_MATERIAL, type AquaMaterial } from "@/themes";
import {
  ACCENT_CSS_VAR_NAMES,
  DEFAULT_ACCENT,
  getAccentCssVars,
  isValidAccent,
  normalizeAccentHex,
  type AccentId,
} from "@/themes/accents";

/**
 * Keys written by builds that had several themes and a debug font picker. The
 * values no longer matter, so they are only cleared.
 */
const OBSOLETE_THEME_KEYS = [
  "ryos:theme",
  "os_theme",
  "ryos:theme:system-font",
];
/**
 * Dark-mode and accent preferences are JSON objects keyed by theme id, from the
 * time there were several themes. Only the `macosx` entry is used; keeping the
 * shape preserves the choices of existing visitors. The inline bootstrap script
 * in `index.html` reads the dark-mode key too.
 *
 * Dark-mode values are `DarkModePreference` strings; older builds wrote booleans.
 */
const DARK_MODE_KEY = "ryos:theme:dark";
const ACCENT_KEY = "ryos:theme:accent";
const THEME_ENTRY = "macosx";
/** Also read by the inline bootstrap script in `index.html`. */
const AQUA_MATERIAL_KEY = "ryos:theme:aqua-material";
/**
 * Last color sampled from the active wallpaper for the `"wallpaper"` accent.
 * Cached so a reload paints the right color immediately (the sampler re-derives
 * it from the wallpaper shortly after, in case the wallpaper changed while away).
 */
const WALLPAPER_ACCENT_COLOR_KEY = "ryos:theme:accent:wallpaper-color";

/**
 * - `"system"` (default): track the OS `prefers-color-scheme: dark` media query.
 * - `"light"` / `"dark"`: explicit override that ignores the OS preference.
 */
export type DarkModePreference = "system" | "light" | "dark";

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore quota / private-mode errors
  }
}

/** Read this theme's entry from a preference object keyed by theme id. */
function readThemeEntry(key: string): unknown {
  try {
    const parsed: unknown = JSON.parse(readStorage(key) ?? "null");
    if (!parsed || typeof parsed !== "object") return undefined;
    return (parsed as Record<string, unknown>)[THEME_ENTRY];
  } catch {
    return undefined;
  }
}

function writeThemeEntry(key: string, value: string) {
  writeStorage(key, JSON.stringify({ [THEME_ENTRY]: value }));
}

function readDarkModePreference(): DarkModePreference {
  const value = readThemeEntry(DARK_MODE_KEY);
  if (value === "dark" || value === true) return "dark";
  if (value === "light" || value === false) return "light";
  return "system";
}

function readAccent(): AccentId {
  const value = readThemeEntry(ACCENT_KEY);
  return isValidAccent(value) ? value : DEFAULT_ACCENT;
}

function readAquaMaterial(): AquaMaterial {
  const value = readStorage(AQUA_MATERIAL_KEY);
  return value === "classic" || value === "glass"
    ? value
    : DEFAULT_AQUA_MATERIAL;
}

function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function resolveIsDark(preference: DarkModePreference): boolean {
  if (preference === "system") return systemPrefersDark();
  return preference === "dark";
}

interface ThemeState {
  /** Effective dark-mode flag (the preference resolved against the OS). */
  isDark: boolean;
  darkModePreference: DarkModePreference;
  accent: AccentId;
  aquaMaterial: AquaMaterial;
  /**
   * Color sampled from the active wallpaper, driving the `"wallpaper"` accent.
   * `null` until sampled (or when the wallpaper can't be sampled).
   */
  wallpaperAccentColor: string | null;
  setDarkMode: (preference: DarkModePreference) => void;
  setAccent: (accent: AccentId) => void;
  setAquaMaterial: (material: AquaMaterial) => void;
  /**
   * Record the latest color sampled from the wallpaper. Re-applies the root
   * accent immediately when the `"wallpaper"` accent is in use.
   */
  setWallpaperAccentColor: (hex: string | null) => void;
  hydrate: () => void;
}

type RootAppearance = Pick<
  ThemeState,
  "isDark" | "accent" | "aquaMaterial" | "wallpaperAccentColor"
>;

/**
 * Apply (or clear) the accent-color CSS custom properties on `<html>`.
 *
 * Inline custom properties win over every stylesheet rule, so a non-default
 * accent overrides the light/dark selection tokens everywhere. For the
 * `"default"` accent we remove the inline vars entirely, restoring the
 * stylesheet's classic look (including dark-mode + brushed-metal variants).
 */
function applyRootAccent({
  accent,
  isDark,
  wallpaperAccentColor,
}: Pick<RootAppearance, "accent" | "isDark" | "wallpaperAccentColor">) {
  const root = document.documentElement;
  const vars = getAccentCssVars(accent, isDark, wallpaperAccentColor);

  for (const name of ACCENT_CSS_VAR_NAMES) {
    const value = vars[name];
    if (value) root.style.setProperty(name, value);
    else root.style.removeProperty(name);
  }
}

/**
 * Mirror the appearance onto `<html>`. The inline bootstrap script in
 * `index.html` sets the same material and color-scheme attributes for first
 * paint; keep the two in step.
 */
function applyRootAppearance(appearance: RootAppearance) {
  const root = document.documentElement;
  if (appearance.aquaMaterial === "glass") root.dataset.osAquaMaterial = "glass";
  else delete root.dataset.osAquaMaterial;

  // The `dark` class drives Tailwind's `dark:*` utilities (`darkMode: ["class"]`).
  if (appearance.isDark) root.dataset.osColorScheme = "dark";
  else delete root.dataset.osColorScheme;
  root.style.colorScheme = appearance.isDark ? "dark" : "light";
  if (appearance.isDark) root.classList.add("dark");
  else root.classList.remove("dark");

  applyRootAccent(appearance);
}

// Track the OS prefers-color-scheme listener so we can re-evaluate `isDark`
// whenever the user's system preference flips while we're following it.
let systemDarkQuery: MediaQueryList | null = null;

function ensureSystemDarkListener() {
  if (typeof window === "undefined" || !window.matchMedia) return;
  if (systemDarkQuery) return;
  try {
    systemDarkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  } catch {
    return;
  }
  const listener = () => {
    const state = useThemeStore.getState();
    const isDark = resolveIsDark(state.darkModePreference);
    if (isDark === state.isDark) return;
    useThemeStore.setState({ isDark });
    applyRootAppearance(useThemeStore.getState());
  };
  if (typeof systemDarkQuery.addEventListener === "function") {
    systemDarkQuery.addEventListener("change", listener);
  } else if (typeof systemDarkQuery.addListener === "function") {
    // Safari < 14 fallback
    systemDarkQuery.addListener(listener);
  }
}

const createThemeStore = () =>
  create<ThemeState>((set, get) => ({
    isDark: false,
    darkModePreference: "system",
    accent: DEFAULT_ACCENT,
    aquaMaterial: DEFAULT_AQUA_MATERIAL,
    wallpaperAccentColor: null,
    setDarkMode: (preference) => {
      writeThemeEntry(DARK_MODE_KEY, preference);
      set({
        darkModePreference: preference,
        isDark: resolveIsDark(preference),
      });
      applyRootAppearance(get());
    },
    setAccent: (accent) => {
      if (!isValidAccent(accent)) return;
      // `"default"` (System) is stored explicitly so it sticks against the
      // implicit wallpaper accent used when nothing is stored.
      writeThemeEntry(ACCENT_KEY, accent);
      set({ accent });
      applyRootAccent(get());
    },
    setAquaMaterial: (material) => {
      if (material === get().aquaMaterial) return;
      writeStorage(AQUA_MATERIAL_KEY, material);
      set({ aquaMaterial: material });
      applyRootAppearance(get());
    },
    setWallpaperAccentColor: (hex) => {
      const normalized = normalizeAccentHex(hex);
      if (normalized === get().wallpaperAccentColor) return;
      writeStorage(WALLPAPER_ACCENT_COLOR_KEY, normalized);
      set({ wallpaperAccentColor: normalized });
      if (get().accent === "wallpaper") applyRootAccent(get());
    },
    hydrate: () => {
      for (const key of OBSOLETE_THEME_KEYS) writeStorage(key, null);
      const darkModePreference = readDarkModePreference();
      set({
        darkModePreference,
        isDark: resolveIsDark(darkModePreference),
        accent: readAccent(),
        aquaMaterial: readAquaMaterial(),
        wallpaperAccentColor: normalizeAccentHex(
          readStorage(WALLPAPER_ACCENT_COLOR_KEY)
        ),
      });
      applyRootAppearance(get());
      ensureSystemDarkListener();
    },
  }));

// Preserve store across Vite HMR to prevent theme flashing during development
let useThemeStore = createThemeStore();
if (import.meta.hot) {
  const data = import.meta.hot.data as { useThemeStore?: typeof useThemeStore };
  if (data.useThemeStore) {
    useThemeStore = data.useThemeStore;
  } else {
    data.useThemeStore = useThemeStore;
  }
}
export { useThemeStore };
