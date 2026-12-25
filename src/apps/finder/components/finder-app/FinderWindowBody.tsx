import type { RefObject, DragEvent, MouseEvent } from "react";
import { cn } from "@/lib/utils";
import { FinderMacToolbar, type FinderMacToolbarProps } from "./FinderMacToolbar";
import { FinderMacContentArea, type FinderMacContentAreaProps } from "./FinderMacContentArea";

export interface FinderWindowBodyProps {
  containerRef: RefObject<HTMLDivElement | null>;
  isDraggingOver: boolean;
  handleDragOver: (e: DragEvent<HTMLDivElement>) => void;
  handleDragLeave: (e: DragEvent<HTMLDivElement>) => void;
  handleDragEnd: (e: DragEvent<HTMLDivElement>) => void;
  handleMouseLeave: (e: MouseEvent<HTMLDivElement>) => void;
  handleFileDrop: (e: DragEvent<HTMLDivElement>) => void;
  handleBlankContextMenu: (e: MouseEvent<HTMLDivElement>) => void;
  blankLongPressHandlers: Record<string, unknown>;
  macToolbarProps: FinderMacToolbarProps;
  macContentProps: FinderMacContentAreaProps;
}

export function FinderWindowBody({
  containerRef,
  isDraggingOver,
  handleDragOver,
  handleDragLeave,
  handleDragEnd,
  handleMouseLeave,
  handleFileDrop,
  handleBlankContextMenu,
  blankLongPressHandlers,
  macToolbarProps,
  macContentProps,
}: FinderWindowBodyProps) {
  return (
    <div
      ref={containerRef}
      className={cn(
        "flex flex-col size-full relative bg-transparent",
        isDraggingOver &&
          "after:absolute after:inset-0 after:bg-black/20 after:pointer-events-none"
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDragEnd={handleDragEnd}
      onMouseLeave={handleMouseLeave}
      onDrop={handleFileDrop}
      onContextMenu={handleBlankContextMenu}
      {...blankLongPressHandlers}
    >
      <FinderMacToolbar {...macToolbarProps} />

      <FinderMacContentArea {...macContentProps} />
    </div>
  );
}
