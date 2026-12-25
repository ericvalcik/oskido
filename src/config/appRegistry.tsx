import { resolveAppId, type AppId } from "./appRegistryData";
import type {
  BaseApp,
  ControlPanelsInitialData,
  FinderInitialData,
  ImageViewerInitialData,
} from "@/apps/base/types";
import { createLazyComponent } from "./lazyAppComponent";

export type { AppId };

interface WindowSize {
  width: number;
  height: number;
}

interface WindowConstraints {
  minSize?: WindowSize;
  maxSize?: WindowSize;
  defaultSize: WindowSize;
  mobileDefaultSize?: WindowSize;
  /** If true, mobile height will be set to window.innerWidth (square) */
  mobileSquare?: boolean;
}

// Default window constraints for any app not specified
const defaultWindowConstraints: WindowConstraints = {
  defaultSize: { width: 730, height: 475 },
  minSize: { width: 300, height: 200 },
};

// ============================================================================
// LAZY-LOADED APP COMPONENTS
// ============================================================================

// Lazy-loaded apps (loaded on-demand when opened)
// Each uses a cache key to maintain stable references across HMR
const LazyFinderApp = createLazyComponent<FinderInitialData>(
  () => import("@/apps/finder/components/finder-app/FinderAppComponent").then(m => ({ default: m.FinderAppComponent })),
  "finder"
);

const LazyControlPanelsApp = createLazyComponent<ControlPanelsInitialData>(
  () => import("@/apps/control-panels/components/control-panels-app/ControlPanelsAppComponent").then(m => ({ default: m.ControlPanelsAppComponent })),
  "control-panels"
);

const LazyImageViewerApp = createLazyComponent<ImageViewerInitialData>(
  () => import("@/apps/image-viewer/components/ImageViewerAppComponent").then(m => ({ default: m.ImageViewerAppComponent })),
  "image-viewer"
);

// ============================================================================
// APP METADATA (loaded eagerly - small, isolated from components)
// Import from metadata.ts files to avoid eager loading of components
// ============================================================================

import { appMetadata as finderMetadata, helpItems as finderHelpItems } from "@/apps/finder/metadata";
import { appMetadata as controlPanelsMetadata, helpItems as controlPanelsHelpItems } from "@/apps/control-panels";
import { appMetadata as imageViewerMetadata, helpItems as imageViewerHelpItems } from "@/apps/image-viewer/metadata";

// ============================================================================
// APP REGISTRY
// ============================================================================

// Registry of all available apps with their window configurations
export const appRegistry = {
  ["finder"]: {
    id: "finder",
    name: "Finder",
    icon: { type: "image", src: "/icons/mac.png" },
    description: "Browse and manage files",
    component: LazyFinderApp,
    helpItems: finderHelpItems,
    metadata: finderMetadata,
    windowConfig: {
      defaultSize: { width: 680, height: 400 },
      minSize: { width: 300, height: 200 },
    } as WindowConstraints,
  },
  ["control-panels"]: {
    id: "control-panels",
    name: "Control Panels",
    icon: { type: "image", src: controlPanelsMetadata.icon },
    description: "System settings",
    component: LazyControlPanelsApp,
    helpItems: controlPanelsHelpItems,
    metadata: controlPanelsMetadata,
    windowConfig: {
      defaultSize: { width: 400, height: 415 },
      minSize: { width: 400, height: 415 },
      maxSize: { width: 560, height: 600 },
    } as WindowConstraints,
  } as BaseApp<ControlPanelsInitialData> & { windowConfig: WindowConstraints },
  ["image-viewer"]: {
    id: "image-viewer",
    name: "Image Viewer",
    icon: { type: "image", src: imageViewerMetadata.icon },
    description: "View images",
    component: LazyImageViewerApp,
    helpItems: imageViewerHelpItems,
    metadata: imageViewerMetadata,
    windowConfig: {
      defaultSize: { width: 640, height: 480 },
      minSize: { width: 320, height: 240 },
    } as WindowConstraints,
  } as BaseApp<ImageViewerInitialData> & { windowConfig: WindowConstraints },
} as const;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// Helper function to get app icon path
export const getAppIconPath = (appId: AppId): string => {
  const app = appRegistry[appId];
  // Saved shortcuts can outlive the app they point to.
  if (!app) return "/icons/default/application.png";
  if (typeof app.icon === "string") {
    return app.icon;
  }
  return app.icon.src;
};

// Helper function to get all apps except Finder
export const getNonFinderApps = (): Array<{
  name: string;
  icon: string;
  id: AppId;
}> => {
  return Object.entries(appRegistry).reduce<
    {
      name: string;
      icon: string;
      id: AppId;
    }[]
  >((acc, [id, app]) => {
      if (id === "finder") return acc;
      acc.push({
        name: app.name,
        icon: getAppIconPath(id as AppId),
        id: id as AppId,
      });
      return acc;
    }, []);
};

function resolveRegistryAppId(appId: AppId): AppId {
  return resolveAppId(appId) ?? appId;
}

// Helper function to get app component
export const getAppComponent = (appId: AppId) => {
  return appRegistry[resolveRegistryAppId(appId)].component;
};

// Helper function to get window configuration
export const getWindowConfig = (appId: AppId): WindowConstraints => {
  const resolved = resolveRegistryAppId(appId);
  return appRegistry[resolved].windowConfig || defaultWindowConstraints;
};

// Helper function to get mobile window size
export const getMobileWindowSize = (appId: AppId): WindowSize => {
  const config = getWindowConfig(appId);
  if (config.mobileDefaultSize) {
    return config.mobileDefaultSize;
  }
  // Square aspect ratio: height = width
  if (config.mobileSquare) {
    return {
      width: window.innerWidth,
      height: window.innerWidth,
    };
  }
  return {
    width: window.innerWidth,
    height: config.defaultSize.height,
  };
};
