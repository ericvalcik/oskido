---
name: ui-styling
description: Style oskido's interface in the macOS Aqua look. Use when creating UI components or changing colors, fonts, dark mode or window chrome.
---

# UI styling

There is one theme, macOS Aqua, in light and dark and with two materials, classic and glass. CSS is in `src/styles/themes/`:

| File | Holds |
|---|---|
| `tokens.css` | all `--os-*` variables |
| `aqua.css` | buttons, scrollbars, menus, title bars |
| `dark-aqua.css` | dark values and overrides, under `[data-os-color-scheme="dark"]` |
| `aqua-glass.css` | overrides for `[data-os-aqua-material="glass"]` |
| `control-panels-mac.css` | the Control Panels window |

- Start from the primitives in `src/components/ui/` and the shared parts in `src/components/shared/`.
- Use the token classes, which follow dark mode and the accent color by themselves: `bg-os-window-bg`, `text-os-text-primary`, `border-os-window`, `bg-os-selection-bg`, `text-os-link`, `font-os-ui`, `rounded-os`, `shadow-os-window`.
- Read `useThemeFlags()` only when the markup itself differs between light and dark or the materials.
- Merge conditional classes with `cn()` from `@/lib/utils`.
- Icons go through `ThemedIcon`, which finds them in the icon manifest.
- Check every change in light, dark and glass, at desktop and phone width.
