import {
  useEffect,
  useRef,
  useCallback,
  useMemo,
  type KeyboardEvent,
  type CSSProperties,
} from "react";
import { useTranslation } from "react-i18next";
import { useSpotlightStore } from "@/stores/useSpotlightStore";
import { useSpotlightSearch } from "@/hooks/useSpotlightSearch";
import { prefetchAppChunk } from "@/config/lazyAppComponent";
import { useIsMobile } from "@/hooks/useIsMobile";
import { isDesktop, isDesktopWindows } from "@/utils/platform";
import { onExposeToggle } from "@/utils/appEventBus";
import {
  buildGroupedResults,
  getSpotlightPrefetchAppId,
} from "./spotlightSearchUtils";

export function useSpotlightSearchController() {
  const { t } = useTranslation();
  const { isOpen, query, selectedIndex, setQuery, setSelectedIndex, reset } =
    useSpotlightStore();
  const { results, isSearching } = useSpotlightSearch(query);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!isOpen) return;
    const focusInput = () => inputRef.current?.focus();
    if (isMobile) {
      requestAnimationFrame(focusInput);
      return;
    }
    const id = setTimeout(() => {
      requestAnimationFrame(focusInput);
    }, 0);
    return () => clearTimeout(id);
  }, [isOpen, isMobile]);

  // The global spotlight-toggle listener (and the mobile proxy input it
  // focuses) lives in SpotlightSearchHost, which is always mounted.

  useEffect(() => {
    const handler = () => {
      if (useSpotlightStore.getState().isOpen) {
        useSpotlightStore.getState().reset();
      }
    };
    return onExposeToggle(handler);
  }, []);

  const groupedResults = useMemo(
    () => buildGroupedResults(results),
    [results]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        reset();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex(Math.min(selectedIndex + 1, results.length - 1));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex(Math.max(selectedIndex - 1, 0));
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const selected = results[selectedIndex];
        if (selected) {
          selected.action();
          reset();
        }
      }
    },
    [results, selectedIndex, setSelectedIndex, reset]
  );

  useEffect(() => {
    if (!listRef.current) return;
    const selected = listRef.current.querySelector(
      `[data-spotlight-index="${selectedIndex}"]`
    );
    if (selected) {
      selected.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  useEffect(() => {
    if (!isOpen || results.length === 0) return;
    const appId = getSpotlightPrefetchAppId(results[selectedIndex]);
    if (appId) prefetchAppChunk(appId);
  }, [isOpen, results, selectedIndex]);

  const containerStyles = useMemo((): CSSProperties => {
    return {
      background: "var(--os-pinstripe-window)",
      borderRadius: isMobile ? "var(--os-metrics-radius, 0.45rem)" : "0px",
      border: "none",
      boxShadow: "0 4px 16px rgba(0, 0, 0, 0.4)",
    };
  }, [isMobile]);

  const fontFamily = "LucidaGrande, 'Lucida Grande', ui-sans-serif, system-ui, sans-serif";

  const fontSize = "13px";
  const subtitleColor = "rgba(0,0,0,0.4)";
  const sectionFontSize = "11px";
  const rowPy = "3px";
  const iconPx = 20;

  const useTwoColumn = !isMobile && groupedResults.length > 0;
  const panelPositionClass = isMobile
    ? "fixed z-[10004] w-[calc(100vw-24px)] max-w-[480px]"
    : `fixed z-[10004] right-2 ${useTwoColumn ? "w-[380px]" : "w-[260px]"}`;

  const isDesktopApp = isDesktop();
  const isDesktopMacMenubar = isDesktopApp && !isDesktopWindows();
  const menubarTop = isDesktopMacMenubar
    ? "32px"
    : "var(--os-metrics-menubar-height, 25px)";

  const panelTopStyle: CSSProperties = isMobile
    ? {
        top: `calc(${menubarTop} + 32px)`,
        left: "50%",
      }
    : { top: menubarTop };

  const getSelectedBg = () => "var(--os-color-selection-bg)";
  const getSelectedTextColor = () => "var(--os-color-selection-text)";

  const activateResult = useCallback(
    (action: () => void) => {
      action();
      reset();
    },
    [reset]
  );

  return {
    t,
    isOpen,
    query,
    selectedIndex,
    setQuery,
    setSelectedIndex,
    reset,
    results,
    isSearching,
    inputRef,
    listRef,
    isMobile,
    groupedResults,
    handleKeyDown,
    containerStyles,
    fontFamily,
    fontSize,
    subtitleColor,
    sectionFontSize,
    rowPy,
    iconPx,
    useTwoColumn,
    panelPositionClass,
    panelTopStyle,
    getSelectedBg,
    getSelectedTextColor,
    activateResult,
  };
}

export type SpotlightSearchController = ReturnType<
  typeof useSpotlightSearchController
>;
