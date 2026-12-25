import { useCallback, useEffect, useRef } from "react";
import { useAudioSettingsStore } from "@/stores/useAudioSettingsStore";
import {
  getAudioContext,
  isAudioSupported,
  resumeAudioContext,
} from "@/lib/audioContext";
import { abortableFetch } from "@/utils/abortableFetch";

// Mobile detection for performance tuning
const isMobileDevice =
  typeof navigator !== "undefined" &&
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );

// Mobile Safari handles 8-16 concurrent sources efficiently, desktop can handle more
const MAX_CONCURRENT_SOURCES = isMobileDevice ? 16 : 32;
// Limit cache size to prevent memory issues on mobile
const MAX_CACHE_SIZE = isMobileDevice ? 15 : 30;

// Global audio context and cache
const audioBufferCache = new Map<string, AudioBuffer>();
const activeSources = new Set<AudioBufferSourceNode>();
// Pending load deduplication - prevent duplicate fetches for the same sound
const pendingLoads = new Map<string, Promise<AudioBuffer>>();

// Track the AudioContext instance we last saw so we can invalidate caches if a
// new one is created by the shared helper.
let lastCtx: AudioContext | null = null;

// Preload a single sound and add it to cache
const preloadSound = async (soundPath: string): Promise<AudioBuffer> => {
  // If a new AudioContext was created (e.g., after the old one was closed by
  // iOS), invalidate the decoded buffer cache so that we don't feed AudioBuffers
  // that belong to a defunct context back into the pipeline.
  const currentCtx = getAudioContext();
  if (currentCtx !== lastCtx) {
    audioBufferCache.clear();
    pendingLoads.clear();
    lastCtx = currentCtx;
  }

  if (audioBufferCache.has(soundPath)) {
    return audioBufferCache.get(soundPath)!;
  }

  // Check if there's already a pending load for this sound
  if (pendingLoads.has(soundPath)) {
    return pendingLoads.get(soundPath)!;
  }

  // Create the load promise and store it
  const loadPromise = (async () => {
    try {
      const response = await abortableFetch(soundPath, {
        timeout: 15000,
        retry: { maxAttempts: 2, initialDelayMs: 500 },
      });
      const arrayBuffer = await response.arrayBuffer();
      const audioBuffer = await getAudioContext().decodeAudioData(arrayBuffer);
      // LRU-style eviction: remove oldest entry if cache is full
      if (audioBufferCache.size >= MAX_CACHE_SIZE) {
        const firstKey = audioBufferCache.keys().next().value;
        if (firstKey) audioBufferCache.delete(firstKey);
      }
      audioBufferCache.set(soundPath, audioBuffer);
      return audioBuffer;
    } catch (error) {
      console.error("Error loading sound:", error);
      throw error;
    } finally {
      // Remove from pending loads when done (success or failure)
      pendingLoads.delete(soundPath);
    }
  })();

  pendingLoads.set(soundPath, loadPromise);
  return loadPromise;
};

// Preload multiple sounds at once
const preloadSounds = async (sounds: string[]) => {
  await Promise.all(sounds.map(preloadSound));
};

export function useSound(soundPath: string, volume: number = 0.3) {
  const gainNodeRef = useRef<GainNode | null>(null);
  // Track active sources for this specific hook instance so we can stop them
  const instanceSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  // Reactively track global UI volume from audio settings store
  const uiVolume = useAudioSettingsStore((s) => s.uiVolume);
  const masterVolume = useAudioSettingsStore((s) => s.masterVolume);

  const isMountedRef = useRef(false);

  // Playing creates the gain node; unmounting stops this hook's sounds.
  useEffect(() => {
    const instanceSources = instanceSourcesRef.current;
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      gainNodeRef.current?.disconnect();
      gainNodeRef.current = null;
      instanceSources.forEach((source) => {
        try {
          source.stop();
          source.disconnect();
        } catch {
          // Source may have already ended
        }
      });
      instanceSources.clear();
    };
  }, []);

  // Separate effect to update gain value when volumes change (with ramping)
  useEffect(() => {
    if (gainNodeRef.current && gainNodeRef.current.context.state !== "closed") {
      const ctx = getAudioContext();
      const now = ctx.currentTime;
      const targetVolume = volume * uiVolume * masterVolume;
      // Use a short ramp to avoid clicks
      gainNodeRef.current.gain.setValueAtTime(gainNodeRef.current.gain.value, now);
      gainNodeRef.current.gain.linearRampToValueAtTime(targetVolume, now + 0.01);
    }
  }, [volume, uiVolume, masterVolume]);

  const play = useCallback(async () => {
    // Check if UI sounds are enabled via audio settings store
    if (!isAudioSupported || !useAudioSettingsStore.getState().uiSoundsEnabled) {
      return;
    }

    try {
      // Ensure audio context is running before playing
      await resumeAudioContext();

      const audioBuffer = await preloadSound(soundPath);
      if (!isMountedRef.current) return;
      // If the gain node belongs to a stale AudioContext (closed), recreate it
      if (
        !gainNodeRef.current ||
        gainNodeRef.current.context.state === "closed"
      ) {
        if (gainNodeRef.current) {
          try {
            gainNodeRef.current.disconnect();
          } catch {
            console.error("Error disconnecting gain node");
          }
        }
        gainNodeRef.current = getAudioContext().createGain();
        gainNodeRef.current.gain.value = volume * uiVolume * masterVolume;
        gainNodeRef.current.connect(getAudioContext().destination);
      }

      const source = getAudioContext().createBufferSource();
      source.buffer = audioBuffer;

      // Connect to (possibly re-created) gain node
      source.connect(gainNodeRef.current);

      // Set volume (apply global scaling) - use setValueAtTime to override any scheduled changes
      const targetVolume = volume * uiVolume * masterVolume;
      gainNodeRef.current.gain.setValueAtTime(targetVolume, getAudioContext().currentTime);

      // If too many concurrent sources are active, skip to avoid audio congestion
      if (activeSources.size > MAX_CONCURRENT_SOURCES) {
        console.debug("Skipping sound – too many concurrent sources");
        return;
      }

      // Play the sound
      source.start(0);

      // Add to active sources (global and instance)
      activeSources.add(source);
      instanceSourcesRef.current.add(source);

      // Clean up when done
      source.onended = () => {
        try {
          source.disconnect();
        } catch {
          // Source may have already been disconnected
        }
        activeSources.delete(source);
        instanceSourcesRef.current.delete(source);
      };
    } catch (error) {
      console.error("Error playing sound:", error);
      return;
    }
  }, [volume, soundPath, uiVolume, masterVolume]);

  // Stop all currently playing sounds from this hook instance
  const stop = useCallback(() => {
    // Add micro-fade before stop to avoid clicks
    if (gainNodeRef.current) {
      const ctx = getAudioContext();
      const now = ctx.currentTime;
      gainNodeRef.current.gain.setValueAtTime(gainNodeRef.current.gain.value, now);
      gainNodeRef.current.gain.linearRampToValueAtTime(0, now + 0.01);
    }
    // Stop sources after a short delay to allow the fade to complete
    setTimeout(() => {
      instanceSourcesRef.current.forEach((source) => {
        try {
          source.stop();
          source.disconnect();
        } catch {
          // Source may have already ended
        }
      });
      instanceSourcesRef.current.clear();
    }, 15);
  }, []);

  return { play, stop };
}

// Predefined sound paths for easy access
export const Sounds = {
  ALERT_SOSUMI: "/sounds/AlertSosumi.mp3",
  WINDOW_CLOSE: "/sounds/WindowClose.mp3",
  WINDOW_OPEN: "/sounds/WindowOpen.mp3",
  WINDOW_EXPAND: "/sounds/WindowExpand.mp3",
  WINDOW_COLLAPSE: "/sounds/WindowCollapse.mp3",
  WINDOW_ZOOM_MINIMIZE: "/sounds/WindowZoomMinimize.mp3",
  WINDOW_ZOOM_MAXIMIZE: "/sounds/WindowZoomMaximize.mp3",
  BUTTON_CLICK: "/sounds/ButtonClickDown.mp3",
  MENU_OPEN: "/sounds/MenuOpen.mp3",
  MENU_CLOSE: "/sounds/MenuClose.mp3",
  // Window movement and resize sounds
  WINDOW_MOVE_MOVING: "/sounds/WindowMoveMoving.mp3",
  WINDOW_MOVE_STOP: "/sounds/WindowMoveStop.mp3",
  WINDOW_RESIZE_RESIZING: "/sounds/WindowResizeResizing.mp3",
  WINDOW_RESIZE_STOP: "/sounds/WindowResizeStop.mp3",
  // Boot sound
  BOOT: "/sounds/Boot.mp3",
  VOLUME_CHANGE: "/sounds/Volume.mp3",
} as const;

// Lazily preload sounds after the first user interaction (click or touch)
if (isAudioSupported && typeof document !== "undefined") {
  const handleFirstInteraction = () => {
    // On mobile, only preload essential sounds to conserve memory
    const soundsToPreload = isMobileDevice
      ? [
          Sounds.BUTTON_CLICK,
          Sounds.WINDOW_OPEN,
          Sounds.WINDOW_CLOSE,
          Sounds.MENU_OPEN,
        ]
      : Object.values(Sounds);
    preloadSounds(soundsToPreload);
    // Remove listeners after first invocation to avoid repeated work
    document.removeEventListener("click", handleFirstInteraction);
    document.removeEventListener("touchstart", handleFirstInteraction);
  };

  // Use `once: true` to ensure the handler fires a single time
  document.addEventListener("click", handleFirstInteraction, { once: true });
  document.addEventListener("touchstart", handleFirstInteraction, {
    once: true,
  });
}
