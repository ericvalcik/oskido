import { create } from "zustand";
import { useStoreShallow } from "./helpers";
import { persist } from "zustand/middleware";

/**
 * Audio settings store - manages volume controls and audio preferences.
 * Extracted from useAppStore to reduce complexity and improve separation of concerns.
 */

interface AudioSettingsState {
  masterVolume: number;
  uiVolume: number;
  uiSoundsEnabled: boolean;
  setMasterVolume: (v: number) => void;
  setUiVolume: (v: number) => void;
  setUiSoundsEnabled: (v: boolean) => void;
}

const STORE_VERSION = 1;

export const useAudioSettingsStore = create<AudioSettingsState>()(
  persist(
    (set) => ({
      masterVolume: 1,
      uiVolume: 1,
      uiSoundsEnabled: true,
      setMasterVolume: (v) => set({ masterVolume: v }),
      setUiVolume: (v) => set({ uiVolume: v }),
      setUiSoundsEnabled: (v) => set({ uiSoundsEnabled: v }),
    }),
    {
      name: "ryos:audio-settings",
      version: STORE_VERSION,
      partialize: (state) => ({
        masterVolume: state.masterVolume,
        uiVolume: state.uiVolume,
        uiSoundsEnabled: state.uiSoundsEnabled,
      }),
    }
  )
);

/**
 * Shallow-equality selector hook for this store. Co-located with the store
 * (rather than a central helpers barrel) so importing it doesn't pull other
 * stores into the bundle.
 */
export function useAudioSettingsStoreShallow<T>(
  selector: (state: ReturnType<typeof useAudioSettingsStore.getState>) => T
): T {
  return useStoreShallow(useAudioSettingsStore, selector);
}
