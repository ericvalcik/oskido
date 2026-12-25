/**
 * Surface material of the Aqua chrome:
 * - `"classic"`: the pinstriped / brushed-metal Tiger-era look.
 * - `"glass"`: frosted translucent surfaces with specular shine and blurred
 *   highlights.
 */
export type AquaMaterial = "classic" | "glass";

export const DEFAULT_AQUA_MATERIAL: AquaMaterial = "glass";

/** Icon set under `public/icons/`; missing files fall back to `default`. */
export const ICON_THEME = "macosx";

/** Menu bar height in pixels (the desktop shell uses its own taller bar). */
export const MENU_BAR_HEIGHT = 25;

/** Dock height in pixels before scaling. */
export const BASE_DOCK_HEIGHT = 56;
