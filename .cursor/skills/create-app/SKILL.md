---
name: create-app
description: Add a new application to oskido. Use when building a new app, creating app components, or registering an app on the desktop.
---

# Create an app

Follow the numbered list under "Adding an app" in [AGENTS.md](../../../AGENTS.md), and copy from `src/apps/image-viewer/`, the smallest complete app:

| Part | Example |
|---|---|
| Name, icon, help texts | `metadata.ts` |
| Window and content | `components/ImageViewerAppComponent.tsx` |
| Menus | `components/ImageViewerMenuBar.tsx` |
| State and handlers | `hooks/useImageViewerLogic.ts` |
| Pure helpers, with tests | `utils/geometry.ts`, `tests/test-image-viewer.test.ts` |

Notes:

- `AppWindowShell` shows the menu bar only while the window is in front and unmounts everything when it closes.
- Pass `onNavigateNext` and `onNavigatePrevious` on to the window frame, or swiping between windows on phones stops at your app.
- Build menus with `AppMenuBarShell` and `AppMenuBarMenus`. The Help menu comes with the shell.
- `initialData` is how another part of the shell tells the app what to open. It is saved with the window, so keep it small and serializable.
- Do the translations last, when the texts are settled. See the `localize` skill.
- Finish by opening the app, reloading with its window open, and trying it at phone width and in dark mode.
