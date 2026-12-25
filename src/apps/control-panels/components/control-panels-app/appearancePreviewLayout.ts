/** Fixed design canvas — cropped at native scale from the top-left. */
export const MACOSX_PREVIEW_CANVAS_WIDTH = 480;
export const MACOSX_PREVIEW_CANVAS_HEIGHT = 320;
/** Inset from preview well edges (0 = edge-to-edge inside the well). */
export const MACOSX_PREVIEW_INSET = 0;
/** Document window width on the fixed design canvas. */
export const MACOSX_PREVIEW_WINDOW_WIDTH = 300;

/** Horizontally center the preview window within the visible (cropped) canvas area. */
export function computeMacosxPreviewWindowLeft(
  hostWidth: number,
  scale: number,
  windowWidth = MACOSX_PREVIEW_WINDOW_WIDTH,
  inset = MACOSX_PREVIEW_INSET
): number {
  if (hostWidth <= 0) {
    return (MACOSX_PREVIEW_CANVAS_WIDTH - windowWidth) / 2;
  }
  const availableWidth = hostWidth - inset * 2;
  const visibleCanvasWidth = availableWidth / scale;
  return Math.max(0, (visibleCanvasWidth - windowWidth) / 2);
}
