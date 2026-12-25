# ryOS → Client-Only Shell: Strip Plan

**Goal:** Reduce ryOS from a full web-OS (26 apps + backend + cloud + realtime) to a
**fully client-only desktop shell** that keeps the OS layer, **Finder**, **Control Panels**,
a new **Image Viewer**, and a reserved slot for **one future app**. No backend, no network,
single theme.

## End-state decisions

| Decision | Choice |
|---|---|
| Backend / network | **Fully local.** Delete `api/`, all server scripts, deploy config, and every client feature needing a server (auth, cloud sync, AI, chat rooms, IRC, Pusher, Redis, Telegram, presence, AirDrop). Persist to IndexedDB/localStorage only. |
| Finder + file system | **Keep** (core OS). Must run fully local after sync removal. |
| Image preview | **New minimal Image Viewer app** (open / zoom / pan). Remove Paint. |
| Themes | **macOS Aqua (`macosx`) only.** Remove `system7`, `xp`, `win98`. |
| Control Panels | **Keep, trimmed** — it's the system-settings surface (wallpaper / volume / screensaver). *(Decision point — say the word if you'd rather drop it.)* |
| Future app | No stub needed now. The registry is the single insertion point; add it when built. |

**Apps kept:** `finder`, `control-panels`, `image-viewer` (new).
**Apps removed (24):** soundboard, internet-explorer, chats, textedit, paint, photo-booth,
minesweeper, videos, tv, ipod, karaoke, synth, terminal, applet-viewer, admin, stickies,
infinite-mac, pc, winamp, calendar, contacts, dashboard, maps, books.

---

## What we KEEP (the shell / OS core)

- **Window management:** `src/apps/base/` (AppManager, app-manager/, types, instanceMountPolicy, appRouteRegistry — trimmed), `src/components/layout/window-frame/`
- **Chrome:** `src/components/layout/menu-bar/`, `MenuBar.tsx`, `AppleMenu.tsx` (trimmed), `AppMenu.tsx`, `dock/`, `Dock.tsx`, `desktop/`, `Desktop.tsx`, `spotlight-search/`, `ExposeView.tsx`, `AppSwitcher.tsx`
- **Boot / dialogs / errors / screensavers / ui primitives / shared**
- **Registry:** `src/config/appRegistry.tsx`, `appRegistryData.ts`, `appIds.ts`, `lazyAppComponent.tsx` (trimmed to kept apps)
- **Core stores:** `useAppStore`, `useThemeStore`, `useDisplaySettingsStore`, `useDockStore`, `useSpotlightStore`, `useUndoRedoStore`, `useFilesStore`, `useFinderStore`, plus a **local-only `useCloudSyncStore` stub** (see coupling note)
- **Core hooks/utils/lib/types/styles/themes (Aqua only)**, `main.tsx`, `App.tsx` (trimmed), `index.css`
- **Finder:** `src/apps/finder/` (whole)
- **Control Panels:** `src/apps/control-panels/` (trimmed to wallpaper/volume/screensaver; drop appearance/theme switching)

---

## Phased execution

### Phase 0 — Safety ✅ DONE
- [x] `git checkout -b strip/client-only`
- [x] Confirm baseline builds: `bun run build` — **green** (`✓ built in 19.5s`). Baseline recorded: `public/` = **289 MB**, `dist/` = 308 MB, main `index.js` = 1,298 kB (gzip 443 kB), 215 PWA precache entries.
  - *Note:* `node_modules` was absent — ran `bun install` first (1632 pkgs). Local `bun` is **1.0.30** vs `packageManager: bun@1.3.5`; Phase 5's lockfile refresh should ideally run on 1.3.5.

### Phase 1 — Delete the backend (no code dependents in client) ✅ DONE
- [x] `rm -rf api/` (199 files)
- [x] Delete server/deploy config: `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.vercelignore`, `vercel.json`, `middleware.ts`
- [x] Delete server scripts: `scripts/api-standalone-server.ts`, `dev-with-api.ts`, `seed-dev-users.ts`, `redis-key-migration.ts`, `setup-telegram-webhook.ts`
- [x] Delete Electron realtime: `electron/chat-notifications.ts`; removed its wiring in `electron/main.ts` (import + `registerChatNotificationIpcHandlers` block) and `electron/preload.ts` (5 chat-notification methods). *Kept* the generic `showNotification`/`onOpenChatRoomFromNotification` path (still served by `main.ts`) — that gets cleaned with the renderer in Phase 2.
- [x] `package.json` scripts: `dev` → `bun run dev:vite`; dropped `dev:api`/`api:start`/`start`/`seed:dev`/`telegram:webhook`/`test:api`/`test:api-validation`/`test:new-api`/`i18n:translate`/`i18n:translate:dry-run`.

> **Phase 1 result:** rebuild **green** (`✓ built in 18.2s`, identical 215 precache entries) — confirms zero `src/` client code depended on the backend. Dev server boots (`bun run dev` → HTTP 200; backend-dependent features will log fetch/parse errors until Phase 2). Working diff: **199 deletions + 3 modified** (`electron/main.ts`, `electron/preload.ts`, `package.json`); `bun.lockb` restored (deps unchanged — only scripts edited). Local commit `c164ff5ef`.
>
> **Deferred (intentional):**
> - `scripts/api-route-manifest.ts` is now orphaned (not in the delete list) — remove during Phase 5/7 cleanup.
> - The `test:admin` / `test:song` / `test:chat-*` / `test:sync-*` / `test:pusher-*` / `test:realtime-*` scripts (and the big `test:unit` list) still reference api/chat tests that import deleted code → cleaned in **Phase 7** along with the test files.
> - `.github/workflows/*` referencing `start` / `seed:dev` / `vercel.json` not yet audited — review before the final merge.

### Phase 2 — De-network the client + remove the 24 apps  *(merged: old Phases 2 & 3)* ✅ DONE

> **Why merged:** deleting `src/api` / `src/sync` / `useChatsStore` / `pusherClient` while the 24 apps still import them leaves dangling imports → a red build. Removing the networked code **and** the apps that depend on it in the same phase lets the build return to green by the end of the phase. Land it as a few consecutive commits on `strip/client-only`; a mid-phase commit may not compile (fine on this branch), but **the phase must end on a green `bun run build`**.
>
> **Verified importer counts (post-Phase-1):**
> | module | total importers | in removed apps | in **kept shell** |
> |---|---|---|---|
> | `@/api` | 35 | 11 | **24** |
> | `useChatsStore` | 36 | 17 | **19** |
> | `pusherClient` | 13 | 1 | **12** |
> | `@/sync` | 4 | 0 | 4 |

**2a — Delete networked feature code**
- [x] `src/sync/` (engine, transport, state, blobs, codecs) — cloud sync
- [x] `src/services/chat/` (ChatRealtimeService — Pusher)
- [x] `src/api/` client callers (auth, rooms, listen, songs, admin, telegram, irc, core)
- [x] `src/lib/pusherClient.ts` (+ any presence/realtime lib)
- [x] Networked stores: `useChatsStore`, `useListenSessionStore`, `useAirDropStore`
- [x] Networked hooks: `useListenSync`, `useGlobalPresence`, `useRealtimeConnectionStatus`, `useAutoCloudSync`, `useDeferredAutoCloudSync`, `useBackgroundChatNotifications`
- [x] Doomed auth/account hooks: `useAuth`, `useRecoveryEmail`, `useTelegramLink`, `useAccountJoinDate`, `useIsRyoAdmin`
- [x] Doomed listen/lyrics UI + hooks: `src/components/listen/*`, `useNowPlayingLyrics`, `useLyrics`
- [x] Doomed dialogs: `ResetPasswordDialog`, `RecoveryEmailDialog`, `TelegramLinkDialog`, `DeleteAccountDialog`
- [x] Doomed utils: `src/utils/openChatRoomFromNotification.ts`, song metadata/cover-color utils (`songMetadataCache`, `useSaveSongCoverColor`)

**2b — Remove the 24 apps + their stores**
- [x] `rm -rf` each removed app dir under `src/apps/` (keep `finder`, `control-panels`, `base`; add `image-viewer` in Phase 4).
- [x] Delete their stores in `src/stores/`: useSoundboardStore, useInternetExplorerStore, useTextEditStore, usePaintStore, usePhotoBoothStore, useVideoStore, useTvStore, useIpodStore (+ ipod* helpers + playbackTime), useKaraokeStore, useSynthStore, useTerminalStore, useAppletStore, useAdminDashboardStore, useStickiesStore, useInfiniteMacStore, useInfinitePcStore/usePcStore, useCalendarStore, useContactsStore, useDashboardStore, useMapsStore, useBooksStore, useMediaLibraryStore, useWeatherStore, useWeatherSimulationStore — confirm none referenced by kept code before deleting. (`useAudioSettingsStore` stays: the Sound pane and `useSound` use it.)
- [x] Delete app-only hooks/utils (chat-notification utils, lyrics hooks, terminal commands, etc.).

**2c — Edit kept-shell touchpoints (must stop calling the network)**
- [x] `src/App.tsx` — remove `<AirDropListener/>`, `<DeferredAutoCloudSync/>`, `useBackgroundChatNotifications()`. Keep `WallpaperAccentRunner` (local).
- [x] `src/components/AirDropListener.tsx` — delete.
- [x] `src/components/layout/menu-bar/CloudSyncIndicator.tsx` — delete + remove from menu bar. Keep `OfflineIndicator` (`navigator.onLine`) or stub.
- [x] `src/components/layout/AppleMenu.tsx` — remove login / account / logout items + `useAuth` usage.
- [x] **Control Panels (KEPT):** strip the account / auth / cloud-sync panes — `AccountsPaneContent`, `SecurityPaneContent`, `SystemTabContent`, `AccountProfileHeader`, `ControlPanelsDialogs`, `ControlPanelsMacPaneRenderer`, `useControlPanelsLogic`. Keep wallpaper/volume/screensaver. (Theme/appearance tab handled in Phase 3.)
- [x] **Finder (KEPT):** remove AirDrop integration — delete `components/AirDropView.tsx` and the `useChatsStore`/`useAirDropStore` usage in `hooks/useFinderLogic.ts`. `hooks/useFileSystem.ts` **subscribes** to `useCloudSyncStore` → keep it working via the stub (2d).
- [x] **Electron leftover from Phase 1:** remove the generic chat-notification path that was kept — `onOpenChatRoomFromNotification` in `electron/preload.ts` + the `chatRoomId` branch of the `show-notification` handler in `electron/main.ts` (renderer caller is now gone).

**2d — Cloud-sync stub (do NOT hard-delete `useCloudSyncStore`)**
- [x] Replace `src/stores/useCloudSyncStore.ts` with a tiny **local-only zustand store**. `useFilesStore` / `useDisplaySettingsStore` track deletion markers through it *locally* (not just cloud), and Finder `useFileSystem` **subscribes** to it — so it must stay a real subscribable store.
- [x] **Required surface (verified kept consumers):** `markDeletedKeys`, `clearDeletedKeys`, `subscribe`, `getState`, and the `deletionMarkers` state field. Drop remote/auto-sync fields (`autoSyncEnabled`, `applyServerAutoSyncPreference`, `setLastError`, …).

**2e — Trim central enumerations (edit, don't delete)**
- [x] `src/config/appRegistry.tsx` — remove lazy imports, metadata imports, and registry entries for removed apps. `getNonFinderApps()` then auto-shrinks (it drives Spotlight, Dock “Applications”, About dialog, Finder `/Applications`).
- [x] `src/config/appRegistryData.ts` — trim `appIds`, `appNames`, `getAppBasicInfoList()`.
- [x] `src/apps/base/types.ts` — trim `BaseApp.id` union + per-app `*InitialData` types + `AnyApp`/`AnyInitialData`.
- [x] `src/apps/base/appRouteRegistry.ts` — remove per-app route handlers (ipod, karaoke, videos, internet-explorer, applet-viewer, listen). Keep generic `/<appId>` launch.
- [x] `src/utils/i18n.ts` — trim `AppId` union + per-app `helpKeys`.
- [x] `src/stores/useDockStore.ts` — fix `DEFAULT_PINNED_ITEMS` (currently pins removed apps like chats/internet-explorer/dashboard/karaoke).
- [x] `src/components/layout/desktop/desktopConstants.ts` — fix `DEFAULT_SHORTCUT_ORDER`.
- [x] `src/workers/spotlightSearch.*` — verify no per-app hardcoding.
- [x] i18n: in each `src/lib/locales/{de,en,es,fr,it,ja,ko,pt,ru,zh-TW}/translation.json` delete `apps.<removed-app>.*` namespaces.

> **⚠️ Coupling — keep a local `useCloudSyncStore` stub.** `useFilesStore` calls
> `useCloudSyncStore.getState().clearDeletedKeys("fileMetadataPaths", …)` in several places
> (local deletion-marker tracking, *not* only cloud). Replace it with a tiny local store that
> keeps the deletion-marker methods as no-ops/local-only and strips its remote-sync fields. Do
> **not** hard-delete it without this stub or Finder deletes break. (Surface spec in 2d.)

> **⚠️ `BaseApp.id` + `AppId` are types used widely** — they must be trimmed in lockstep with
> `appIds`/registry or the TS build fails (most likely error source). Do registry + types + i18n
> `AppId` together.

> **Auth:** Fully local app has no accounts. After removing chats/auth, grep for any kept code
> reading a logged-in username (desktop labels, analytics) and default it locally.

### Phase 3 — Single theme (macOS Aqua)  *(was Phase 4)*
Staged to de-risk a large refactor:
- [x] **Lock the theme:** `src/themes/types.ts` `OsThemeId` → `"macosx"`; remove `system7`/`xp`/`win98` registrations in `src/themes/index.ts`; delete `src/themes/{system7,xp,win98}.ts`.
- [x] Remove theme-switching UI (Control Panels appearance/theme tab) and `useThemeStore.ensureLegacyCss()` (xp.css loader).
- [x] Delete Windows-only chrome: `WindowsTaskbar.tsx`, `StartMenu.tsx`; System-7-only chrome bits.
- [x] Delete `public/css/xp-custom.css` + `98-custom.css`; remove `xp.css` dep.
- [x] `tailwind.config.js` — drop the `os-theme-{system7,xp,win98}` variant generation; keep Aqua.
- [x] *(Optional, follow-up)* progressively simplify the hundreds of `isWindowsTheme`/`getOsPlatform`/`isSystem7Theme` branches in shell components — they harmlessly take the Aqua path until cleaned. Do **not** block the strip on this.

### Phase 4 — New Image Viewer app  *(was Phase 5)*
- [x] Create `src/apps/image-viewer/` (component + metadata; it needed no store).
- [x] Register: add to `appRegistry.tsx`, `appRegistryData.ts` (`appIds`/`appNames`), `BaseApp.id` union, lazy component.
- [x] Wire Finder “open image” → launch Image Viewer (check `finder/hooks/useFinderLogic.ts` file-type → app mapping; Paint was the old image handler).
- [x] App icon (an existing Aqua icon) and `apps.image-viewer.*` i18n keys.

### Phase 5 — Dependencies + build config  *(was Phase 6)*
Remove from `package.json` (no longer reachable):
- [x] Backend/realtime: `pusher`, `pusher-js`, `@upstash/redis`, `ioredis`, `@vercel/blob`, `@vercel/functions`, `@vercel/node`, `formidable`, `bcryptjs`, `jose`, `irc-framework`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@cursor/sdk`
- [x] AI: `ai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/react`, `openai`
- [x] App-specific: `webamp`, `three`, `@types/three`, `tone`, `audio-buffer-utils`, `wavesurfer.js`, `epubjs`, `react-player`, all `@tiptap/*`, `streamdown`, `@streamdown/code`, `react-markdown`, `remark-gfm`, `yahoo-finance2`, `@paper-design/shaders-react` *(`qrcode.react` stays: the Share App dialog uses it. The AI scripts for docs, changelog and translations went with `ai` and `@ai-sdk/google`.)*
- [x] CJK/text (chats/karaoke/textedit only): `opencc-js`, `pinyin-pro`, `wanakana`, `hangul-romanization`, `leo-profanity`, `pako`, `dompurify` — *grep-confirm zero kept-code imports first.*
- [x] `xp.css` (Phase 3)
- [x] Orphaned script: `scripts/api-route-manifest.ts` (left from Phase 1).
- [x] **Keep:** react, react-dom, zustand, clsx, tailwind-merge, uuid, all used `@radix-ui/*`, `@phosphor-icons/react`, tailwind stack, `sonner`, `motion` (window animations — keep), i18next stack, `ios-vibrator-pro-max`, standard `electron` 42 (no castlabs/VMP, no updater), vite + `vite-plugin-pwa`, eslint/ts/sharp/playwright (dev).
- [x] `vite.config.ts` — prune `manualChunks` and `optimizeDeps` entries for removed deps; remove `/api` dev proxy; prune per-app workbox route caching.
- [x] `bun install` to refresh lockfile; `bun run build` to confirm tree-shake.

### Phase 6 — Prune `public/` (289 MB → a few MB)  *(was Phase 7)*
- [x] `public/wallpapers/videos/` (**71M**) — removed, together with video wallpaper support.
- [x] `public/wallpapers/photos/` (**88M**) — keep only the Aqua set; drop the rest. Update `manifest.json` + `placeholders.json` + regen thumbs.
- [x] `public/assets/` (**98M**) — emulator/game payloads (Infinite Mac/PC, v86, DOS) — removed; only the button images, brushed metal and the two default pictures stay.
- [x] `public/v86/` (2.4M), `public/skins/` (1.2M, Winamp), `public/user-pictures/` (4.4M, chat/contacts) — remove.
- [x] `public/icons/{system7,xp,win98}/` — remove (Aqua + default only).
- [x] `public/data/` — remove `soundboards.json`, `all-sounds.json`, `ipod-videos.json`, `applets.json`; **keep** `filesystem.json`.
- [x] `public/docs/` — removed entirely (`bun run generate:docs` would write it again; Phase 7 decides about `docs/` and that script).
- [x] `public/embed/` — remove (infinite-mac etc.).
- [x] Unused icons, sounds, fonts, `patterns/`, `emoji/`, `brands/`, `css/` — removed.
- [x] `filesystem.json` without Music, Videos, Sites, Applets and Books; files store v16 drops those folders from saved data unless they hold the visitor's own files.

### Phase 7 — Verify and clean up  *(was Phase 8)*
- [x] `bun run lint` — no errors or warnings.
- [x] `bun run build`, type check of the app and `electron/`.
- [x] Smoke test of the built app in headless Chrome: boot, desktop, Finder, Control Panels, Image Viewer, Spotlight, Dock, Expose, offline. No outside requests.
- [x] Tests: removed those for deleted features, rewrote those for kept behaviour, added new ones. `bun run test` runs the whole suite.
- [x] `.github/workflows/`: `build-and-deploy.yml` removed, `check.yml` added, `build-electron.yml` runs only by hand and publishes nothing.
- [x] Docs, `.cursor` skills, README and AGENTS rewritten for oskido.
- [x] "ryOS" in the interface changed to oskido in all languages; the credit to ryOS stays.
- [x] Dead code, translation keys, CSS and fonts removed. The local `useCloudSyncStore` stub from 2d went too: nothing read its deletion markers any more.

---

## Risk / coupling callouts (read before starting)
1. **`useCloudSyncStore` is not purely cloud** — `useFilesStore` uses its deletion markers locally, and Finder `useFileSystem` subscribes to it. Stub, don't delete. *(Phase 2d)*
2. **`getNonFinderApps()` is the single fan-out** for Spotlight / Dock Applications / About / Finder `/Applications` — trimming the registry shrinks all of them automatically; no per-call edits needed.
3. **`BaseApp.id` union + `AppId`** are used widely as *types*; they must be trimmed in lockstep with `appIds` or TS build fails — this is the most likely source of build errors. Do registry + types + i18n `AppId` together. *(Phase 2e)*
4. **Dock pins + desktop shortcuts** hardcode removed app IDs — fix `DEFAULT_PINNED_ITEMS` / `DEFAULT_SHORTCUT_ORDER` or the dock/desktop render dangling icons.
5. **Theme branch cleanup is large** — lock the theme + delete other-theme assets/chrome first (high value, low risk); leave dead `isWindowsTheme` branches for a follow-up pass.
6. **Boot is safe** — `App.tsx` boot only touches local `useFilesStore.syncRootDirectoriesFromDefaults()` (IndexedDB), no network.

## Commit strategy
All work lands on **`strip/client-only` as consecutive commits — no intermediate PRs.** A single PR into `main` opens only when the whole plan is done.
- Phase 1 ✅ committed locally (`c164ff5ef`, not pushed).
- Aim for each **phase** to end on a green `bun run build`. Within the big merged Phase 2, a mid-phase commit may not compile — that's acceptable on this branch as long as the phase ends green.
- One commit per phase (or a few logical commits within a phase) keeps history readable for the eventual single PR review.
- Before opening the final PR: run `bun run lint` + `bun run build`, do the Phase 7 smoke test, and audit `.github/workflows/*`.
