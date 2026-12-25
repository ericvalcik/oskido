import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { useTranslation } from "react-i18next";
import { appRegistry, getAppIconPath, getNonFinderApps } from "@/config/appRegistry";
import type { AppId } from "@/config/appRegistry";
import { useFilesStore } from "@/stores/useFilesStore";
import { useLaunchApp } from "@/hooks/useLaunchApp";
import { getTranslatedAppName } from "@/utils/i18n";
import type {
  SpotlightSearchSnapshot,
  SpotlightWorkerResponse,
  SpotlightWorkerResultPayload,
} from "@/workers/spotlightSearch.shared";

export interface SpotlightResult {
  id: string;
  type: "app" | "document" | "image" | "setting";
  title: string;
  subtitle?: string;
  icon: string;
  /** Override section header label (e.g. "Top Hits" for empty state) */
  sectionLabel?: string;
  action: () => void;
  keywords?: string[];
}

interface SpotlightSearchState {
  results: SpotlightResult[];
  isSearching: boolean;
}

// Hardcoded settings that can be searched
const SEARCHABLE_SETTINGS: Array<{
  id: string;
  titleKey: string;
  keywords: string[];
  tab: string;
  icon: string;
}> = [
  {
    id: "setting-theme",
    titleKey: "spotlight.settings.theme",
    keywords: [
      "theme",
      "appearance",
      "mac os x",
      "aqua",
      "dark",
      "light",
    ],
    tab: "appearance",
    icon: "🎨",
  },
  {
    id: "setting-wallpaper",
    titleKey: "spotlight.settings.wallpaper",
    keywords: ["wallpaper", "background", "desktop", "picture"],
    tab: "wallpaper",
    icon: "🖼️",
  },
  {
    id: "setting-sounds",
    titleKey: "spotlight.settings.sounds",
    keywords: ["sound", "volume", "audio", "mute", "music", "speech"],
    tab: "sound",
    icon: "🔊",
  },
  {
    id: "setting-language",
    titleKey: "spotlight.settings.language",
    keywords: [
      "language",
      "locale",
      "translate",
      "english",
      "chinese",
      "japanese",
      "korean",
      "french",
      "german",
      "spanish",
    ],
    tab: "system",
    icon: "🌐",
  },
  {
    id: "setting-screensaver",
    titleKey: "spotlight.settings.screenSaver",
    keywords: ["screen saver", "screensaver", "idle", "sleep"],
    tab: "screensaver",
    icon: "💫",
  },
];

const MAX_RESULTS_PER_TYPE = 4;
const MAX_TOTAL_RESULTS = 12;

function matchesQuery(query: string, ...fields: (string | undefined)[]): boolean {
  const q = query.toLowerCase();
  return fields.some(
    (field) => field && field.toLowerCase().includes(q)
  );
}

const buildSpotlightSearchSnapshot = (): SpotlightSearchSnapshot => ({
  items: useFilesStore.getState().items,
});

const mapWorkerResultToSpotlightResult = (
  result: SpotlightWorkerResultPayload,
  launchApp: ReturnType<typeof useLaunchApp>,
  t: (key: string) => string
): SpotlightResult => {
  if (result.type === "image") {
    return {
      id: result.id,
      type: "image",
      title: result.title,
      subtitle: t("spotlight.sections.images"),
      icon: "image.png",
      action: () =>
        launchApp("image-viewer", { initialData: { path: result.path } }),
    };
  }
  return {
    id: result.id,
    type: "document",
    title: result.title,
    subtitle: t("spotlight.sections.documents"),
    icon: "file-text.png",
    action: () =>
      launchApp("finder", {
        initialPath: result.path.slice(0, result.path.lastIndexOf("/")),
      }),
  };
};

export function useSpotlightSearch(query: string): SpotlightSearchState {
  const { t } = useTranslation();
  const launchApp = useLaunchApp();
  const workerRef = useRef<Worker | null>(null);
  const currentQueryRef = useRef(query);
  const latestQueryRequestIdRef = useRef(0);
  const hasPostedIndexRef = useRef(false);
  interface DynamicSearchState {
    dynamicResults: SpotlightWorkerResultPayload[];
    isSearchingDynamicResults: boolean;
  }

  const initialState: DynamicSearchState = {
    dynamicResults: [],
    isSearchingDynamicResults: false,
  };

  type DynamicSearchAction =
    | { type: "setIdle" }
    | { type: "startSearch" }
    | { type: "setResults"; results: SpotlightWorkerResultPayload[] };

  const reducer = (
    state: DynamicSearchState,
    action: DynamicSearchAction
  ): DynamicSearchState => {
    switch (action.type) {
      case "setIdle":
        return { ...state, dynamicResults: [], isSearchingDynamicResults: false };
      case "startSearch":
        return { ...state, dynamicResults: [], isSearchingDynamicResults: true };
      case "setResults":
        return {
          ...state,
          dynamicResults: action.results,
          isSearchingDynamicResults: false,
        };
      default:
        return state;
    }
  };

  const [state, dispatch] = useReducer(reducer, initialState);
  const { dynamicResults, isSearchingDynamicResults } = state;

  useEffect(() => {
    currentQueryRef.current = query;
  }, [query]);

  const postIndexUpdate = useCallback(() => {
    const worker = workerRef.current;
    if (!worker) {
      return;
    }

    worker.postMessage({
      type: "index",
      snapshot: buildSpotlightSearchSnapshot(),
    });
    hasPostedIndexRef.current = true;
  }, []);

  const sendDynamicQuery = useCallback(
    (rawQuery: string) => {
      const trimmedQuery = rawQuery.trim();

      latestQueryRequestIdRef.current += 1;

      if (!trimmedQuery) {
        dispatch({ type: "setIdle" });
        return;
      }

      const worker = workerRef.current;
      if (!worker) {
        dispatch({ type: "setIdle" });
        return;
      }

      if (!hasPostedIndexRef.current) {
        postIndexUpdate();
      }

      const requestId = latestQueryRequestIdRef.current;
      dispatch({ type: "startSearch" });
      worker.postMessage({
        type: "query",
        query: trimmedQuery,
        requestId,
      });
    },
    [postIndexUpdate]
  );

  useEffect(() => {
    if (typeof Worker === "undefined") {
      return;
    }

    const worker = new Worker(
      new URL("../workers/spotlightSearch.worker.ts", import.meta.url),
      { type: "module" }
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<SpotlightWorkerResponse>) => {
      const message = event.data;
      if (
        message.type !== "query-result" ||
        message.requestId !== latestQueryRequestIdRef.current
      ) {
        return;
      }

      dispatch({ type: "setResults", results: message.results });
    };

    const refreshWorkerIndex = () => {
      postIndexUpdate();

      if (currentQueryRef.current.trim()) {
        sendDynamicQuery(currentQueryRef.current);
      }
    };

    let idleHandle: number | null = null;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      idleHandle = window.requestIdleCallback(
        () => {
          idleHandle = null;
          postIndexUpdate();
        },
        { timeout: 1000 }
      );
    } else {
      timeoutHandle = setTimeout(() => {
        timeoutHandle = null;
        postIndexUpdate();
      }, 50);
    }

    let itemsRef = useFilesStore.getState().items;
    const unsubscribeFiles = useFilesStore.subscribe((state) => {
      if (state.items === itemsRef) {
        return;
      }

      itemsRef = state.items;
      refreshWorkerIndex();
    });

    return () => {
      unsubscribeFiles();

      if (idleHandle !== null) {
        window.cancelIdleCallback(idleHandle);
      }

      if (timeoutHandle !== null) {
        clearTimeout(timeoutHandle);
      }

      worker.terminate();
      workerRef.current = null;
    };
  }, [postIndexUpdate, sendDynamicQuery]);

  useEffect(() => {
    sendDynamicQuery(query);
  }, [query, sendDynamicQuery]);

  const results = useMemo(() => {
    const trimmed = query.trim();

    // Empty query — show top apps
    if (!trimmed) {
      const topApps: AppId[] = ["finder", "image-viewer", "control-panels"];
      return topApps.map((appId) => ({
        id: `app-${appId}`,
        type: "app" as const,
        title: getTranslatedAppName(appId),
        icon: getAppIconPath(appId),
        sectionLabel: "spotlight.topHits",
        action: () => launchApp(appId),
      }));
    }

    const results: SpotlightResult[] = [];

    // 1. Applications
    const apps = getNonFinderApps();
    // Always include Finder
    const allApps = [
      { name: "Finder", icon: getAppIconPath("finder"), id: "finder" as AppId },
      ...apps,
    ];
    const appResults = allApps
      .filter((app) =>
        matchesQuery(
          trimmed,
          getTranslatedAppName(app.id),
          app.name,
          appRegistry[app.id]?.description
        )
      )
      .slice(0, MAX_RESULTS_PER_TYPE)
      .map((app) => ({
        id: `app-${app.id}`,
        type: "app" as const,
        title: getTranslatedAppName(app.id),
        icon: getAppIconPath(app.id),
        action: () => launchApp(app.id),
      }));
    results.push(...appResults);

    // 2. Files are matched in a worker.
    results.push(
      ...dynamicResults.map((result) =>
        mapWorkerResultToSpotlightResult(result, launchApp, t)
      )
    );

    // 3. Settings
    const settingResults = SEARCHABLE_SETTINGS.filter((setting) =>
      matchesQuery(trimmed, t(setting.titleKey), ...setting.keywords)
    )
      .slice(0, MAX_RESULTS_PER_TYPE)
      .map((setting) => ({
        id: setting.id,
        type: "setting" as const,
        title: t(setting.titleKey),
        subtitle: t("spotlight.sections.settings"),
        icon: getAppIconPath("control-panels"),
        action: () =>
          launchApp("control-panels", { initialData: { defaultTab: setting.tab } }),
      }));
    results.push(...settingResults);

    // Cap total
    return results.slice(0, MAX_TOTAL_RESULTS);
  }, [query, t, launchApp, dynamicResults]);

  return {
    results,
    isSearching: query.trim().length > 0 && isSearchingDynamicResults,
  };
}
