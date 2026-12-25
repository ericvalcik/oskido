import { useMemo } from "react";

export function useWindowFrameNoTitlebarMouseHandlers(
  isNoTitlebar: boolean,
  disableTitlebarAutoHide: boolean,
  showTitlebarWithAutoHide: () => void,
  hideTitlebar: () => void
) {
  return useMemo(() => {
    if (!isNoTitlebar || disableTitlebarAutoHide) {
      return {
        onMouseEnter: undefined,
        onMouseMove: undefined,
        onMouseLeave: undefined,
      };
    }

    return {
      onMouseEnter: showTitlebarWithAutoHide,
      onMouseMove: showTitlebarWithAutoHide,
      onMouseLeave: hideTitlebar,
    };
  }, [
    isNoTitlebar,
    disableTitlebarAutoHide,
    showTitlebarWithAutoHide,
    hideTitlebar,
  ]);
}
