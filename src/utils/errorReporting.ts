interface RuntimeCrashContext {
  scope: "app" | "desktop";
  boundary: "AppErrorBoundary" | "DesktopErrorBoundary";
  appId?: string;
  appName?: string;
  instanceId?: string;
  componentStack?: string | null;
}

/** Log a crash that an error boundary caught, and pass it on to the browser. */
export function reportRuntimeCrash(
  error: Error,
  context: RuntimeCrashContext,
): void {
  console.error("[oskido] Runtime crash caught by error boundary", {
    ...context,
    error,
  });

  if (typeof window !== "undefined" && typeof window.reportError === "function") {
    window.reportError(error);
  }
}
