import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useIsPhone } from "@/hooks/useIsPhone";
import { cn } from "@/lib/utils";

export function ScrollableMenuWrapper({
  children,
  style,
  className,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  const isPhone = useIsPhone();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [scrollWidth, setScrollWidth] = useState(0);
  const [clientWidth, setClientWidth] = useState(0);
  const updateScrollState = useCallback(() => {
    if (!scrollRef.current) return;
    const { scrollLeft: left, scrollWidth: width, clientWidth: cw } = scrollRef.current;
    setScrollLeft(left);
    setScrollWidth(width);
    setClientWidth(cw);
  }, []);

  useEffect(() => {
    updateScrollState();
    const resizeObserver = new ResizeObserver(updateScrollState);
    if (scrollRef.current) {
      resizeObserver.observe(scrollRef.current);
    }
    return () => {
      resizeObserver.disconnect();
    };
  }, [updateScrollState]);

  const canScrollLeft = scrollLeft > 0;
  const canScrollRight = scrollLeft < scrollWidth - clientWidth - 1;

  const maskImage = useMemo(() => {
    if (!isPhone || scrollWidth <= clientWidth) {
      return undefined;
    }
    
    const fadeWidth = 24; // Width of fade in pixels
    
    if (canScrollLeft && canScrollRight) {
      // Both sides need fade: transparent edges, black middle
      return `linear-gradient(to right, transparent 0%, black ${fadeWidth}px, black calc(100% - ${fadeWidth}px), transparent 100%)`;
    } else if (canScrollLeft) {
      // Only left side needs fade: transparent left edge, black rest
      return `linear-gradient(to right, transparent 0%, black ${fadeWidth}px, black 100%)`;
    } else if (canScrollRight) {
      // Only right side needs fade: black start, transparent right edge
      return `linear-gradient(to right, black 0%, black calc(100% - ${fadeWidth}px), transparent 100%)`;
    }
    return undefined;
  }, [canScrollLeft, canScrollRight, clientWidth, isPhone, scrollWidth]);

  if (!isPhone) {
    return (
      <div className={cn("flex items-stretch h-full", className)} style={style}>
        {children}
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={updateScrollState}
      className={cn("flex-1 h-full overflow-x-auto overflow-y-hidden", className)}
      style={{
        WebkitOverflowScrolling: "touch",
        overscrollBehaviorX: "contain",
        scrollbarWidth: "none",
        msOverflowStyle: "none",
        maskImage,
        WebkitMaskImage: maskImage,
        touchAction: "pan-x",
        ...style,
      }}
    >
      <div className="flex items-stretch h-full min-w-max">{children}</div>
    </div>
  );
}
