import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { useLatestRef } from "@/hooks/useLatestRef";
import { useAppStore } from "@/stores/useAppStore";
import { onFileRenamed } from "@/utils/appEventBus";
import { loadImageBlob } from "../utils/loadImage";
import {
  ZOOM_STEP,
  clampOffset,
  clampScale,
  getFitScale,
  getPinch,
  getPinchView,
  getZoomOffset,
  type PinchStart,
  type Point,
  type Size,
} from "../utils/geometry";

const EMPTY_SIZE: Size = { width: 0, height: 0 };
const CENTER: Point = { x: 0, y: 0 };

type LoadState = "empty" | "loading" | "ready" | "error";

export function useImageViewerLogic(instanceId: string, path?: string) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<LoadState>(
    path ? "loading" : "empty"
  );
  const [imageSize, setImageSize] = useState<Size>(EMPTY_SIZE);
  const [viewport, setViewport] = useState<Size>(EMPTY_SIZE);
  /** null means "fit to window". */
  const [zoom, setZoom] = useState<number | null>(null);
  const [offset, setOffset] = useState<Point>(CENTER);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ pointer: Point; offset: Point } | null>(null);
  /** Fingers (or the mouse) that are down, relative to the middle of the window. */
  const pointersRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<PinchStart | null>(null);

  const [viewportElement, setViewportElement] = useState<HTMLDivElement | null>(
    null
  );

  useEffect(() => {
    if (!viewportElement) return;
    const measure = () =>
      setViewport({
        width: viewportElement.clientWidth,
        height: viewportElement.clientHeight,
      });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewportElement);
    return () => observer.disconnect();
  }, [viewportElement]);

  useEffect(() => {
    setZoom(null);
    setOffset(CENTER);
    setImageSize(EMPTY_SIZE);
    setImageUrl(null);
    if (!path) {
      setLoadState("empty");
      return;
    }

    let cancelled = false;
    let url: string | null = null;
    setLoadState("loading");

    loadImageBlob(path)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setLoadState("error");
          return;
        }
        url = URL.createObjectURL(blob);
        setImageUrl(url);
      })
      .catch((error) => {
        console.error("[ImageViewer] Failed to load image:", error);
        if (!cancelled) setLoadState("error");
      });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);

  useEffect(
    () =>
      onFileRenamed((event) => {
        if (event.detail.oldPath !== path) return;
        useAppStore
          .getState()
          .updateInstanceInitialData(instanceId, { path: event.detail.newPath });
      }),
    [instanceId, path]
  );

  const fitScale = getFitScale(imageSize, viewport);
  const scale = zoom ?? fitScale;
  const visibleOffset = clampOffset(offset, imageSize, viewport, scale);
  const canPan =
    imageSize.width * scale > viewport.width + 0.5 ||
    imageSize.height * scale > viewport.height + 0.5;

  const zoomTo = useCallback(
    (nextScale: number, pointer: Point = CENTER) => {
      const next = clampScale(nextScale);
      setZoom(next);
      setOffset(
        clampOffset(
          getZoomOffset(visibleOffset, pointer, scale, next),
          imageSize,
          viewport,
          next
        )
      );
    },
    [imageSize, scale, viewport, visibleOffset]
  );

  const zoomIn = () => zoomTo(scale * ZOOM_STEP);
  const zoomOut = () => zoomTo(scale / ZOOM_STEP);
  const showActualSize = () => zoomTo(1);
  const fitToWindow = () => {
    setZoom(null);
    setOffset(CENTER);
  };
  const toggleActualSize = () => {
    if (zoom === null) showActualSize();
    else fitToWindow();
  };

  const wheelRef = useLatestRef((event: WheelEvent) => {
    event.preventDefault();
    if (!viewportElement) return;
    if (event.ctrlKey || event.metaKey) {
      const rect = viewportElement.getBoundingClientRect();
      zoomTo(scale * Math.exp(-event.deltaY * 0.01), {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      });
      return;
    }
    setOffset(
      clampOffset(
        {
          x: visibleOffset.x - event.deltaX,
          y: visibleOffset.y - event.deltaY,
        },
        imageSize,
        viewport,
        scale
      )
    );
  });

  // React's onWheel is passive, so the page would zoom on pinch without this.
  useEffect(() => {
    if (!viewportElement) return;
    const onWheel = (event: WheelEvent) => wheelRef.current(event);
    viewportElement.addEventListener("wheel", onWheel, { passive: false });
    return () => viewportElement.removeEventListener("wheel", onWheel);
  }, [viewportElement, wheelRef]);

  const getPointer = (event: PointerEvent<HTMLDivElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height / 2,
    };
  };

  /** Pan with one finger, pinch with two. */
  const startGesture = () => {
    const [first, second] = pointersRef.current.values();
    pinchRef.current = second
      ? { ...getPinch(first, second), scale, offset: visibleOffset }
      : null;
    const isPan = !!first && !second && canPan;
    panStartRef.current = isPan
      ? { pointer: first, offset: visibleOffset }
      : null;
    setIsPanning(isPan);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || loadState !== "ready") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, getPointer(event));
    startGesture();
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    const pointer = getPointer(event);
    pointersRef.current.set(event.pointerId, pointer);

    if (pinchRef.current) {
      const [first, second] = pointersRef.current.values();
      const view = getPinchView(pinchRef.current, getPinch(first, second));
      setZoom(view.scale);
      setOffset(clampOffset(view.offset, imageSize, viewport, view.scale));
      return;
    }

    const start = panStartRef.current;
    if (!start) return;
    setOffset(
      clampOffset(
        {
          x: start.offset.x + pointer.x - start.pointer.x,
          y: start.offset.y + pointer.y - start.pointer.y,
        },
        imageSize,
        viewport,
        scale
      )
    );
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.delete(event.pointerId)) startGesture();
  };

  return {
    imageUrl,
    loadState,
    imageSize,
    scale,
    isFit: zoom === null,
    offset: visibleOffset,
    canPan,
    isPanning,
    setViewportElement,
    handleImageLoad: (size: Size) => {
      setImageSize(size);
      setLoadState("ready");
    },
    handleImageError: () => setLoadState("error"),
    zoomIn,
    zoomOut,
    showActualSize,
    fitToWindow,
    toggleActualSize,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
  };
}
