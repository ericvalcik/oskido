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

### Phase 2 — De-network the client + remove the 24 apps  *(merged: old Phases 2 & 3)*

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
- [ ] `src/sync/` (engine, transport, state, blobs, codecs) — cloud sync
- [ ] `src/services/chat/` (ChatRealtimeService — Pusher)
- [ ] `src/api/` client callers (auth, rooms, listen, songs, admin, telegram, irc, core)
- [ ] `src/lib/pusherClient.ts` (+ any presence/realtime lib)
- [ ] Networked stores: `useChatsStore`, `useListenSessionStore`, `useAirDropStore`
- [ ] Networked hooks: `useListenSync`, `useGlobalPresence`, `useRealtimeConnectionStatus`, `useAutoCloudSync`, `useDeferredAutoCloudSync`, `useBackgroundChatNotifications`
- [ ] Doomed auth/account hooks: `useAuth`, `useRecoveryEmail`, `useTelegramLink`, `useAccountJoinDate`, `useIsRyoAdmin`
- [ ] Doomed listen/lyrics UI + hooks: `src/components/listen/*`, `useNowPlayingLyrics`, `useLyrics`
- [ ] Doomed dialogs: `ResetPasswordDialog`, `RecoveryEmailDialog`, `TelegramLinkDialog`, `DeleteAccountDialog`
- [ ] Doomed utils: `src/utils/openChatRoomFromNotification.ts`, song metadata/cover-color utils (`songMetadataCache`, `useSaveSongCoverColor`)

**2b — Remove the 24 apps + their stores**
- [ ] `rm -rf` each removed app dir under `src/apps/` (keep `finder`, `control-panels`, `base`; add `image-viewer` in Phase 4).
- [ ] Delete their stores in `src/stores/`: useSoundboardStore, useInternetExplorerStore, useTextEditStore, usePaintStore, usePhotoBoothStore, useVideoStore, useTvStore, useIpodStore (+ ipod* helpers + playbackTime), useKaraokeStore, useSynthStore, useTerminalStore, useAppletStore, useAdminDashboardStore, useStickiesStore, useInfiniteMacStore, useInfinitePcStore/usePcStore, useCalendarStore, useContactsStore, useDashboardStore, useMapsStore, useBooksStore, useMediaLibraryStore, useWeatherStore, useWeatherSimulationStore, useAudioSettingsStore — confirm none referenced by kept code before deleting.
- [ ] Delete app-only hooks/utils (chat-notification utils, lyrics hooks, terminal commands, etc.).

**2c — Edit kept-shell touchpoints (must stop calling the network)**
- [ ] `src/App.tsx` — remove `<AirDropListener/>`, `<DeferredAutoCloudSync/>`, `useBackgroundChatNotifications()`. Keep `WallpaperAccentRunner` (local).
- [ ] `src/components/AirDropListener.tsx` — delete.
- [ ] `src/components/layout/menu-bar/CloudSyncIndicator.tsx` — delete + remove from menu bar. Keep `OfflineIndicator` (`navigator.onLine`) or stub.
- [ ] `src/components/layout/AppleMenu.tsx` — remove login / account / logout items + `useAuth` usage.
- [ ] **Control Panels (KEPT):** strip the account / auth / cloud-sync panes — `AccountsPaneContent`, `SecurityPaneContent`, `SystemTabContent`, `AccountProfileHeader`, `ControlPanelsDialogs`, `ControlPanelsMacPaneRenderer`, `useControlPanelsLogic`. Keep wallpaper/volume/screensaver. (Theme/appearance tab handled in Phase 3.)
- [ ] **Finder (KEPT):** remove AirDrop integration — delete `components/AirDropView.tsx` and the `useChatsStore`/`useAirDropStore` usage in `hooks/useFinderLogic.ts`. `hooks/useFileSystem.ts` **subscribes** to `useCloudSyncStore` → keep it working via the stub (2d).
- [ ] **Electron leftover from Phase 1:** remove the generic chat-notification path that was kept — `onOpenChatRoomFromNotification` in `electron/preload.ts` + the `chatRoomId` branch of the `show-notification` handler in `electron/main.ts` (renderer caller is now gone).

**2d — Cloud-sync stub (do NOT hard-delete `useCloudSyncStore`)**
- [ ] Replace `src/stores/useCloudSyncStore.ts` with a tiny **local-only zustand store**. `useFilesStore` / `useDisplaySettingsStore` track deletion markers through it *locally* (not just cloud), and Finder `useFileSystem` **subscribes** to it — so it must stay a real subscribable store.
- [ ] **Required surface (verified kept consumers):** `markDeletedKeys`, `clearDeletedKeys`, `subscribe`, `getState`, and the `deletionMarkers` state field. Drop remote/auto-sync fields (`autoSyncEnabled`, `applyServerAutoSyncPreference`, `setLastError`, …).

**2e — Trim central enumerations (edit, don't delete)**
- [ ] `src/config/appRegistry.tsx` — remove lazy imports, metadata imports, and registry entries for removed apps. `getNonFinderApps()` then auto-shrinks (it drives Spotlight, Dock “Applications”, About dialog, Finder `/Applications`).
- [ ] `src/config/appRegistryData.ts` — trim `appIds`, `appNames`, `getAppBasicInfoList()`.
- [ ] `src/apps/base/types.ts` — trim `BaseApp.id` union + per-app `*InitialData` types + `AnyApp`/`AnyInitialData`.
- [ ] `src/apps/base/appRouteRegistry.ts` — remove per-app route handlers (ipod, karaoke, videos, internet-explorer, applet-viewer, listen). Keep generic `/<appId>` launch.
- [ ] `src/utils/i18n.ts` — trim `AppId` union + per-app `helpKeys`.
- [ ] `src/stores/useDockStore.ts` — fix `DEFAULT_PINNED_ITEMS` (currently pins removed apps like chats/internet-explorer/dashboard/karaoke).
- [ ] `src/components/layout/desktop/desktopConstants.ts` — fix `DEFAULT_SHORTCUT_ORDER`.
- [ ] `src/workers/spotlightSearch.*` — verify no per-app hardcoding.
- [ ] i18n: in each `src/lib/locales/{de,en,es,fr,it,ja,ko,pt,ru,zh-TW}/translation.json` delete `apps.<removed-app>.*` namespaces.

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
- [ ] **Lock the theme:** `src/themes/types.ts` `OsThemeId` → `"macosx"`; remove `system7`/`xp`/`win98` registrations in `src/themes/index.ts`; delete `src/themes/{system7,xp,win98}.ts`.
- [ ] Remove theme-switching UI (Control Panels appearance/theme tab) and `useThemeStore.ensureLegacyCss()` (xp.css loader).
- [ ] Delete Windows-only chrome: `WindowsTaskbar.tsx`, `StartMenu.tsx`; System-7-only chrome bits.
- [ ] Delete `public/css/xp-custom.css` + `98-custom.css`; remove `xp.css` dep.
- [ ] `tailwind.config.js` — drop the `os-theme-{system7,xp,win98}` variant generation; keep Aqua.
- [ ] *(Optional, follow-up)* progressively simplify the hundreds of `isWindowsTheme`/`getOsPlatform`/`isSystem7Theme` branches in shell components — they harmlessly take the Aqua path until cleaned. Do **not** block the strip on this.

### Phase 4 — New Image Viewer app  *(was Phase 5)*
- [ ] Create `src/apps/image-viewer/` (component + metadata + optional `useImageViewerStore`).
- [ ] Register: add to `appRegistry.tsx`, `appRegistryData.ts` (`appIds`/`appNames`), `BaseApp.id` union, lazy component.
- [ ] Wire Finder “open image” → launch Image Viewer (check `finder/hooks/useFinderLogic.ts` file-type → app mapping; Paint was the old image handler).
- [ ] Add icon `public/icons/<theme>/image-viewer.png` and `apps.image-viewer.*` i18n keys.

### Phase 5 — Dependencies + build config  *(was Phase 6)*
Remove from `package.json` (no longer reachable):
- [ ] Backend/realtime: `pusher`, `pusher-js`, `@upstash/redis`, `ioredis`, `@vercel/blob`, `@vercel/functions`, `@vercel/node`, `formidable`, `bcryptjs`, `jose`, `irc-framework`, `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@cursor/sdk`
- [ ] AI: `ai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/react`, `openai`
- [ ] App-specific: `webamp`, `three`, `@types/three`, `tone`, `audio-buffer-utils`, `wavesurfer.js`, `epubjs`, `react-player`, all `@tiptap/*`, `streamdown`, `@streamdown/code`, `react-markdown`, `remark-gfm`, `qrcode.react`, `yahoo-finance2`, `@paper-design/shaders-react`
- [ ] CJK/text (chats/karaoke/textedit only): `opencc-js`, `pinyin-pro`, `wanakana`, `hangul-romanization`, `leo-profanity`, `pako`, `dompurify` — *grep-confirm zero kept-code imports first.*
- [ ] `xp.css` (Phase 3)
- [ ] Orphaned script: `scripts/api-route-manifest.ts` (left from Phase 1).
- [ ] **Keep:** react, react-dom, zustand, clsx, tailwind-merge, uuid, all used `@radix-ui/*`, `@phosphor-icons/react`, tailwind stack, `sonner`, `zod`, `motion` (window animations — keep), i18next stack, `ios-vibrator-pro-max`, electron + `electron-updater`, vite + `vite-plugin-pwa`, eslint/ts/sharp/playwright (dev).
- [ ] `vite.config.ts` — prune `manualChunks` and `optimizeDeps` entries for removed deps; remove `/api` dev proxy; prune per-app workbox route caching.
- [ ] `bun install` to refresh lockfile; `bun run build` to confirm tree-shake.

### Phase 6 — Prune `public/` (289 MB → a few MB)  *(was Phase 7)*
- [ ] `public/wallpapers/videos/` (**71M**) — remove (or keep 1–2 small Aqua loops).
- [ ] `public/wallpapers/photos/` (**88M**) — keep only the Aqua set; drop the rest. Update `manifest.json` + `placeholders.json` + regen thumbs.
- [ ] `public/assets/` (**98M**) — emulator/game payloads (Infinite Mac/PC, v86, DOS) — remove all.
- [ ] `public/v86/` (2.4M), `public/skins/` (1.2M, Winamp), `public/user-pictures/` (4.4M, chat/contacts) — remove.
- [ ] `public/icons/{system7,xp,win98}/` — remove (Aqua + default only).
- [ ] `public/data/` — remove `soundboards.json`, `all-sounds.json`, `ipod-videos.json`, `applets.json`; **keep** `filesystem.json`.
- [ ] `public/docs/` — remove per-removed-app HTML.
- [ ] `public/embed/` — remove (infinite-mac etc.).

### Phase 7 — Verify  *(was Phase 8)*
- [ ] `bun run lint` (compare against pre-existing warnings).
- [ ] `bun run build` — must compile; watch for dangling `AppId`/registry references.
- [ ] Smoke test: boot, desktop, Finder (open/move/delete a file — exercises the deletion-marker stub), Control Panels (wallpaper/volume/screensaver), Image Viewer, Spotlight, Dock, Expose — all with **DevTools Network tab empty** (no calls to a backend).
- [ ] Delete now-irrelevant tests in `tests/` (all `test-*` for api/chat/sync/pusher/ipod/song/realtime/auth…) and their `package.json` `test:*` script entries; keep only shell/file-system relevant ones.
- [ ] Audit `.github/workflows/*` for refs to `start` / `seed:dev` / `vercel.json` (flagged in Phase 1).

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
