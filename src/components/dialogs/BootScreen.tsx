import { useEffect, useReducer } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { useSound, Sounds } from "@/hooks/useSound";
import { useTranslation } from "react-i18next";

interface BootScreenProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onBootComplete?: () => void;
  title?: string;
}

export function BootScreen({
  isOpen,
  onOpenChange,
  onBootComplete,
  title,
}: BootScreenProps) {
  const { play } = useSound(Sounds.BOOT, 0.5);
  type BootState = { progress: number };
  type BootAction =
    | { type: "reset" }
    | { type: "setProgress"; value: number }
    | { type: "increment"; amount: number };
  const initialState: BootState = { progress: 0 };
  const reducer = (state: BootState, action: BootAction): BootState => {
    switch (action.type) {
      case "reset":
        return initialState;
      case "setProgress":
        return { progress: Math.max(0, Math.min(100, action.value)) };
      case "increment":
        return {
          progress: Math.min(100, state.progress + action.amount),
        };
      default:
        return state;
    }
  };
  const [{ progress }, dispatch] = useReducer(reducer, initialState);
  const { t } = useTranslation();
  const localizedTitle = title ?? t("common.system.systemRestoring");

  useEffect(() => {
    let interval: number;
    let timer: number;
    let soundTimer: number;

    if (isOpen) {
      // Play boot sound with a delay
      soundTimer = window.setTimeout(() => {
        play();
      }, 100);

      // Simulate boot progress
      interval = window.setInterval(() => {
        dispatch({ type: "increment", amount: Math.random() * 10 });
      }, 100);

      // Close after boot completes (2 seconds)
      timer = window.setTimeout(() => {
        window.clearInterval(interval);
        dispatch({ type: "setProgress", value: 100 });

        // Wait a moment at 100% before completing
        timer = window.setTimeout(() => {
          onBootComplete?.();
          onOpenChange(false);
        }, 500);
      }, 2000);
    } else {
      dispatch({ type: "reset" });
    }

    return () => {
      window.clearInterval(interval);
      window.clearTimeout(timer);
      window.clearTimeout(soundTimer);
    };
  }, [isOpen, play, onBootComplete, onOpenChange]);

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={() => {}} modal>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-[75] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
          style={{ 
            position: "fixed", 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0,
            backgroundColor: "var(--os-accent-boot-bg, #4566a0)"
          }}
        />
        <DialogContent
          aria-describedby={undefined}
          className="p-0 w-[calc(100%-24px)] border-none shadow-xl max-w-lg z-[80] outline-none macosx-dialog rounded-none"
          style={{ 
            position: "fixed", 
            zIndex: 80,
            borderRadius: 0,
            backgroundImage: "var(--os-pinstripe-window)",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)"
          }}
        >
          <VisuallyHidden>
            <DialogTitle>{localizedTitle}</DialogTitle>
          </VisuallyHidden>
          <div 
            className="flex flex-col items-center justify-center pt-2 pb-12 px-16 min-h-[280px] w-full"
          >
            {/* Apple logo */}
            <img
              src="/icons/macosx/apple.png"
              alt="Apple"
              className="boot-screen-apple-logo size-[120px] object-contain"
              style={{ marginBottom: "-30px" }}
            />
            {/* Product name */}
            <h1 
              className="text-[52px] mb-6"
              style={{ 
                // Theme tokens so dark mode flips the boot title to a
                // light glyph against the dark pinstripe surface.
                color: "var(--os-color-text-primary, #333333)",
                fontFamily: "AppleGaramond, 'Apple Garamond', 'Times New Roman', serif",
                letterSpacing: "1px",
                textShadow: "0 1px 2px rgba(0, 0, 0, 0.15)"
              }}
            >
              oskido
            </h1>
            {/* Progress bar - using aqua-progress classes */}
            <div className="aqua-progress w-[220px] h-[20px] rounded-none" style={{ borderRadius: 0 }}>
              <div
                className="aqua-progress-fill transition-all duration-200 rounded-none"
                style={{ width: `${progress}%`, borderRadius: 0 }}
              />
            </div>
            {/* Status text */}
            <p 
              className="text-[12px] mt-5"
              style={{ 
                color: "var(--os-color-text-primary, #000000)",
                fontFamily: "LucidaGrande, 'Lucida Grande', sans-serif"
              }}
            >
              {localizedTitle}
            </p>
          </div>
        </DialogContent>
      </DialogPrimitive.Portal>
    </Dialog>
  );
}
