// Dynamic wallpaper descriptors.
//
// The desktop wallpaper is stored as a plain string in
// `useDisplaySettingsStore.currentWallpaper`. Most values are concrete asset
// paths (e.g. `/wallpapers/photos/aqua/abstract-7.jpg`) or `indexeddb://…`
// references. The schemes below describe *dynamic* wallpapers whose rendered
// pixels change over time:
//
//   - `dynamic://gradient/day-night` — a gradient that shifts with wall-clock
//     time of day.
//   - `shuffle://photos/<category>`  — a photo from a picker category, swapped
//     every {@link SHUFFLE_INTERVAL_MS}.
//   - `shuffle://tiles`              — a tiled pattern, rotated likewise.
//
// Shuffle picks are deterministic for a given descriptor and wall-clock bucket
// (see `pickDeterministicCandidate` and `useShuffleWallpaper`).

import type { WallpaperManifest } from "@/utils/wallpapers";

const DYNAMIC_PREFIX = "dynamic://";
const SHUFFLE_PREFIX = "shuffle://";

export const DAY_NIGHT_GRADIENT_WALLPAPER = "dynamic://gradient/day-night";

/**
 * How often shuffle wallpapers swap to a new random pick. Rotation is
 * wall-clock based (see `useShuffleWallpaper`): the desktop also catches up to
 * a fresh pick when the tab regains visibility/focus after being away longer
 * than this, since browsers throttle/suspend background-tab timers.
 */
export const SHUFFLE_INTERVAL_MS = 5 * 60 * 1000;

export function isDynamicWallpaper(wallpaper: string | undefined | null): boolean {
  return (
    !!wallpaper &&
    (wallpaper.startsWith(DYNAMIC_PREFIX) || wallpaper.startsWith(SHUFFLE_PREFIX))
  );
}

/**
 * The wallpaper source as an image URL whose pixels can be sampled, or null
 * while it is a descriptor (`dynamic://`, `shuffle://`, `indexeddb://`) that the
 * browser cannot load.
 */
export function getSampleableWallpaperSource(source: string): string | null {
  if (!source || isDynamicWallpaper(source)) return null;
  return source.startsWith("indexeddb://") ? null : source;
}

export function isDayNightGradientWallpaper(
  wallpaper: string | undefined | null
): boolean {
  return wallpaper === DAY_NIGHT_GRADIENT_WALLPAPER;
}

/** Photo categories shipped with the shell. */
const WALLPAPER_PHOTO_CATEGORIES = ["aqua"] as const;

/** Whether a saved wallpaper still exists after wallpapers were removed. */
export function isAvailableWallpaper(wallpaper: string): boolean {
  if (wallpaper.startsWith(DYNAMIC_PREFIX)) {
    return isDayNightGradientWallpaper(wallpaper);
  }
  if (wallpaper.includes("/wallpapers/videos/")) return false;
  const target = parseShuffleDescriptor(wallpaper);
  if (isShuffleWallpaper(wallpaper) && !target) return false;
  const category =
    target?.kind === "photos"
      ? target.category
      : wallpaper.match(/\/wallpapers\/photos\/([^/]+)\//)?.[1];
  return (
    !category ||
    (WALLPAPER_PHOTO_CATEGORIES as readonly string[]).includes(category)
  );
}

export function isShuffleWallpaper(
  wallpaper: string | undefined | null
): boolean {
  return !!wallpaper && wallpaper.startsWith(SHUFFLE_PREFIX);
}

type ShuffleTarget =
  | { kind: "tiles" }
  | { kind: "photos"; category: string };

/** Build the descriptor stored for a "shuffle this category" selection. */
export function buildShuffleDescriptor(
  category: "tiles" | string
): string {
  if (category === "tiles") return `${SHUFFLE_PREFIX}tiles`;
  return `${SHUFFLE_PREFIX}photos/${category}`;
}

/** Parse a shuffle descriptor into its target category. */
export function parseShuffleDescriptor(
  wallpaper: string | undefined | null
): ShuffleTarget | null {
  if (!wallpaper || !wallpaper.startsWith(SHUFFLE_PREFIX)) return null;
  const rest = wallpaper.slice(SHUFFLE_PREFIX.length);
  if (rest === "tiles") return { kind: "tiles" };
  if (rest.startsWith("photos/")) {
    const category = rest.slice("photos/".length);
    if (category) return { kind: "photos", category };
  }
  return null;
}

/** Resolve the full `/wallpapers/…` candidate paths for a shuffle descriptor. */
export function getShuffleCandidatePaths(
  manifest: WallpaperManifest,
  target: ShuffleTarget
): string[] {
  const relative =
    target.kind === "tiles"
      ? manifest.tiles
      : (manifest.photos[target.category] ?? []);
  return relative.map((p) => `/wallpapers/${p}`);
}

/**
 * Wall-clock bucket index for shuffle rotation. The bucket advances once every
 * {@link SHUFFLE_INTERVAL_MS} and is aligned to the Unix epoch, so it is the
 * same value on every device at the same instant — the key to keeping a user's
 * devices in sync.
 */
export function shuffleBucket(now: number = Date.now()): number {
  return Math.floor(now / SHUFFLE_INTERVAL_MS);
}

/** Stable 32-bit FNV-1a hash of a string (order-independent of platform). */
function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const gcd = (a: number, b: number): number => {
  while (b !== 0) [a, b] = [b, a % b];
  return a;
};

/**
 * Deterministically pick a candidate for the current wall-clock bucket.
 *
 * The choice is a pure function of (`seed`, time bucket, candidate list), so
 * every device that shares the same `seed` — i.e. the same signed-in user and
 * shuffle descriptor — lands on the *same* wallpaper at the same time, and
 * rotates in lockstep when the bucket advances. The candidate list comes from
 * the build-time manifest, so its ordering is stable across devices too.
 *
 * To pick an order, the seed derives a starting offset and a stride that is
 * coprime to the candidate count. Walking by that stride each bucket visits
 * every wallpaper exactly once before repeating and never shows the same asset
 * in two consecutive buckets — all while staying deterministic, so a user's
 * devices agree on the full sequence, not just the current frame.
 */
export function pickDeterministicCandidate(
  candidates: string[],
  seed: string,
  now: number = Date.now()
): string | null {
  const len = candidates.length;
  if (len === 0) return null;
  if (len === 1) return candidates[0];
  const bucket = shuffleBucket(now);
  const base = hashString(`${seed}#base`) % len;
  // Stride in [1, len-1], then bumped to the next value coprime to `len` so the
  // walk is a full-cycle permutation (visits all before repeating).
  let stride = 1 + (hashString(`${seed}#stride`) % (len - 1));
  while (gcd(stride, len) !== 1) stride = (stride % (len - 1)) + 1;
  // Reduce factors before multiplying to keep the arithmetic small and exact.
  const idx = (base + ((bucket % len) * (stride % len)) % len) % len;
  return candidates[idx];
}

// ---------------------------------------------------------------------------
// Day / night gradient
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

interface GradientKeyframe {
  /** Hour of day in [0, 24). */
  hour: number;
  /** Top, middle, and bottom gradient colors (sky → horizon). */
  colors: [RGB, RGB, RGB];
}

const hexToRgb = (hex: string): RGB => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
};

const k = (
  hour: number,
  top: string,
  mid: string,
  bottom: string
): GradientKeyframe => ({
  hour,
  colors: [hexToRgb(top), hexToRgb(mid), hexToRgb(bottom)],
});

// Keyframes across the day. Ordered by hour; the renderer wraps around so the
// 21:00 dusk smoothly returns to the 0:00 deep night.
const DAY_NIGHT_KEYFRAMES: GradientKeyframe[] = [
  k(0, "#0a0f2c", "#11163a", "#1c2350"), // deep night
  k(5, "#1a1f44", "#3a2f55", "#5a3a63"), // pre-dawn
  k(6.5, "#5b6a9e", "#b98aa0", "#f0a878"), // dawn
  k(8, "#3a7bd5", "#6fb1e3", "#cfe8f5"), // morning
  k(12, "#2980d9", "#6dd5fa", "#d6f0ff"), // midday
  k(16, "#2e8bd6", "#87cefa", "#eaf6ff"), // afternoon
  k(18, "#5b6aa0", "#e8896f", "#f2b15a"), // golden hour
  k(19.5, "#2a2350", "#7a3b6e", "#c75b54"), // sunset
  k(21, "#14123a", "#2a2350", "#422a5a"), // dusk
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const lerpRgb = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(lerp(a[0], b[0], t)),
  Math.round(lerp(a[1], b[1], t)),
  Math.round(lerp(a[2], b[2], t)),
];

const rgbToCss = ([r, g, b]: RGB) => `rgb(${r}, ${g}, ${b})`;

/**
 * Interpolate a [top, mid, bottom] gradient from a set of time-of-day keyframes.
 * Keyframes are ordered by hour; the renderer wraps around so the last frame
 * (e.g. dusk) blends smoothly back into the first (deep night).
 */
function interpolateGradientKeyframes(
  frames: GradientKeyframe[],
  date: Date
): [RGB, RGB, RGB] {
  const hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;

  // Find the surrounding keyframes (with wraparound past the last one).
  let start = frames[frames.length - 1];
  let end = frames[0];
  let startHour = start.hour - 24; // place the wrap-around frame before 0
  let endHour = end.hour;

  for (let i = 0; i < frames.length; i++) {
    const cur = frames[i];
    const next = frames[(i + 1) % frames.length];
    const curHour = cur.hour;
    const nextHour = i + 1 < frames.length ? next.hour : 24 + frames[0].hour;
    if (hour >= curHour && hour < nextHour) {
      start = cur;
      end = next;
      startHour = curHour;
      endHour = nextHour;
      break;
    }
  }

  const span = endHour - startHour;
  const t = span > 0 ? (hour - startHour) / span : 0;

  return [
    lerpRgb(start.colors[0], end.colors[0], t),
    lerpRgb(start.colors[1], end.colors[1], t),
    lerpRgb(start.colors[2], end.colors[2], t),
  ];
}

/** Compute the interpolated [top, mid, bottom] colors for a given time. */
export function getDayNightGradientColors(date: Date = new Date()): [RGB, RGB, RGB] {
  return interpolateGradientKeyframes(DAY_NIGHT_KEYFRAMES, date);
}

/** Build a CSS `linear-gradient(...)` string for the current time of day. */
export function getDayNightGradientCss(date: Date = new Date()): string {
  const [top, mid, bottom] = getDayNightGradientColors(date);
  return `linear-gradient(to bottom, ${rgbToCss(top)} 0%, ${rgbToCss(
    mid
  )} 55%, ${rgbToCss(bottom)} 100%)`;
}
