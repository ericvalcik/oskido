import { isDesktop } from "@/utils/platform";

/**
 * Register the service worker that vite-plugin-pwa builds, for offline use.
 *
 * Skipped in dev, where no worker is built, and in the desktop app, which
 * serves its own files from disk and does not allow service workers.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || isDesktop() || !("serviceWorker" in navigator)) {
    return;
  }

  const register = () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
      console.warn("[ServiceWorker] Registration failed:", error);
    });
  };

  if (document.readyState === "complete") {
    register();
  } else {
    window.addEventListener("load", register, { once: true });
  }
}
