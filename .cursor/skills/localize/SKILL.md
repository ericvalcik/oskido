---
name: localize
description: Translate oskido's interface. Use when adding or changing user-facing text, or working with translation files.
---

# Localize

Texts are in `src/lib/locales/<language>/translation.json` for `en`, `de`, `es`, `fr`, `it`, `ja`, `ko`, `pt`, `ru` and `zh-TW`. English is the source and the fallback.

1. Find hardcoded text: `bun run i18n:extract --pattern <file name part>`
2. Use `t("apps.<id>.menu.open")` from `useTranslation()`. Outside React use `i18n.t` from `@/lib/i18n`.
3. Add the English text. App texts go under `apps.<id>` (`name`, `menu`, `help`, …), shared ones under `common`. Look in `common.menu` first: File, Edit, View, Close and the like are there.
4. `bun run i18n:sync:mark-todo` copies missing keys to the other languages, marked `[TODO]`.
5. Translate every `[TODO]`. Keep `{{variables}}`, and use the words Mac OS uses in that language, as the neighbouring texts do.
6. `grep -rn "\[TODO\]" src/lib/locales` must find nothing.

Remove a key from all 10 files when its last use goes. Names of products and people stay as they are.
