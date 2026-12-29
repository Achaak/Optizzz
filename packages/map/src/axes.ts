// The game map drawn by ECharts, shared by the alliance map and the server map: both axes on the same scale, round
// ticks, and the zoom controls. The alliance map keeps a square plot area; the server map fills its box.

/** Squares kept free around the outermost players. */
const MARGIN = 2;
/** Tick steps, the smallest one giving at most 10 ticks is used. */
const NICE_STEPS = [5, 10, 20, 25, 50, 100, 200, 250, 500];

export type AxisRange = readonly [number, number];

export interface MapAxes {
  x: AxisRange;
  y: AxisRange;
  step: number;
}

/** A part of the map: a range on each axis. */
export type MapWindow = Pick<MapAxes, "x" | "y">;

/** Lowest and highest of `values`, in one loop: spreading 100 000 values (S4's players) into Math.min overflows the stack. */
function extent(values: readonly number[]): [number, number] {
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  return [low, high];
}

/** The tick step for these points, and where each axis starts and how long it must be to hold them. */
function fitTicks(points: readonly { x: number; y: number }[]) {
  const xs = points.map((m) => m.x);
  const ys = points.map((m) => m.y);
  const [xMin, xMax] = extent(xs);
  const [yMin, yMax] = extent(ys);
  const size = Math.max(xMax - xMin, yMax - yMin, 4) + 2 * MARGIN;
  const step = NICE_STEPS.find((candidate) => size / candidate <= 10) ?? 1000;
  const fit = (values: number[]) => {
    const [min, max] = extent(values);
    const start = Math.floor((min - MARGIN) / step) * step;
    return { start, needed: Math.ceil((max + MARGIN - start) / step) * step, min };
  };
  return { fits: { x: fit(xs), y: fit(ys) }, step };
}

/**
 * Same range on both axes, so distances are not distorted, starting and ending on a tick. Map coordinates are
 * never negative: an axis only goes below 0 by one step, to keep a player at 0 off the axis line.
 */
export function bounds(points: readonly { x: number; y: number }[]): MapAxes {
  const { fits, step } = fitTicks(points);
  const size = Math.max(fits.x.needed, fits.y.needed);
  const axis = ({ start, needed, min }: (typeof fits)["x"]) => {
    const centered = start - Math.floor((size - needed) / 2 / step) * step;
    const from = Math.max(min >= MARGIN ? 0 : -step, centered);
    return [from, from + size] as const;
  };
  return { x: axis(fits.x), y: axis(fits.y), step };
}

const GRID = { left: 40, top: 16, bottom: 32, labels: 90 };
/** The server map keeps its names inside (`placeLabels`): no room kept for them on the right. */
const FITTED_RIGHT = 16;

/** Chart height for a width, so that the plot area is square (same scale on both axes). */
export const chartHeightFor = (width: number, maxHeight: number) =>
  Math.min(maxHeight, Math.max(160, width - GRID.left - GRID.labels) + GRID.top + GRID.bottom);

/** Grid leaving a square plot area, centered; labels sit to the right of the points. */
export function squareGrid(width: number, height: number) {
  const plot = Math.max(100, Math.min(width - GRID.left - GRID.labels, height - GRID.top - GRID.bottom));
  const extra = Math.max(0, width - GRID.left - GRID.labels - plot) / 2;
  return { left: GRID.left + extra, right: GRID.labels + extra, top: GRID.top, bottom: height - GRID.top - plot };
}

/**
 * The server: each axis just long enough for the points and a margin (`filledAxes` widens them to the plot). Its ticks
 * are left to ECharts (`mapAxis` without a step), round in any zoom window.
 */
export function fittedBounds(points: readonly { x: number; y: number }[]): MapWindow {
  const axis = (values: number[]) => {
    const [min, max] = extent(values);
    return [min - MARGIN, max + MARGIN] as const;
  };
  return { x: axis(points.map((p) => p.x)), y: axis(points.map((p) => p.y)) };
}

/** Height of the plot over its width, for one scale on both axes. */
const aspectOf = (axes: MapWindow) => (axes.y[1] - axes.y[0]) / (axes.x[1] - axes.x[0]);

/** A plot at most this much taller than wide: a server far taller (S4: 50 × 2 058 squares) is seen a band at a time. */
const MAX_ASPECT = 1.5;

/**
 * What the plot must hold of the server `full`: `full` itself, or for a very tall server, its top band as tall as
 * `MAX_ASPECT` allows. The axes still hold the whole server.
 */
export function plotShape(full: MapWindow): MapWindow {
  if (aspectOf(full) <= MAX_ASPECT) return full;
  return { x: full.x, y: [full.y[0], full.y[0] + (full.x[1] - full.x[0]) * MAX_ASPECT] };
}

/** Chart height for a width, so that the plot area has the shape of `axes` (`plotShape`). */
export function fittedHeight(width: number, maxHeight: number, axes: MapWindow): number {
  const plot = Math.max(100, width - GRID.left - FITTED_RIGHT) * aspectOf(plotShape(axes));
  return Math.min(maxHeight, Math.max(160, plot + GRID.top + GRID.bottom));
}

/** Grid of the server map: the plot takes the whole chart but the room of the coordinates. */
export const FILLED_GRID = { left: GRID.left, right: FITTED_RIGHT, top: GRID.top, bottom: GRID.bottom };

/** Height over width of the plot in a chart of this size. */
export function plotAspect({ width, height }: { width: number; height: number }): number {
  const { left, right, top, bottom } = FILLED_GRID;
  return Math.max(100, height - top - bottom) / Math.max(100, width - left - right);
}

const widened = ([from, to]: AxisRange, length: number): AxisRange => {
  const extra = Math.max(0, length - (to - from)) / 2;
  return [from - extra, to + extra];
};

/**
 * The axes of a plot of this `aspect` holding the whole `server` (`fittedBounds`) on one scale: empty squares on both
 * sides of a server narrower than the plot. A very tall server gets the width of its band (`plotShape`).
 */
export function filledAxes(server: MapWindow, aspect: number): MapWindow {
  const band = plotShape(server);
  const width = Math.max(band.x[1] - band.x[0], (band.y[1] - band.y[0]) / aspect);
  return { x: widened(server.x, width), y: widened(server.y, width * aspect) };
}

/** Smallest side of the window shown, in squares. */
const MIN_WINDOW = 10;

/** A window of this width around a point, on one scale, slid back inside `full`; `full` itself when as large. */
function windowAt(center: { x: number; y: number }, width: number, full: MapWindow, aspect: number): MapWindow {
  const height = width * aspect;
  // A hair less: the division then multiplication by the aspect may lose the last decimal.
  if (height >= full.y[1] - full.y[0] - 1e-6) return { x: full.x, y: full.y };
  const place = (middle: number, size: number, range: AxisRange) => {
    const from = Math.min(Math.max(middle - size / 2, range[0]), range[1] - size);
    return [from, from + size] as const;
  };
  return { x: place(center.x, width, full.x), y: place(center.y, height, full.y) };
}

/**
 * The window around `points` with the plot's `aspect`, so a zoom keeps one scale; inside `full` (`filledAxes`), and
 * `full` itself when it would be as large. On a very tall server, never more than a band.
 */
export function fittedWindow(points: readonly { x: number; y: number }[], full: MapWindow, aspect: number): MapWindow {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [xMin, xMax] = extent(xs);
  const [yMin, yMax] = extent(ys);
  const span = {
    x: Math.max(MIN_WINDOW, xMax - xMin + 2 * MARGIN),
    y: Math.max(MIN_WINDOW, yMax - yMin + 2 * MARGIN),
  };
  const width = Math.min(Math.max(span.x, span.y / aspect), full.x[1] - full.x[0]);
  const height = width * aspect;
  // Taller than a band (an alliance spread over S4): the stretch holding the most of them, not the empty middle.
  const [yLow, yHigh] = span.y > height + 1e-6 ? densestStretch(ys, height - 2 * MARGIN) : [yMin, yMax];
  return windowAt({ x: (xMax + xMin) / 2, y: (yHigh + yLow) / 2 }, width, full, aspect);
}

/** `window` in a plot whose shape changed: same middle, same width, one scale again. */
export function reshapedWindow({ x, y }: MapWindow, full: MapWindow, aspect: number): MapWindow {
  const width = Math.min(x[1] - x[0], full.x[1] - full.x[0]);
  return windowAt({ x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2 }, width, full, aspect);
}

/** The first and last of the most `values` within `size` of each other. */
function densestStretch(values: readonly number[], size: number): [number, number] {
  const sorted = Float64Array.from(values).sort();
  let best: [number, number] = [sorted[0] ?? 0, sorted[0] ?? 0];
  let bestCount = 0;
  let first = 0;
  for (let last = 0; last < sorted.length; last++) {
    const high = sorted[last] ?? 0;
    while ((sorted[first] ?? 0) < high - size) first++;
    if (last - first + 1 > bestCount) {
      bestCount = last - first + 1;
      best = [sorted[first] ?? 0, high];
    }
  }
  return best;
}

/** Whole coordinates of the server only: no « 69.5 » after a zoom, no « −5 », nothing past its last player. */
const coordinateLabel = (value: number, last: number) =>
  Number.isInteger(value) && value >= 0 && value <= last ? String(value) : "";

/**
 * A map axis: dashed grid, round ticks, coordinates as the game writes them. Without `step`, ECharts picks round ticks
 * itself, also in a zoom window that does not start on one (a fixed interval counts from the window's edge).
 * `last`: the last coordinate written, when the axis goes further than the server.
 */
export function mapAxis(range: AxisRange, step?: number, splitNumber = 8, last = Infinity) {
  return {
    type: "value",
    min: range[0],
    max: range[1],
    ...(step === undefined ? { splitNumber } : { interval: step }),
    // The window's edges are rarely round: only the ticks are written.
    minInterval: 1,
    splitLine: { lineStyle: { type: "dashed", opacity: 0.4 } },
    // At the edge of the plot, not through 0: a player at 0 stays off the line.
    axisLine: { onZero: false },
    axisLabel: {
      formatter: (value: number) => coordinateLabel(value, last),
      ...(step === undefined && { showMinLabel: false, showMaxLabel: false }),
    },
  };
}

// The wheel alone scrolls the page; Ctrl (or a trackpad pinch) + wheel zooms.
const ZOOM = { type: "inside", filterMode: "none", zoomOnMouseWheel: "ctrl", moveOnMouseWheel: false };

/** The zoom of each axis, by index (0 is x, 1 is y) and by id, as ECharts reports a zoom by hand. */
const ZOOM_AXES = ["x", "y"] as const;

/** Zoom on both axes: index 0 is x, 1 is y. */
export const MAP_ZOOM = [
  { ...ZOOM, id: ZOOM_AXES[0], xAxisIndex: 0 },
  { ...ZOOM, id: ZOOM_AXES[1], yAxisIndex: 0 },
];

/** One zoom as ECharts reports it (`datazoom` event): values when asked by the page, percent when made by hand. */
interface ZoomPart {
  dataZoomId?: string;
  dataZoomIndex?: number;
  start?: number;
  end?: number;
  startValue?: number;
  endValue?: number;
}

/**
 * The window shown once a `datazoom` event applies to `current`, both axes of `full` (the axes' range) being zoomed
 * by `MAP_ZOOM`. Read from the event rather than the grid: while ECharts rebuilds its grid, there is none to read.
 */
export function zoomedWindow(
  event: ZoomPart & { batch?: readonly ZoomPart[] | null },
  current: MapWindow,
  full: MapWindow,
): MapWindow {
  let window = current;
  for (const part of event.batch ?? [event]) {
    const axis =
      part.dataZoomId === undefined
        ? ZOOM_AXES[part.dataZoomIndex ?? -1]
        : ZOOM_AXES.find((id) => id === part.dataZoomId);
    if (!axis) continue;
    const [min, max] = full[axis];
    const at = (percent: number) => min + ((max - min) * percent) / 100;
    const range: AxisRange | null =
      part.startValue !== undefined && part.endValue !== undefined
        ? [part.startValue, part.endValue]
        : part.start !== undefined && part.end !== undefined
          ? [at(part.start), at(part.end)]
          : null;
    if (range) window = { ...window, [axis]: range };
  }
  return window;
}

/** About one tick every 70 pixels: a narrow map (a phone) gets fewer, readable ones. */
export const ticksFor = (pixels: number) => Math.max(3, Math.min(8, Math.round(pixels / 70)));
