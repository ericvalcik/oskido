export interface WindowPosition {
  x: number;
  y: number;
}

export interface WindowSize {
  width: number;
  height: number;
}

export type ResizeType = "" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export interface ResizeStart {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  top: number;
}
