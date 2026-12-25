import { create } from "zustand";
import { applyLanguage } from "@/lib/i18n";
import {
  DEFAULT_LANGUAGE,
  persistLanguageSelection,
  resolveInitialLanguage,
  type SupportedLanguage,
} from "@/lib/languageConfig";

export type LanguageCode = SupportedLanguage;

interface LanguageState {
  current: LanguageCode;
  setLanguage: (language: LanguageCode) => Promise<void>;
  hydrate: () => void;
}

export const useLanguageStore = create<LanguageState>((set) => ({
  current: DEFAULT_LANGUAGE,
  setLanguage: async (language) => {
    set({ current: language });
    persistLanguageSelection(language);
    await applyLanguage(language);
  },
  /** Sync store with persisted language (i18n is initialized in main bootstrap). */
  hydrate: () => {
    set({ current: resolveInitialLanguage() });
  },
}));

