import { appIds, appNames, resolveAppId } from "@/config/appRegistryData";
import type { AppLaunchRequest } from "@/utils/appEventBus";

interface RouteToastDescriptor {
  type: "translation" | "text";
  message: string;
}

type UrlCleanupTiming = "immediate" | "after-dispatch" | "never";

type RouteAction =
  | {
      kind: "launch";
      request: AppLaunchRequest;
      delayMs: number;
      toast?: RouteToastDescriptor;
      urlCleanupTiming: UrlCleanupTiming;
    }
  | {
      kind: "cleanup";
      urlCleanupTiming: Exclude<UrlCleanupTiming, "never">;
    };

const KNOWN_APP_IDS = new Set<string>(appIds);

/** Strip trailing slash; keep leading slash for matching */
function normalizePathname(pathname: string): string {
  if (!pathname || pathname === "/") return pathname;
  return pathname.replace(/\/+$/, "") || "/";
}

function createLaunchAction(
  request: AppLaunchRequest,
  options: {
    delayMs: number;
    toast?: RouteToastDescriptor;
    urlCleanupTiming: UrlCleanupTiming;
  },
): RouteAction {
  return {
    kind: "launch",
    request,
    delayMs: options.delayMs,
    toast: options.toast,
    urlCleanupTiming: options.urlCleanupTiming,
  };
}

export function resolveInitialRoute(pathname: string): RouteAction | null {
  pathname = normalizePathname(pathname);
  if (!pathname || pathname === "/") {
    return null;
  }

  const directAppPathMatch = pathname.match(/^\/([^/]+)$/);
  if (directAppPathMatch) {
    const potentialAppId = directAppPathMatch[1];
    const appId = resolveAppId(potentialAppId);
    if (appId && KNOWN_APP_IDS.has(appId)) {
      const appName = appNames[appId] || appId;

      return createLaunchAction(
        { appId },
        {
          delayMs: 100,
          toast: {
            type: "text",
            message: `Launching ${appName}...`,
          },
          urlCleanupTiming: "after-dispatch",
        },
      );
    }
  }

  return {
    kind: "cleanup",
    urlCleanupTiming: "immediate",
  };
}

