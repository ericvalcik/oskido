export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export const MIN_SCALE = 0.05;
export const MAX_SCALE = 16;
export const ZOOM_STEP = 1.25;

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** Scale that shows the whole image without enlarging small ones. */
export function getFitScale(image: Size, viewport: Size): number {
  if (!image.width || !image.height || !viewport.width || !viewport.height) {
    return 1;
  }
  return Math.min(
    1,
    viewport.width / image.width,
    viewport.height / image.height
  );
}

/** Keep the image centered when it fits, and its edges reachable when it doesn't. */
export function clampOffset(
  offset: Point,
  image: Size,
  viewport: Size,
  scale: number
): Point {
  const maxX = Math.max(0, (image.width * scale - viewport.width) / 2);
  const maxY = Math.max(0, (image.height * scale - viewport.height) / 2);
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y)),
  };
}

interface Pinch {
  center: Point;
  distance: number;
}

/** Where two fingers are: the point between them and how far apart they are. */
export function getPinch(first: Point, second: Point): Pinch {
  return {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
  };
}

/** Offset that keeps the point under the cursor fixed while the scale changes. */
export function getZoomOffset(
  offset: Point,
  pointerFromCenter: Point,
  fromScale: number,
  toScale: number
): Point {
  const ratio = toScale / fromScale;
  return {
    x: pointerFromCenter.x - (pointerFromCenter.x - offset.x) * ratio,
    y: pointerFromCenter.y - (pointerFromCenter.y - offset.y) * ratio,
  };
}

export interface PinchStart extends Pinch {
  scale: number;
  offset: Point;
}

/** Zoom by how far the fingers moved apart, and follow the point between them. */
export function getPinchView(
  start: PinchStart,
  pinch: Pinch
): { scale: number; offset: Point } {
  const scale = clampScale((start.scale * pinch.distance) / start.distance);
  const offset = getZoomOffset(start.offset, start.center, start.scale, scale);
  return {
    scale,
    offset: {
      x: offset.x + pinch.center.x - start.center.x,
      y: offset.y + pinch.center.y - start.center.y,
    },
  };
}
