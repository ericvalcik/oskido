import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { useTranslatedHelpItems } from "@/hooks/useTranslatedHelpItems";
import { helpItems } from "..";
import { useFileSystem } from "@/apps/finder/hooks/useFileSystem";
import { clearAllAppStates } from "@/stores/useAppStore";
import { ensureIndexedDBInitialized } from "@/utils/indexedDB";
import {
  flushDebouncedPersistWrites,
  haltDebouncedPersistWrites,
} from "@/utils/debouncedPersistStorage";
import { useAudioSettingsStoreShallow } from "@/stores/useAudioSettingsStore";
import { useDisplaySettingsStoreShallow } from "@/stores/useDisplaySettingsStore";
import { DEFAULT_WALLPAPER_PATH } from "@/stores/useDisplaySettingsStore";
import { setNextBootMessage, clearNextBootMessage } from "@/utils/bootMessage";
import { clearPrefetchFlag } from "@/utils/prefetch";
import { v4 as uuidv4 } from "uuid";
import { useThemeFlags } from "@/hooks/useThemeFlags";
import { useThemeStore } from "@/stores/useThemeStore";
import { getTranslatedAppName } from "@/utils/i18n";
import { saveBlobToDevice } from "@/utils/nativeFileDialogs";
import { useLanguageStore } from "@/stores/useLanguageStore";
import {
  readStoreItems,
  restoreStoreItems,
  serializeStoreItems,
  type IndexedDBStoreItemWithKey as StoreItemWithKey,
} from "@/utils/indexedDBBackup";

const BACKUP_INDEXEDDB_STORES = [
  "documents",
  "images",
  "trash",
  "custom_wallpapers",
  "applets",
  "books",
] as const;

function upgradeLegacyBackupStoreValue(
  backupVersion: number,
  storeName: string,
  value: Record<string, unknown>
): Record<string, unknown> {
  if (
    backupVersion >= 2 ||
    (storeName !== "documents" && storeName !== "images")
  ) {
    return value;
  }

  const nextValue = { ...value };
  if (!nextValue.uuid) {
    nextValue.uuid = uuidv4();
  }
  if (!nextValue.contentUrl && nextValue.content instanceof Blob) {
    nextValue.contentUrl = URL.createObjectURL(nextValue.content);
  }
  return nextValue;
}

export function useControlPanelsLogic() {
  const { t } = useTranslation();
  const translatedHelpItems = useTranslatedHelpItems(
    "control-panels",
    helpItems
  );
  const [isConfirmResetOpen, setIsConfirmResetOpen] = useState(false);
  const [isConfirmFormatOpen, setIsConfirmFormatOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileToRestoreRef = useRef<File | null>(null);
  const { formatFileSystem } = useFileSystem();
  // Display settings from display settings store
  const {
    setCurrentWallpaper,
  } = useDisplaySettingsStoreShallow((s) => ({
    setCurrentWallpaper: s.setCurrentWallpaper,
  }));

  // Audio settings from audio settings store
  const {
    uiSoundsEnabled,
    setUiSoundsEnabled,
    uiVolume,
    setUiVolume,
    masterVolume,
    setMasterVolume,
  } = useAudioSettingsStoreShallow((s) => ({
    uiSoundsEnabled: s.uiSoundsEnabled,
    setUiSoundsEnabled: s.setUiSoundsEnabled,
    uiVolume: s.uiVolume,
    setUiVolume: s.setUiVolume,
    masterVolume: s.masterVolume,
    setMasterVolume: s.setMasterVolume,
  }));

  // Appearance state
  const { darkModePreference, accent, aquaMaterial } = useThemeFlags();
  const setDarkMode = useThemeStore((state) => state.setDarkMode);
  const setAccent = useThemeStore((state) => state.setAccent);
  const setAquaMaterial = useThemeStore((state) => state.setAquaMaterial);
  const wallpaperAccentColor = useThemeStore(
    (state) => state.wallpaperAccentColor
  );

  // Language state
  const currentLanguage = useLanguageStore((state) => state.current);
  const setLanguage = useLanguageStore((state) => state.setLanguage);

  // States for previous volume levels for mute/unmute functionality
  const [prevMasterVolume, setPrevMasterVolume] = useState(
    masterVolume > 0 ? masterVolume : 1
  );
  const [prevUiVolume, setPrevUiVolume] = useState(uiVolume > 0 ? uiVolume : 1);
  const handleUISoundsChange = (enabled: boolean) => {
    setUiSoundsEnabled(enabled);
  };

  // Mute toggle handlers
  const handleMasterMuteToggle = () => {
    if (masterVolume > 0) {
      setPrevMasterVolume(masterVolume);
      setMasterVolume(0);
    } else {
      setMasterVolume(prevMasterVolume);
    }
  };

  const handleUiMuteToggle = () => {
    if (uiVolume > 0) {
      setPrevUiVolume(uiVolume);
      setUiVolume(0);
    } else {
      setUiVolume(prevUiVolume);
    }
  };

  const handleResetAll = () => {
    setIsConfirmResetOpen(true);
  };

  const handleConfirmReset = () => {
    setIsConfirmResetOpen(false);
    setNextBootMessage(t("common.system.resettingSystem"));
    performReset();
  };

  const performReset = () => {
    // Flush write-behind persist queues so the preserved keys are current,
    // then halt further writes until the reload.
    flushDebouncedPersistWrites();
    haltDebouncedPersistWrites();
    // Preserve file metadata while clearing everything else
    const fileMetadataStore = localStorage.getItem("ryos:files");

    clearAllAppStates();
    clearPrefetchFlag(); // Force re-prefetch on next boot

    if (fileMetadataStore) {
      localStorage.setItem("ryos:files", fileMetadataStore);
    }

    window.location.reload();
  };

  const handleBackup = async () => {
    const backup: {
      localStorage: Record<string, string | null>;
      indexedDB: Record<
        (typeof BACKUP_INDEXEDDB_STORES)[number],
        StoreItemWithKey[]
      >;
      timestamp: string;
      version: number; // Add version to identify backup format
    } = {
      localStorage: {},
      indexedDB: {
        documents: [],
        images: [],
        trash: [],
        custom_wallpapers: [],
        applets: [],
        books: [],
      },
      timestamp: new Date().toISOString(),
      version: 4, // Version 4 includes books
    };

    // Backup all localStorage data (flush write-behind persist queues so
    // the snapshot includes the latest store state)
    flushDebouncedPersistWrites();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        backup.localStorage[key] = localStorage.getItem(key);
      }
    }

    // Backup IndexedDB data
    try {
      const db = await ensureIndexedDBInitialized();
      const serializedStores = await Promise.all(
        BACKUP_INDEXEDDB_STORES.map(async (storeName) => [
          storeName,
          await serializeStoreItems(await readStoreItems(db, storeName)),
        ] as const)
      );
      for (const [storeName, items] of serializedStores) {
        backup.indexedDB[storeName] = items;
      }
      db.close();
    } catch (error) {
      console.error("Error backing up IndexedDB:", error);
      alert(t("apps.control-panels.alerts.failedToBackupFileSystem"));
    }

    // Convert to JSON string
    const jsonString = JSON.stringify(backup);

    // Create download with gzip compression
    try {
      // Check if CompressionStream is available
      if (typeof CompressionStream === "undefined") {
        throw new Error("CompressionStream API not available in this browser");
      }

      // Convert string to Uint8Array for compression
      const encoder = new TextEncoder();
      const inputData = encoder.encode(jsonString);

      // Create a ReadableStream from the data
      const readableStream = new ReadableStream({
        start(controller) {
          controller.enqueue(inputData);
          controller.close();
        },
      });

      // Compress the stream
      const compressionStream = new CompressionStream("gzip");
      const compressedStream = readableStream.pipeThrough(compressionStream);

      // Convert the compressed stream to a blob
      const chunks: Uint8Array[] = [];
      const reader = compressedStream.getReader();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }

      // Combine chunks into a single blob
      const compressedBlob = new Blob(chunks as BlobPart[], {
        type: "application/gzip",
      });

      const timestamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .split("T")
        .join("-")
        .slice(0, -5);
      await saveBlobToDevice(compressedBlob, `oskido-backup-${timestamp}.gz`, {
        filters: [{ name: "Gzip Archive", extensions: ["gz"] }],
      });
    } catch (compressionError) {
      console.error("Compression failed:", compressionError);
      alert(t("apps.control-panels.alerts.failedToCreateBackup", {
        error: compressionError instanceof Error ? compressionError.message : t("apps.control-panels.alerts.unknownError"),
      }));
    }
  };

  const handleRestore = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    fileToRestoreRef.current = file;
    performRestore();
  };

  const performRestore = async () => {
    const file = fileToRestoreRef.current;
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        let data: string;

        if (file.name.endsWith(".gz")) {
          try {
            const arrayBuffer = e.target?.result as ArrayBuffer;

            // Create a Response object with the compressed data
            const compressedResponse = new Response(arrayBuffer);
            const compressedStream = compressedResponse.body;

            if (!compressedStream) {
              throw new Error("Failed to create stream from compressed data");
            }

            // Decompress the stream
            const decompressionStream = new DecompressionStream("gzip");
            const decompressedStream =
              compressedStream.pipeThrough(decompressionStream);

            // Read the decompressed data
            const decompressedResponse = new Response(decompressedStream);
            data = await decompressedResponse.text();
          } catch (decompressionError) {
            console.error("Decompression failed:", decompressionError);
            throw new Error(
              `Failed to decompress backup file: ${
                decompressionError instanceof Error
                  ? decompressionError.message
                  : "Unknown error"
              }`
            );
          }
        } else {
          data = e.target?.result as string;
        }

        // Try to parse the JSON
        let backup;
        try {
          backup = JSON.parse(data);
        } catch (parseError) {
          console.error("JSON parse error:", parseError);
          throw new Error(
            "Invalid JSON format. The backup file may be corrupted."
          );
        }

        // Validate backup structure
        if (!backup || !backup.localStorage || !backup.timestamp) {
          throw new Error(
            "Invalid backup format. Missing required backup data."
          );
        }

        // Clear current state. Drain write-behind persist queues first so a
        // pending debounced write can't fire mid-restore and clobber a
        // freshly restored key before the reload.
        flushDebouncedPersistWrites();
        haltDebouncedPersistWrites();
        clearAllAppStates();
        clearPrefetchFlag(); // Force re-prefetch on next boot

        // Restore localStorage
        Object.entries(backup.localStorage).forEach(([key, value]) => {
          if (value !== null) {
            localStorage.setItem(key, value as string);
          }
        });

        // Restore IndexedDB data if available
        if (backup.indexedDB) {
          try {
            const db = await ensureIndexedDBInitialized();
            const restorePromises = BACKUP_INDEXEDDB_STORES.flatMap((storeName) => {
              const items = backup.indexedDB?.[storeName];
              if (!items) {
                return [];
              }

              return restoreStoreItems(db, storeName, items, {
                mapValue: (value) =>
                  upgradeLegacyBackupStoreValue(backup.version, storeName, value),
              });
            });

            await Promise.all(restorePromises);
            db.close();
          } catch (error) {
            console.error("Error restoring IndexedDB:", error);
            alert(t("apps.control-panels.alerts.failedToRestoreFileSystem"));
          }
        }

        // Update wallpaper after restore
        if (backup.localStorage["ryos:app:settings:wallpaper"]) {
          const wallpaper = backup.localStorage["ryos:app:settings:wallpaper"];
          if (wallpaper) {
            setCurrentWallpaper(wallpaper);
          }
        }

        try {
          // Ensure the files store is in a safe state after restore.
          // Preserve the version from the backup so Zustand doesn't
          // re-run migrations on already-current data.
          const persistedKey = "ryos:files";
          const persistedState = localStorage.getItem(persistedKey);

          if (persistedState) {
            const parsed = JSON.parse(persistedState);
            if (parsed && parsed.state) {
              const hasItems =
                parsed.state.items &&
                Object.keys(parsed.state.items).length > 0;
              parsed.state.libraryState = hasItems
                ? "loaded"
                : "uninitialized";
              if (!parsed.version || parsed.version < 5) {
                parsed.version = 5;
              }
              localStorage.setItem(persistedKey, JSON.stringify(parsed));
            }
          }
        } catch (fallbackErr) {
          console.error(
            "[ControlPanels] Emergency fallback failed:",
            fallbackErr
          );
        }

        setNextBootMessage(t("common.system.restoringSystem"));

        // Reload the page to apply changes
        window.location.reload();
      } catch (err) {
        console.error("Restore failed:", err);

        const detail = err instanceof Error
          ? err.message
          : typeof err === "string"
            ? err
            : t("apps.control-panels.alerts.unknownError");
        alert(t("apps.control-panels.alerts.failedToRestoreBackup", { error: detail }));
        clearNextBootMessage();
      }
    };

    if (file.name.endsWith(".gz")) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
    fileToRestoreRef.current = null;
  };

  const performFormat = async () => {
    // Reset wallpaper to default before formatting
    setCurrentWallpaper(DEFAULT_WALLPAPER_PATH);
    await formatFileSystem();
    clearPrefetchFlag(); // Force re-prefetch on next boot
    setNextBootMessage(t("common.system.formattingFileSystem"));
    window.location.reload();
  };

  const handleConfirmFormat = () => {
    setIsConfirmFormatOpen(false);
    setNextBootMessage(t("common.system.formattingFileSystem"));
    performFormat();
  };

  const windowTitle = getTranslatedAppName("control-panels");

  return {
    t,
    translatedHelpItems,
    windowTitle,
    isConfirmResetOpen,
    setIsConfirmResetOpen,
    isConfirmFormatOpen,
    setIsConfirmFormatOpen,
    fileInputRef,
    handleRestore,
    handleBackup,
    handleResetAll,
    handleConfirmReset,
    handleConfirmFormat,
    aquaMaterial,
    setAquaMaterial,
    darkModePreference,
    setDarkMode,
    accent,
    setAccent,
    wallpaperAccentColor,
    currentLanguage,
    setLanguage,
    uiSoundsEnabled,
    handleUISoundsChange,
    masterVolume,
    setMasterVolume,
    setPrevMasterVolume,
    handleMasterMuteToggle,
    uiVolume,
    setUiVolume,
    setPrevUiVolume,
    handleUiMuteToggle,
  };
}
