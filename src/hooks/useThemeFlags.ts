import { useThemeStore } from "@/stores/useThemeStore";

/** Appearance settings that change how the Aqua chrome renders. */
export function useThemeFlags() {
  const isDarkMode = useThemeStore((state) => state.isDark);
  const darkModePreference = useThemeStore((state) => state.darkModePreference);
  const accent = useThemeStore((state) => state.accent);
  const aquaMaterial = useThemeStore((state) => state.aquaMaterial);

  return {
    isDarkMode,
    darkModePreference,
    accent,
    aquaMaterial,
    isAquaGlass: aquaMaterial === "glass",
  };
}
