import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { filledAxes, plotAspect, reshapedWindow, zoomedWindow, type MapWindow } from "./axes";
import { requestedWindow, shownWindow, type DatedWindow, type ZoomRequest } from "./view";

interface MapViewInput {
  /** The whole server (`fittedBounds`). */
  server: MapWindow;
  /** The part of the map asked last. */
  zoom: ZoomRequest | null;
  size: { width: number; height: number };
  /** The chart is drawn: it can be zoomed. */
  ready: boolean;
  zoomTo: (x: MapWindow["x"], y: MapWindow["y"]) => void;
}

/**
 * The part of the server map shown: the last request or the last zoom by hand. The plot fills its box on one scale, so
 * the axes follow the box: when its shape changes, a framed map is framed again, a map zoomed by hand keeps its middle.
 */
export function useMapView({ server, zoom, size: { width, height }, ready, zoomTo }: MapViewInput) {
  const aspect = plotAspect({ width, height });
  const axes = useMemo(() => filledAxes(server, aspect), [server, aspect]);
  const requested = useMemo(() => requestedWindow(zoom, axes, aspect), [zoom, axes, aspect]);
  const [byHand, setByHand] = useState<DatedWindow | null>(null);
  const view = shownWindow(byHand, requested, axes);

  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  });
  /** The request applied last. */
  const applied = useRef<ZoomRequest | null>(null);
  /** Zoomed or moved by hand since that request. */
  const moved = useRef(false);
  /** The zoom under way is ours, not the player's: ECharts reports both alike, ours before `zoomTo` returns. */
  const applying = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (applied.current !== zoom) moved.current = false;
    applied.current = zoom;
    const next = moved.current ? reshapedWindow(viewRef.current, axes, aspect) : (requested ?? axes);
    applying.current = true;
    zoomTo(next.x, next.y);
    applying.current = false;
  }, [ready, zoom, requested, axes, aspect, zoomTo]);

  /** For ECharts' `datazoom`. A request zooms x then y, two events in a row: each builds on what the last one left. */
  const onZoomed = useCallback(
    (event: Parameters<typeof zoomedWindow>[0]) => {
      if (!applying.current) moved.current = true;
      const at = Date.now();
      setByHand((last) => ({ ...zoomedWindow(event, shownWindow(last, requested, axes), axes), at }));
    },
    [requested, axes],
  );

  return { axes, view, onZoomed };
}
