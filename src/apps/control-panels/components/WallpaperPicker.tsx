import { useReducer, useEffect, useRef, useMemo, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectSeparator,
} from "@/components/ui/select";
import { useWallpaper } from "@/hooks/useWallpaper";
import { useSound, Sounds } from "@/hooks/useSound";
import type { DisplayMode } from "@/utils/displayMode";
import {
  Plus,
  Trash,
  Shuffle,
  Sun,
} from "@phosphor-icons/react";
import { INDEXEDDB_PREFIX, useDisplaySettingsStore } from "@/stores/useDisplaySettingsStore";
import {
  loadWallpaperManifest,
  getWallpaperPlaceholder,
  thumbPathForSource,
} from "@/utils/wallpapers";
import type { WallpaperManifest as WallpaperManifestType } from "@/utils/wallpapers";
import { useWallpaperPlaceholders } from "@/hooks/useWallpaperPlaceholders";
import {
  DAY_NIGHT_GRADIENT_WALLPAPER,
  buildShuffleDescriptor,
  getDayNightGradientCss,
  isDayNightGradientWallpaper,
  isShuffleWallpaper,
  parseShuffleDescriptor,
  pickDeterministicCandidate,
  shuffleBucket,
  SHUFFLE_INTERVAL_MS,
} from "@/utils/dynamicWallpaper";
import { useTranslation } from "react-i18next";

/**
 * Blur-up image layers shared by the photo grid items and the photo Shuffle
 * tile so they load identically: an instant average color + tiny blurred LQIP,
 * then the (thumbnail) image fades in once it decodes. Renders absolutely
 * positioned layers, so the parent must be `relative`.
 */
function BlurUpImage({
  lookupPath,
  imageUrl,
}: {
  /** Concrete wallpaper path used to resolve color/blur placeholders (optional). */
  lookupPath?: string;
  /** Image actually loaded/displayed (thumbnail, full photo, or blob URL). */
  imageUrl: string;
}) {
  const placeholders = useWallpaperPlaceholders();
  const ph = lookupPath
    ? getWallpaperPlaceholder(lookupPath, placeholders)
    : null;
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    if (!imageUrl) return;
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.src = imageUrl;
    const done = () => {
      if (!cancelled) setLoaded(true);
    };
    img
      .decode()
      .then(done)
      .catch(() => {
        if (cancelled) return;
        if (img.complete && img.naturalWidth > 0) done();
        else img.onload = done;
      });
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return (
    <>
      {ph?.color && (
        <div
          aria-hidden
          className="absolute inset-0 w-full h-full"
          style={{ backgroundColor: ph.color }}
        />
      )}
      {ph?.blur && (
        <div
          aria-hidden
          className="absolute inset-0 w-full h-full"
          style={{
            backgroundImage: `url(${ph.blur})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: "blur(12px)",
            transform: "scale(1.1)",
          }}
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0 w-full h-full"
        style={{
          backgroundImage: `url(${imageUrl})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          opacity: loaded ? 1 : 0,
          transition: "opacity 0.4s ease-in-out",
        }}
      />
    </>
  );
}

interface WallpaperItemProps {
  path: string;
  isSelected: boolean;
  onClick: () => void;
  isTile?: boolean;
  previewUrl?: string; // For IndexedDB references
}

function WallpaperItem({
  path,
  isSelected,
  onClick,
  isTile = false,
  previewUrl,
}: WallpaperItemProps) {
  const { play: playClick } = useSound(Sounds.BUTTON_CLICK, 0.3);
  const displayUrl = previewUrl || path;
  // Built-in photos (no preview blob, not a tile) load a small thumbnail and
  // resolve color/blur placeholders; tiles/custom use their direct URL.
  const isBuiltInPhoto = !isTile && !previewUrl;
  const placeholderLookup = isBuiltInPhoto ? path : undefined;
  const imageUrl =
    (isBuiltInPhoto ? thumbPathForSource(path) : null) || displayUrl;

  const handleClick = () => {
    playClick();
    onClick();
  };

  // Tiles are tiny and repeat at 64px, so a blur-up step is pointless — paint
  // the pattern directly.
  if (isTile) {
    return (
      <button
        type="button"
        className="preview-button w-full aspect-square cursor-pointer hover:opacity-90"
        style={{
          backgroundImage: `url(${displayUrl})`,
          backgroundSize: "64px 64px",
          backgroundRepeat: "repeat",
          boxShadow: isSelected
            ? "0 0 0 1px var(--os-color-selection-ring-gap), 0 0 0 3px var(--os-color-selection-bg)"
            : undefined,
        }}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleClick();
          }
        }}
      />
    );
  }

  return (
    <button
      type="button"
      className="preview-button w-full aspect-video cursor-pointer hover:opacity-90 relative overflow-hidden"
      style={{
        boxShadow: isSelected
          ? "0 0 0 1px var(--os-color-selection-ring-gap), 0 0 0 3px var(--os-color-selection-bg)"
          : undefined,
      }}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      <BlurUpImage lookupPath={placeholderLookup} imageUrl={imageUrl} />
    </button>
  );
}

interface SpecialTileProps {
  label: string;
  isSelected: boolean;
  onClick: () => void;
  isTile?: boolean;
  /** Inline style for the tile background (gradient / cover / random art). */
  backgroundStyle?: React.CSSProperties;
  /**
   * Optional concrete photo path rendered as a blur-up cover (color → blurred
   * LQIP → thumbnail), matching the regular photo grid items. Used by the photo
   * Shuffle tile so its preview fades in instead of popping.
   */
  coverSource?: string;
  /**
   * Optional icon element centered in the tile and nudged slightly upward so
   * it reads as centered in the space above the label.
   */
  icon?: React.ReactNode;
  /** Optional custom decorative preview content layered over the background. */
  children?: React.ReactNode;
  /**
   * Render a plain dark scrim (no blur) under the icon + label. Used for tiles
   * whose preview can be an arbitrary bright/busy photo (the Shuffle tiles) so
   * the white glyphs always stay legible.
   */
  scrim?: boolean;
}

/** Tile used for dynamic & shuffle wallpaper options (carries a text label). */
function SpecialTile({
  label,
  isSelected,
  onClick,
  isTile = false,
  backgroundStyle,
  coverSource,
  icon,
  children,
  scrim = false,
}: SpecialTileProps) {
  const { play: playClick } = useSound(Sounds.BUTTON_CLICK, 0.3);
  const handleClick = () => {
    playClick();
    onClick();
  };
  return (
    <button
      type="button"
      aria-label={label}
      className={`preview-button relative w-full ${
        isTile ? "aspect-square" : "aspect-video"
      } cursor-pointer hover:opacity-90 flex items-center justify-center overflow-hidden text-white`}
      style={{
        backgroundColor: "#2a2a32",
        ...backgroundStyle,
        boxShadow: isSelected
          ? "0 0 0 1px var(--os-color-selection-ring-gap), 0 0 0 3px var(--os-color-selection-bg)"
          : undefined,
      }}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      {coverSource && (
        <BlurUpImage
          lookupPath={coverSource}
          imageUrl={thumbPathForSource(coverSource) ?? coverSource}
        />
      )}
      {scrim && (
        <>
          {/* Flat dark wash so the centered icon stays readable over any art. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-black/30"
          />
          {/* Stronger bottom-up gradient anchoring the label. No blur. Skipped
              on small tiles where the label is hidden. */}
          {!isTile && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3"
              style={{
                background:
                  "linear-gradient(to top, rgba(0,0,0,0.6), transparent)",
              }}
            />
          )}
        </>
      )}
      {children}
      {/* Icon is centered in the tile. When a label is shown it is nudged up by
          roughly half the label height so it reads as centered in the space
          above the label; on small tiles (no label) it stays truly centered. */}
      {icon && (
        <span
          className={`relative flex items-center justify-center text-white opacity-[0.85] ${
            isTile ? "" : "-translate-y-[5px]"
          }`}
          style={{
            // Uniform element opacity (not color alpha) so the tile art shows
            // through the glyph consistently. A simple drop-shadow keeps it
            // legible on dark gradients, bright covers and busy patterns alike.
            filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.6))",
          }}
        >
          {icon}
        </span>
      )}
      {/* White label dimmed via element opacity (matching the icon) with a
          single soft dark text-shadow. Hidden on small tiles (e.g. Patterns)
          where there isn't room for legible text. */}
      {!isTile && (
        <span
          className="absolute inset-x-0 bottom-1 px-1 pt-1 pb-0.5 text-[10px] leading-tight text-center font-medium truncate text-white opacity-[0.85]"
          style={{
            textShadow: "0 1px 2px rgba(0,0,0,0.6)",
          }}
        >
          {label}
        </span>
      )}
    </button>
  );
}

type PhotoCategory = string;

function deriveCategoryFromWallpaper(
  wallpaper: string
): "tiles" | PhotoCategory {
  if (isDayNightGradientWallpaper(wallpaper)) return "dynamic";
  const shuffleTarget = parseShuffleDescriptor(wallpaper);
  if (shuffleTarget) {
    if (shuffleTarget.kind === "tiles") return "tiles";
    return shuffleTarget.category;
  }
  if (wallpaper.includes("/wallpapers/tiles/")) return "tiles";
  if (wallpaper.startsWith(INDEXEDDB_PREFIX)) return "custom";
  const match = wallpaper.match(/\/wallpapers\/photos\/([^/]+)\//);
  if (match) return match[1];
  return "tiles";
}

// Wallpaper data will be loaded from the generated manifest at runtime.
interface WallpaperPickerProps {
  onSelect?: (path: string) => void;
}

export function WallpaperPicker({ onSelect }: WallpaperPickerProps) {
  const {
    currentWallpaper,
    wallpaperSource,
    setWallpaper,
    loadCustomWallpapers,
    getWallpaperData,
  } = useWallpaper();
  const deleteCustomWallpaper = useDisplaySettingsStore(
    (s) => s.deleteCustomWallpaper
  );
  const customWallpapersRevision = useDisplaySettingsStore(
    (s) => s.customWallpapersRevision
  );

  const { play: playClick } = useSound(Sounds.BUTTON_CLICK, 0.3);
  const displayMode = useDisplaySettingsStore((s) => s.displayMode);
  const setDisplayMode = useDisplaySettingsStore((s) => s.setDisplayMode);
  // Same per-user seed component used by `useShuffleWallpaper`, so the preview
  // resolves to the exact asset the desktop would (and other devices do) show.
  // Advance a tick at each wall-clock bucket boundary so inactive shuffle tile
  // previews rotate in lockstep with what shuffle would actually display.
  const [shuffleTick, setShuffleTick] = useState(() => shuffleBucket());
  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;
    const msToNextBoundary =
      SHUFFLE_INTERVAL_MS - (Date.now() % SHUFFLE_INTERVAL_MS);
    const timeoutId = setTimeout(() => {
      setShuffleTick(shuffleBucket());
      intervalId = setInterval(
        () => setShuffleTick(shuffleBucket()),
        SHUFFLE_INTERVAL_MS
      );
    }, msToNextBoundary);
    return () => {
      clearTimeout(timeoutId);
      if (intervalId) clearInterval(intervalId);
    };
  }, []);
  const { t } = useTranslation();
  // Preview the gradient for the current time of day (static within a session).
  const dayNightPreview = useMemo(() => getDayNightGradientCss(), []);
  type PickerState = {
    customWallpaperRefs: string[];
    customWallpaperPreviews: Record<string, string>;
    selectedCategory: "tiles" | PhotoCategory;
  };
  type PickerAction =
    | {
        type: "setCustomData";
        refs: string[];
        previews: Record<string, string>;
      }
    | { type: "removeCustomWallpaper"; ref: string }
    | { type: "setSelectedCategory"; category: "tiles" | PhotoCategory };
  const initialState: PickerState = {
    customWallpaperRefs: [],
    customWallpaperPreviews: {},
    selectedCategory: deriveCategoryFromWallpaper(currentWallpaper),
  };
  const reducer = (state: PickerState, action: PickerAction): PickerState => {
    switch (action.type) {
      case "setCustomData":
        return {
          ...state,
          customWallpaperRefs: action.refs,
          customWallpaperPreviews: action.previews,
        };
      case "removeCustomWallpaper": {
        const nextPreviews = { ...state.customWallpaperPreviews };
        delete nextPreviews[action.ref];
        return {
          ...state,
          customWallpaperRefs: state.customWallpaperRefs.filter(
            (ref) => ref !== action.ref
          ),
          customWallpaperPreviews: nextPreviews,
        };
      }
      case "setSelectedCategory":
        return { ...state, selectedCategory: action.category };
      default:
        return state;
    }
  };
  const [state, dispatch] = useReducer(reducer, initialState);
  const { customWallpaperRefs, customWallpaperPreviews, selectedCategory } =
    state;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [manifest, setManifest] = useState<WallpaperManifestType | null>(null);
  useEffect(() => {
    loadWallpaperManifest()
      .then(setManifest)
      .catch((err) => console.error("Failed to load wallpaper manifest", err));
  }, []);

  const tileWallpapers = useMemo(
    () =>
      manifest
        ? manifest.tiles.map((p) => `/wallpapers/${p}`)
        : [],
    [manifest]
  );
  const photoWallpapers = useMemo(() => {
    if (!manifest) return {} as Record<string, string[]>;
    const r: Record<string, string[]> = {};
    for (const [cat, arr] of Object.entries(
      manifest.photos as Record<string, string[]>
    )) {
      r[cat] = arr.map((p: string) => `/wallpapers/${p}`);
    }
    return r;
  }, [manifest]);

  // Shuffle picks are deterministic per (user, descriptor, wall-clock bucket),
  // so the Shuffle tile can preview the *exact* asset shuffle would resolve to
  // right now — matching the desktop and the user's other devices — instead of
  // an arbitrary random hint. `shuffleTick` keeps it rotating in lockstep.
  const pickShuffleArt = (
    arr: string[],
    category: "tiles" | string
  ): string | undefined =>
    pickDeterministicCandidate(
      arr,
      `anon|${buildShuffleDescriptor(category)}`
    ) ?? undefined;
  const tileShuffleArt = useMemo(
    () => pickShuffleArt(tileWallpapers, "tiles"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tileWallpapers, shuffleTick]
  );
  const photoShuffleArt = useMemo(
    () => pickShuffleArt(photoWallpapers[selectedCategory] ?? [], selectedCategory),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [photoWallpapers, selectedCategory, shuffleTick]
  );

  // When a category's shuffle is the *active* wallpaper, mirror the concrete
  // asset the desktop currently shows (rotated deterministically per wall-clock
  // bucket) so the tile stays in sync. `wallpaperSource` is the live resolved
  // asset; ignore it while it's still an unresolved shuffle:// descriptor.
  const liveShuffleSource = isShuffleWallpaper(wallpaperSource)
    ? undefined
    : wallpaperSource;

  const photoCategories = useMemo(
    () => Object.keys(photoWallpapers).sort((a, b) => a.localeCompare(b)),
    [photoWallpapers]
  );

  // Load custom wallpapers from IndexedDB (just the references)
  useEffect(() => {
    let isActive = true;

    const fetchCustomWallpapers = async () => {
      try {
        const refs = await loadCustomWallpapers();
        if (!isActive) return;

        // Load preview data in parallel
        const previewEntries = await Promise.all(
          refs.map(async (ref) => {
            const data = await getWallpaperData(ref);
            return data ? ([ref, data] as const) : null;
          })
        );

        if (!isActive) return;

        const previews = Object.fromEntries(
          previewEntries.filter(
            (
              entry
            ): entry is readonly [string, string] => entry !== null
          )
        ) as Record<string, string>;

        dispatch({ type: "setCustomData", refs, previews });
      } catch (error) {
        if (!isActive) return;
        console.error("Error fetching custom wallpapers:", error);
      }
    };

    fetchCustomWallpapers();

    return () => {
      isActive = false;
    };
  }, [loadCustomWallpapers, getWallpaperData, customWallpapersRevision]);

  const handleWallpaperSelect = (path: string) => {
    setWallpaper(path);
    playClick();
    if (onSelect) {
      onSelect(path);
    }
  };

  const handleDeleteWallpaper = async (
    e: React.MouseEvent,
    ref: string
  ) => {
    e.stopPropagation();
    playClick();
    await deleteCustomWallpaper(ref);
    dispatch({ type: "removeCustomWallpaper", ref });
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!event.target.files || event.target.files.length === 0) return;

    const file = event.target.files[0];
    const isImage = file.type.startsWith("image/");

    if (!isImage) {
      alert(t("apps.control-panels.alerts.selectImageFile"));
      return;
    }

    try {
      // Upload directly using the setWallpaper method which now accepts File objects
      await setWallpaper(file);

      // Refresh the custom wallpapers list
      const refs = await loadCustomWallpapers();

      // Refresh previews in one batch to avoid sequential requests and rerenders
      const previewEntries = await Promise.all(
        refs.map(async (ref) => {
          const data = await getWallpaperData(ref);
          return data ? ([ref, data] as const) : null;
        })
      );

      const previews = Object.fromEntries(
        previewEntries.filter(
          (entry): entry is readonly [string, string] => entry !== null
        )
      ) as Record<string, string>;
      dispatch({ type: "setCustomData", refs, previews });

      // Switch to custom category
      dispatch({ type: "setSelectedCategory", category: "custom" });
    } catch (error) {
      console.error("Error uploading wallpaper:", error);
      alert(t("apps.control-panels.alerts.errorUploadingWallpaper"));
    }

    // Reset the file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Force rerender when wallpaper changes
  useEffect(() => {
    dispatch({
      type: "setSelectedCategory",
      category: deriveCategoryFromWallpaper(currentWallpaper),
    });
  }, [currentWallpaper]);

  const formatCategoryLabel = (category: string) => {
    const key = `apps.control-panels.wallpaperCategories.${category}`;
    const translated = t(key);
    if (translated !== key) return translated;
    return category
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  };

  return (
    <div className="space-y-4 flex flex-col h-full">
      <div className="flex items-center gap-2">
        <div className="flex-[3]">
          <Select
            value={selectedCategory}
            onValueChange={(value) =>
              dispatch({
                type: "setSelectedCategory",
                category: value as typeof selectedCategory,
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t("apps.control-panels.selectACategory")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom">{t("apps.control-panels.custom")}</SelectItem>
              <SelectItem value="dynamic">
                {t("apps.control-panels.wallpaperCategories.dynamic")}
              </SelectItem>
              <SelectSeparator
                className="-mx-1 my-1 h-px"
                style={{
                  backgroundColor: "rgba(0, 0, 0, 0.15)",
                  border: "none",
                  margin: "4px 0",
                  height: "1px",
                }}
              />
              {photoCategories.map((category) => (
                <SelectItem key={category} value={category}>
                  {formatCategoryLabel(category)}
                </SelectItem>
              ))}
              <SelectItem value="tiles">{t("apps.control-panels.patterns")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Select
          value={displayMode}
          onValueChange={(value) => setDisplayMode(value as DisplayMode)}
        >
          <SelectTrigger className="w-[120px] flex-shrink-0">
            <SelectValue placeholder={t("apps.control-panels.displayMode")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="color">{t("apps.control-panels.color")}</SelectItem>
            <SelectItem value="monotone">{t("apps.control-panels.mono")}</SelectItem>
            <SelectItem value="crt">{t("apps.control-panels.crt")}</SelectItem>
            <SelectItem value="sepia">{t("apps.control-panels.sepia")}</SelectItem>
            <SelectItem value="high-contrast">{t("apps.control-panels.highContrast")}</SelectItem>
            <SelectItem value="dream">{t("apps.control-panels.dream")}</SelectItem>
            <SelectItem value="invert">{t("apps.control-panels.invert")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {selectedCategory === "custom" && (
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          onChange={handleFileUpload}
          className="hidden"
        />
      )}

      <div className="flex-1">
        <div
          className={`grid gap-2 py-1 ${
            selectedCategory === "tiles" ? "grid-cols-8" : "grid-cols-3"
          }`}
        >
          {selectedCategory === "dynamic" ? (
            <>
              <SpecialTile
                label={t("apps.control-panels.dynamicWallpapers.dayNight")}
                isSelected={isDayNightGradientWallpaper(currentWallpaper)}
                onClick={() =>
                  handleWallpaperSelect(DAY_NIGHT_GRADIENT_WALLPAPER)
                }
                backgroundStyle={{ backgroundImage: dayNightPreview }}
                icon={<Sun className="size-6 text-white" weight="fill" />}
              />
            </>
          ) : selectedCategory === "tiles" ? (
            <>
              <SpecialTile
                label={t("apps.control-panels.dynamicWallpapers.shuffle")}
                isSelected={currentWallpaper === buildShuffleDescriptor("tiles")}
                onClick={() =>
                  handleWallpaperSelect(buildShuffleDescriptor("tiles"))
                }
                isTile
                scrim
                backgroundStyle={(() => {
                  const active =
                    currentWallpaper === buildShuffleDescriptor("tiles");
                  const art =
                    (active && liveShuffleSource) || tileShuffleArt;
                  return art
                    ? {
                        backgroundImage: `url("${art}")`,
                        backgroundSize: "64px 64px",
                        backgroundRepeat: "repeat",
                      }
                    : undefined;
                })()}
                icon={<Shuffle className="size-5 text-white" weight="bold" />}
              />
              {tileWallpapers.map((path) => (
                <WallpaperItem
                  key={path}
                  path={path}
                  isSelected={currentWallpaper === path}
                  onClick={() => handleWallpaperSelect(path)}
                  isTile
                />
              ))}
            </>
          ) : selectedCategory === "custom" ? (
            <>
              <button
                type="button"
                className="preview-button w-full aspect-video !border-[2px] !border-dotted !border-neutral-400 cursor-pointer hover:opacity-90 flex items-center justify-center"
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <Plus className="size-5 text-neutral-500" weight="bold" />
              </button>
              {customWallpaperRefs.length > 0 ? (
                customWallpaperRefs.map((path) => (
                  <div key={path} className="relative group">
                    <WallpaperItem
                      path={path}
                      previewUrl={customWallpaperPreviews[path]}
                      isSelected={currentWallpaper === path}
                      onClick={() => handleWallpaperSelect(path)}
                    />
                    <button
                      type="button"
                      className="absolute top-1 right-1 p-0.5 rounded bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer hover:bg-red-600/80"
                      onClick={(e) => handleDeleteWallpaper(e, path)}
                    >
                      <Trash className="size-3.5" weight="bold" />
                    </button>
                  </div>
                ))
              ) : (
                <></>
              )}
            </>
          ) : photoWallpapers[selectedCategory] ? (
            <>
              <SpecialTile
                label={t("apps.control-panels.dynamicWallpapers.shuffle")}
                isSelected={
                  currentWallpaper ===
                  buildShuffleDescriptor(selectedCategory)
                }
                onClick={() =>
                  handleWallpaperSelect(
                    buildShuffleDescriptor(selectedCategory)
                  )
                }
                scrim
                coverSource={(() => {
                  const active =
                    currentWallpaper ===
                    buildShuffleDescriptor(selectedCategory);
                  return (active && liveShuffleSource) || photoShuffleArt;
                })()}
                icon={<Shuffle className="size-6 text-white" weight="bold" />}
              />
              {photoWallpapers[selectedCategory].map((path) => (
                <WallpaperItem
                  key={path}
                  path={path}
                  isSelected={currentWallpaper === path}
                  onClick={() => handleWallpaperSelect(path)}
                />
              ))}
            </>
          ) : (
            <div className="col-span-4 text-center py-8 text-neutral-500">
              {t("apps.control-panels.noWallpapers")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
