# oskido

A client-only desktop shell in the browser: Finder, Control Panels, Image Viewer, one theme (macOS Aqua). A fork of [ryOS](https://github.com/ryokun6/ryos) by Ryo Lu, AGPL-3.0. React 19, TypeScript, Vite 6, Tailwind 4, zustand, Bun; Electron for the desktop app.

## Commands

```bash
bun install
bun run dev                  # http://localhost:5173
bun run test                 # whole suite; plain `bun test` fails, files must be isolated
bun test --isolate tests/test-image-viewer.test.ts
bun run lint
bun run build                # tsc -b && vite build
bun run electron:typecheck
```

Run test, lint, build and electron:typecheck before calling a change done. `.github/workflows/check.yml` runs the same four.

## Rules

- **No network.** No backend, analytics or third-party requests. The app only fetches its own static files.
- **Visitors' data survives.** State lives in localStorage (`ryos:*`, `dock-storage`) and IndexedDB (`ryOS`). Those names, and `window.ryosDesktop`, still say ryOS on purpose: renaming them would lose saved files and settings. Changing the shape of a persisted store needs a version bump, a `migrate` and a test in `tests/test-store-migrations.test.ts`.
- **All interface text is translated** into the 10 languages in `src/lib/locales/`.
- The product is called "oskido". Say ryOS only when crediting the original.

## Structure

```
src/
  apps/base/           window lifecycle, app props, routes (/finder opens Finder)
  apps/<app>/          one folder per app
  components/layout/   desktop, Dock, menu bar, Spotlight, window frame
  components/ui/       Aqua-styled primitives
  config/              app registry
  hooks/ utils/ lib/   shared code; i18n in lib/
  stores/              zustand stores, most of them persisted
  styles/themes/       Aqua CSS and tokens (light, dark, glass)
electron/              main process, preload, oskido:// protocol
public/data/filesystem.json   default files and folders
scripts/               version, manifests, translations, Electron build
tests/                 Bun tests; `dom.ts` for rendering, `fake-indexeddb.ts` for storage
```

**Files.** `useFilesStore` keeps the metadata by path; contents are in IndexedDB by uuid, in the object store that `getStoreForFile` picks from the path. Bundled pictures are fetched the first time they are opened. `openVfsFile` decides which app opens a file.

**Generated files.** After changing icons run `bun run generate:icons`, after changing wallpapers `bun run generate:wallpapers`. `public/version.json` is written by every build.

## Adding an app

1. `src/config/appRegistryData.ts`: add the id to `appIds` and the name to `appNames`. Type errors then point at most of the other places.
2. `src/apps/<id>/metadata.ts`: `appMetadata` and `helpItems`. Copy Image Viewer, the smallest app.
3. `src/apps/<id>/components/<Name>AppComponent.tsx`: takes `AppProps<InitialData>` and returns an `AppWindowShell` with the menu bar and window. Keep state and handlers in `hooks/use<Name>Logic.ts`.
4. `src/config/appRegistry.tsx`: a lazy component and a registry entry with `windowConfig`.
5. `src/hooks/useTranslatedHelpItems.ts`: the help keys, in the order of `helpItems`.
6. `src/lib/locales/*/translation.json`: `apps.<id>` with `name`, `menu` and `help`, in all 10 languages.
7. An icon in `public/icons/default/`, then `bun run generate:icons`.

If it can have several windows, add it to `MULTI_WINDOW_APP_IDS`, next to `appIds`. If it opens files, extend `openVfsFile`. New visitors get a desktop shortcut by themselves; pin it to the Dock in `useDockStore.ts`.

## Desktop app

`electron/main.ts` serves the build from `oskido://app/`. Don't change that scheme or host, or the `appId`: saved data is tied to them. Web and mail links open outside through `externalLinks.ts`. Nothing publishes or updates by itself. Electron needs a display, and signing needs Apple credentials, so test packaging on a real machine.
