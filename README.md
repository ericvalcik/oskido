# oskido

A small desktop that runs in the browser and looks like Mac OS X. Everything stays on your device: no account, no server, no network requests beyond loading the page itself.

oskido is a trimmed-down fork of **[ryOS](https://github.com/ryokun6/ryos)** by [Ryo Lu](https://ryo.lu), who designed and built the original. See [Credits](#credits-and-license).

## What's in it

- **Finder** with a file system stored in the browser: browse, rename, move, duplicate, import, trash
- **Image Viewer**: open, zoom and pan pictures
- **Control Panels**: appearance, wallpaper, screen saver, language, displays, sound, backup and restore
- **The shell**: windows, menu bar, Dock, Spotlight, Exposé, app switcher
- macOS Aqua look in light and dark, 10 languages, works offline after the first visit
- A desktop app for macOS and Windows (Electron)

## Getting started

You need [Bun](https://bun.sh) 1.4 or newer, and Node.js 22 or newer for Vite.

```bash
bun install
bun run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `bun run dev` | Dev server |
| `bun run build` | Type check and build to `dist/` |
| `bun run preview` | Serve the build |
| `bun run test` | All tests (not plain `bun test`: the files must run isolated) |
| `bun run lint` | ESLint |
| `bun run electron:typecheck` | Type check `electron/` |
| `bun run electron:dev` | Desktop app against the running dev server |
| `bun run electron:build` | Desktop installers in `release/` |

`dist/` is a static site. Host it anywhere that serves `index.html` for unknown paths.

## Desktop app

`bun run electron:build:mac` and `electron:build:windows` build installers and never publish them. macOS builds are signed and notarized only when the Apple credentials listed in `scripts/electron-apple-env.ts` are in `.env.local`; otherwise they are unsigned. The **Build Electron** workflow builds them on GitHub when you start it by hand; its Mac job needs the Apple credentials as repository secrets.

## Contributing to the code

[AGENTS.md](AGENTS.md) describes the structure and conventions, and how to add an app.

## Credits and license

The original ryOS is © Ryo Lu and its contributors. oskido keeps its shell, Finder, Control Panels and artwork, and removes the other apps, the themes other than Aqua, and everything that needed a server.

[AGPL-3.0](LICENSE), the same license as ryOS. If you run a modified version for others, the license asks you to offer them its source.
