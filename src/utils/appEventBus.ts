import type { AppId } from "@/config/appRegistryData";

export interface AppLaunchRequest {
  appId: AppId;
  initialPath?: string;
  initialData?: unknown;
}

interface ExposeWindowSelectEventDetail {
  instanceId: string;
}

interface FileRenamedEventDetail {
  oldPath: string;
  newPath: string;
  oldName: string;
  newName: string;
}

const APP_EVENT_NAMES = {
  launchApp: "launchApp",
  spotlightToggle: "toggleSpotlight",
  exposeToggle: "toggleExposeView",
  exposeWindowSelect: "exposeWindowSelect",
  fileRenamed: "fileRenamed",
} as const;

type AppEventName = keyof typeof APP_EVENT_NAMES;

type AppEventDetailMap = {
  launchApp: AppLaunchRequest;
  spotlightToggle: undefined;
  exposeToggle: undefined;
  exposeWindowSelect: ExposeWindowSelectEventDetail;
  fileRenamed: FileRenamedEventDetail;
};

type AppEventTarget = Pick<EventTarget, "dispatchEvent" | "addEventListener" | "removeEventListener">;

function getDefaultTarget(): AppEventTarget | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window;
}

function emitEvent<K extends AppEventName>(
  name: K,
  detail: AppEventDetailMap[K],
  target: AppEventTarget | null = getDefaultTarget(),
): void {
  if (!target) {
    return;
  }

  if (typeof detail === "undefined") {
    target.dispatchEvent(new CustomEvent(APP_EVENT_NAMES[name]));
    return;
  }

  target.dispatchEvent(
    new CustomEvent(APP_EVENT_NAMES[name], {
      detail,
    }),
  );
}

function subscribeToEvent<K extends AppEventName>(
  name: K,
  handler: (event: CustomEvent<AppEventDetailMap[K]>) => void,
  target: AppEventTarget | null = getDefaultTarget(),
): () => void {
  if (!target) {
    return () => {};
  }

  const listener: EventListener = (event) => {
    handler(event as CustomEvent<AppEventDetailMap[K]>);
  };

  target.addEventListener(APP_EVENT_NAMES[name], listener);

  return () => {
    target.removeEventListener(APP_EVENT_NAMES[name], listener);
  };
}

export function requestAppLaunch(
  detail: AppLaunchRequest,
  target?: AppEventTarget | null,
): void {
  emitEvent("launchApp", detail, target);
}

export function onAppLaunchRequest(
  handler: (event: CustomEvent<AppLaunchRequest>) => void,
  target?: AppEventTarget | null,
): () => void {
  return subscribeToEvent("launchApp", handler, target);
}

export function toggleSpotlightSearch(target?: AppEventTarget | null): void {
  emitEvent("spotlightToggle", undefined, target);
}

export function onSpotlightToggle(
  handler: () => void,
  target?: AppEventTarget | null,
): () => void {
  return subscribeToEvent(
    "spotlightToggle",
    () => {
      handler();
    },
    target,
  );
}

export function toggleExposeView(target?: AppEventTarget | null): void {
  emitEvent("exposeToggle", undefined, target);
}

export function onExposeToggle(
  handler: () => void,
  target?: AppEventTarget | null,
): () => void {
  return subscribeToEvent(
    "exposeToggle",
    () => {
      handler();
    },
    target,
  );
}

export function selectExposeWindow(
  detail: ExposeWindowSelectEventDetail,
  target?: AppEventTarget | null,
): void {
  emitEvent("exposeWindowSelect", detail, target);
}

export function onExposeWindowSelect(
  handler: (event: CustomEvent<ExposeWindowSelectEventDetail>) => void,
  target?: AppEventTarget | null,
): () => void {
  return subscribeToEvent("exposeWindowSelect", handler, target);
}

export function emitFileRenamed(
  detail: FileRenamedEventDetail,
  target?: AppEventTarget | null,
): void {
  emitEvent("fileRenamed", detail, target);
}

export function onFileRenamed(
  handler: (event: CustomEvent<FileRenamedEventDetail>) => void,
  target?: AppEventTarget | null,
): () => void {
  return subscribeToEvent("fileRenamed", handler, target);
}
