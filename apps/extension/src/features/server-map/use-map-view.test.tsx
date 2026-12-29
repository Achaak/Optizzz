import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vitest";
import type { MapWindow } from "@optizzz/map/axes";
import { useMapView } from "@optizzz/map/use-map-view";
import { frameRequest, type ZoomRequest } from "@optizzz/map/view";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SERVER: MapWindow = { x: [-2, 102], y: [-2, 102] };
const WIDE = { width: 1156, height: 448 };
const NARROW = { width: 856, height: 448 };

/** The hook in a page whose chart reports each zoom at once, as ECharts does. */
let current: ReturnType<typeof useMapView>;
let zooms: MapWindow[] = [];
const zoomTo = (x: MapWindow["x"], y: MapWindow["y"]) => {
  zooms.push({ x, y });
  current.onZoomed({ dataZoomIndex: 0, startValue: x[0], endValue: x[1] });
  current.onZoomed({ dataZoomIndex: 1, startValue: y[0], endValue: y[1] });
};
const report = (view: typeof current) => {
  current = view;
};
function Probe({ onRender, ...props }: { size: typeof WIDE; zoom: ZoomRequest; onRender: typeof report }) {
  onRender(useMapView({ server: SERVER, ready: true, zoomTo, ...props }));
  return null;
}

const height = ({ y }: MapWindow) => y[1] - y[0];

describe("useMapView, when the box changes shape", () => {
  beforeEach(() => {
    zooms = [];
  });

  async function open(zoom: ZoomRequest) {
    const root = createRoot(document.createElement("div"));
    const resize = (size: typeof WIDE) =>
      act(async () => {
        root.render(<Probe size={size} zoom={zoom} onRender={report} />);
        await Promise.resolve();
      });
    await resize(WIDE);
    return resize;
  }

  it("frames a framed map again: the whole server stays whole, there and back", async () => {
    const resize = await open(frameRequest([], 1));
    await resize(NARROW);
    await resize(WIDE);
    expect(height(current.view)).toBeCloseTo(104);
    expect(zooms.at(-1)?.y[0]).toBeCloseTo(-2);
  });

  it("keeps the middle and the width of a map zoomed by hand", async () => {
    const resize = await open(frameRequest([], 1));
    act(() => {
      current.onZoomed({ dataZoomIndex: 0, startValue: 40, endValue: 60 });
      current.onZoomed({ dataZoomIndex: 1, startValue: 30, endValue: 37.2 });
    });
    await resize(NARROW);
    expect(current.view.x[0]).toBeCloseTo(40);
    expect(current.view.x[1]).toBeCloseTo(60);
    expect((current.view.y[0] + current.view.y[1]) / 2).toBeCloseTo(33.6);
    expect(height(current.view)).toBeCloseTo(10);
  });
});
