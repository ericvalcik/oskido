import { defineConfig, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";

// Polyfill __dirname in ESM context (Node >=16)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Detect dev mode for memory optimizations. `vite build` may evaluate this
// config before NODE_ENV is set to "production", so also key off the command.
const isBuildCommand = process.argv.includes("build");
const isDev = !isBuildCommand && process.env.NODE_ENV !== 'production';

// Browserslist warns if caniuse-lite is stale; suppress when up-to-date
process.env.BROWSERSLIST_IGNORE_OLD_DATA ??= "1";

const devServiceWorkerResetScript = `
self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    if (self.caches) {
      const keys = await self.caches.keys();
      await Promise.all(keys.map((key) => self.caches.delete(key)));
    }
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: "window" });
    await Promise.all(clients.map((client) => client.navigate(client.url)));
  })());
});
`;

/**
 * Vendor package → manual chunk assignment (used by the function-form
 * `manualChunks` below):
 *
 * - react: loaded immediately
 * - ui-core: Radix primitives, loaded early
 * - motion / zustand: used by the shell on first paint
 */
const MANUAL_CHUNK_BY_PACKAGE: Record<string, string> = {
  react: "react",
  "react-dom": "react",
  "@radix-ui/react-dialog": "ui-core",
  "@radix-ui/react-dropdown-menu": "ui-core",
  "@radix-ui/react-menubar": "ui-core",
  "@radix-ui/react-tooltip": "ui-core",
  "@radix-ui/react-label": "ui-core",
  "@radix-ui/react-select": "ui-core",
  "@radix-ui/react-slider": "ui-core",
  "@radix-ui/react-switch": "ui-core",
  motion: "motion",
  zustand: "zustand",
};

// https://vite.dev/config/
export default defineConfig({
  envPrefix: ['VITE_'],
  // Optimize JSON imports for better performance
  json: {
    stringify: true, // Use JSON.parse instead of object literals (faster)
  },
  // Explicit cache directory for better memory management
  cacheDir: 'node_modules/.vite',
  // Disable CSS source maps in dev to reduce memory usage (~30% reduction)
  css: {
    devSourcemap: false,
  },
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
    cors: { origin: ["*"] },
    // Pre-transform requests for faster page loads
    preTransformRequests: true,
    watch: {
      // Each pattern must be a separate array element for proper matching
      ignored: [
        "**/dist/**",
        "**/dist-electron/**",
        "**/electron/**",
        "**/public/**", // Static files don't need HMR watching
        "**/node_modules/**",
        "**/.git/**",
        "**/scripts/**", // Build scripts don't need HMR
        "**/*.md", // Documentation files
        "**/*.json", // JSON data files (except vite.config imports)
        "**/tests/**", // Test files don't need HMR
      ],
      // Use polling only when necessary (e.g., Docker/VM)
      usePolling: false,
      // Debounce rapid file changes to prevent duplicate HMR updates
      // This helps when editors save multiple times or trigger multiple events
      awaitWriteFinish: {
        stabilityThreshold: 100,
        pollInterval: 50,
      },
    },
    // Reduce HMR full reload frequency
    hmr: {
      // Increase timeout to allow for slower transforms
      timeout: 5000,
    },
    // Enable warmup for critical files to speed up first page load
    // These files are always needed and pre-transforming them improves perceived startup
    warmup: {
      clientFiles: [
        "./src/main.tsx",
        "./src/App.tsx",
        "./src/config/appRegistry.tsx",
        "./src/stores/useAppStore.ts",
        "./src/components/layout/WindowFrame.tsx",
      ],
    },
  },
  optimizeDeps: {
    // Don't wait for full crawl - allows faster initial dev startup
    holdUntilCrawlEnd: false,
    // Limit entry points to reduce initial crawl scope and memory usage
    entries: [
      'src/main.tsx',
      'src/App.tsx',
    ],
    // Force pre-bundle these core deps to avoid slow unbundled ESM loading
    // Keep this list minimal - only include deps used on initial page load
    include: [
      "react",
      "react-dom",
      "zustand",
      "clsx",
      "tailwind-merge",
      // Motion (motion/react) is used on initial load for animations
      "motion/react",
      "motion",
    ],
  },
  plugins: [
    // Replace any production service worker left on localhost with a tiny
    // cleanup worker so Vite dev sessions cannot be controlled by stale bundles.
    ...(isDev
      ? [
          {
            name: "serve-dev-service-worker-reset",
            configureServer(server: ViteDevServer) {
              server.middlewares.use((
                req: IncomingMessage,
                res: ServerResponse,
                next: () => void
              ) => {
                const pathPart = (req.url || "").split("?")[0];
                if (pathPart !== "/sw.js") {
                  next();
                  return;
                }

                res.statusCode = 200;
                res.setHeader(
                  "Content-Type",
                  "application/javascript; charset=utf-8"
                );
                res.setHeader("Cache-Control", "no-store, max-age=0");
                res.end(devServiceWorkerResetScript);
              });
            },
          },
        ]
      : []),
    react(),
    tailwindcss(),
    // Only include PWA plugin in production builds (not dev)
    // Skip PWA plugin entirely in dev mode to save ~50MB memory (Workbox config is heavy)
    ...(isDev ? [] : [
      VitePWA({
      registerType: "autoUpdate",
      // `src/utils/serviceWorker.ts` registers the worker, because the desktop
      // app must skip it.
      injectRegister: false,
      manifestFilename: "manifest.json",
      includeAssets: [
        "favicon.ico",
        "apple-touch-icon.png",
        "icons/*.png",
        "fonts/*.woff2",
      ],
      manifest: {
        name: "oskido",
        short_name: "oskido",
        description: "A small web desktop in the style of Mac OS X",
        theme_color: "#000000",
        background_color: "#000000",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        icons: [
          {
            src: "/icons/mac-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/mac-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icons/mac-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Do not let Workbox auto-register a precached navigation fallback.
        // GenerateSW emits that route before runtimeCaching, which means it can
        // serve an old precached index.html before our NetworkFirst navigation
        // route below gets a chance to fetch the latest shell.
        navigateFallback: null,
        // Prevent precacheAndRoute from mapping "/" directly to cached
        // index.html; navigations should flow through the NetworkFirst route.
        directoryIndex: null,
        // Cache strategy for different asset types
        runtimeCaching: [
          {
            // Navigation requests (/, /foo, etc.) - network first to avoid stale index.html.
            // If the network is unavailable, fall back to the precached shell for offline use.
            // Every path opens the shell, except the static 404 page.
            urlPattern: ({ request, url }: { request: Request; url: URL }) =>
              request.mode === 'navigate' && !/^\/404/.test(url.pathname),
            handler: "NetworkFirst",
            options: {
              cacheName: "html-pages",
              precacheFallback: {
                fallbackURL: "/index.html",
              },
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24, // 1 day
              },
              networkTimeoutSeconds: 3,
            },
          },
          {
            // App version / update probe — always prefer network (not hashed; must stay fresh)
            urlPattern: /\/version\.json(?:\?.*)?$/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "version-json",
              expiration: {
                maxEntries: 2,
                maxAgeSeconds: 60 * 5, // 5 minutes
              },
              networkTimeoutSeconds: 3,
            },
          },
          {
            // Vite hashed chunks under /assets/ — cache first for fast/offline loads
            // (new deploys use new filenames; navigation stays NetworkFirst separately)
            urlPattern: /\/assets\/.+\.js(?:\?.*)?$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "js-resources",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24, // 1 day
              },
            },
          },
          {
            // Other same-origin .js (e.g. root register scripts) — network first; listed after /assets/ rule
            urlPattern: /\.js(?:\?.*)?$/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "js-resources",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24, // 1 day
              },
              networkTimeoutSeconds: 3, // Fall back to cache after 3s
            },
          },
          {
            // Cache CSS - stale-while-revalidate (CSS changes less often)
            // Serves cached immediately, updates in background
            urlPattern: /\.css(?:\?.*)?$/i,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "css-resources",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
              },
            },
          },
          {
            // Cache wallpaper images.
            // Keep this before the generic image route so wallpapers use their
            // larger, dedicated cache instead of consuming the shared image cache.
            urlPattern: /\/wallpapers\/(?:photos|tiles|thumbs)\/.+\.(?:jpg|jpeg|png|webp)(?:\?.*)?$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "wallpapers",
              expiration: {
                maxEntries: 300,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
            },
          },
          {
            // Cache images aggressively
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)(?:\?.*)?$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "images",
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
              // Ignore query params for cache matching.
              // Icon URLs no longer use ?v= cache busting (prefetch uses cache: 'reload' instead).
              // This setting is kept for any external images that might have query params.
              matchOptions: {
                ignoreSearch: true,
              },
            },
          },
          {
            // Cache local fonts
            urlPattern: /\.(?:woff|woff2|ttf|otf|eot)(?:\?.*)?$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "fonts",
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
            },
          },
          {
            // Cache audio files (used by useSound.ts)
            // Match audio extensions with optional query params
            urlPattern: /\.(?:mp3|wav|ogg|m4a)(?:\?.*)?$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "audio",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
            },
          },
          {
            // Cache JSON data files with network-first for freshness
            urlPattern: /\/data\/.*\.json$/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "data-files",
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24, // 1 day
              },
              networkTimeoutSeconds: 3, // Fall back to cache after 3s
            },
          },
          {
            // Wallpaper blur-up placeholders (large, rarely change). Serve from
            // cache immediately and refresh in the background.
            urlPattern: /\/wallpapers\/placeholders\.json$/i,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "manifests",
              expiration: {
                maxEntries: 5,
                maxAgeSeconds: 60 * 60 * 24 * 7, // 7 days
              },
            },
          },
          {
            // Cache icon and wallpaper manifests for offline theming support
            // These are critical for resolving themed icon paths when offline
            urlPattern: /\/(icons|wallpapers)\/manifest\.json$/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "manifests",
              expiration: {
                maxEntries: 5,
                maxAgeSeconds: 60 * 60 * 24, // 1 day
              },
              networkTimeoutSeconds: 3, // Fall back to cache after 3s
            },
          },
        ],
        // Precache the app shell + JS chunks for reliable offline support and
        // efficient, revision-aware updates (only changed hashed chunks are
        // re-fetched).
        globPatterns: [
          "index.html",
          "assets/*.js",
          "**/*.css",
          "fonts/*.woff2",
          "icons/manifest.json",
          // Data the first visit loads before the service worker takes over.
          "data/filesystem.json",
          "wallpapers/*.json",
        ],
        globIgnores: ["**/node_modules/**"],
        // Clean up old caches
        cleanupOutdatedCaches: true,
        // Skip waiting to activate new service worker immediately
        skipWaiting: true,
        clientsClaim: true,
      },
      devOptions: {
        enabled: false, // Disable in dev to avoid confusion
      },
    }),
    ]),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // esbuild options for faster dev transforms
  esbuild: {
    // Remove legal comments to reduce memory overhead
    legalComments: 'none',
    // Target modern browsers for faster transforms
    target: 'es2022',
  },
  build: {
    // Target modern browsers for smaller bundles
    target: 'es2022',
    rollupOptions: {
      output: {
        // Function form (instead of the object form) so that ONLY modules of
        // the listed packages are assigned to these chunks. With the object
        // form, rollup hoists shared virtual helpers (e.g. Vite's preload
        // helper) into one of the manual chunks.
        manualChunks: (id: string) => {
          // Pin Vite's virtual preload helper (needed by the entry and every
          // dynamic import site) to its own tiny chunk; otherwise rollup
          // co-locates it with an arbitrary vendor chunk, forcing that whole
          // chunk to load at boot.
          if (id.includes("vite/preload-helper")) return "preload-helper";
          const match = id.match(
            /node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?(@[^/]+\/[^/]+|[^/]+)\//
          );
          if (!match) return undefined;
          return MANUAL_CHUNK_BY_PACKAGE[match[1]];
        },
      },
    },
    sourcemap: false,
    minify: true,
    chunkSizeWarningLimit: 600,
  },
});
