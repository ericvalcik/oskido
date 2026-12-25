import { useEffect } from "react";
import { useLatestRef } from "@/hooks/useLatestRef";
import { onExposeToggle, onSpotlightToggle } from "@/utils/appEventBus";

type ShellTriggerHandlers = {
  toggleExpose: () => void;
  toggleSpotlight: () => void;
  onSpotlightToggled: () => void;
};

/** Registers global shell shortcuts for Expose and Spotlight. */
export function useShellTriggers(handlers: ShellTriggerHandlers): void {
  const handlersRef = useLatestRef(handlers);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      if (e.key === "F3" || (e.key === "f" && e.metaKey)) {
        e.preventDefault();
        handlersRef.current.toggleExpose();
        return;
      }

      if (e.key === " " && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        handlersRef.current.toggleSpotlight();
      }
    };

    const unsubscribeExpose = onExposeToggle(() =>
      handlersRef.current.toggleExpose()
    );
    const unsubscribeSpotlight = onSpotlightToggle(() =>
      handlersRef.current.onSpotlightToggled()
    );

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      unsubscribeExpose();
      unsubscribeSpotlight();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handlersRef]);
}
