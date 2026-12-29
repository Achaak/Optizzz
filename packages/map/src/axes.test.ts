import { describe, expect, it } from "vitest";
import {
  bounds,
  chartHeightFor,
  fittedBounds,
  fittedHeight,
  FILLED_GRID,
  filledAxes,
  fittedWindow,
  plotAspect,
  reshapedWindow,
  plotShape,
  squareGrid,
  zoomedWindow,
  type MapWindow,
} from "./axes";

describe("map bounds", () => {
  const members = [
    { x: 55, y: 28 },
    { x: 35, y: 8 },
    { x: 30, y: 0 },
    { x: 110, y: 60 },
  ];

  it("gives both axes the same range, on round ticks, around every player", () => {
    const { x, y, step } = bounds(members);
    expect(x[1] - x[0]).toBe(y[1] - y[0]);
    for (const value of [...x, ...y]) expect(Math.abs(value % step)).toBe(0);
    for (const m of members) {
      expect(m.x).toBeGreaterThan(x[0]);
      expect(m.x).toBeLessThan(x[1]);
      expect(m.y).toBeGreaterThan(y[0]);
      expect(m.y).toBeLessThan(y[1]);
    }
  });

  it("never goes far below 0, coordinates are never negative", () => {
    const { y, step } = bounds(members);
    expect(y[0]).toBe(-step);
    expect(
      bounds([
        { x: 40, y: 40 },
        { x: 50, y: 45 },
      ]).y[0],
    ).toBeGreaterThanOrEqual(0);
  });
});

describe("square plot", () => {
  it("leaves a plot area as wide as it is high", () => {
    for (const width of [400, 900, 1400]) {
      const height = chartHeightFor(width, 640);
      const grid = squareGrid(width, height);
      expect(width - grid.left - grid.right).toBeCloseTo(height - grid.top - grid.bottom);
    }
  });
});

describe("map fitted to the server's shape", () => {
  const server = [
    { x: 0, y: 0 },
    { x: 104, y: 3 },
    { x: 50, y: 69 },
  ];

  it("gives each axis its own range, just around every player", () => {
    expect(fittedBounds(server)).toEqual({ x: [-2, 106], y: [-2, 71] });
  });

  const lengths = ({ x, y }: MapWindow) => ({ x: x[1] - x[0], y: y[1] - y[0] });

  it("fills the whole box on one scale, the server in the middle", () => {
    const bounds = fittedBounds(server);
    for (const size of [
      { width: 1160, height: 460 },
      { width: 360, height: 700 },
    ]) {
      const axes = filledAxes(bounds, plotAspect(size));
      const plot = {
        width: size.width - FILLED_GRID.left - FILLED_GRID.right,
        height: size.height - FILLED_GRID.top - FILLED_GRID.bottom,
      };
      expect(plot.width / lengths(axes).x).toBeCloseTo(plot.height / lengths(axes).y);
      expect(axes.x[0]).toBeLessThanOrEqual(bounds.x[0]);
      expect(axes.y[1]).toBeGreaterThanOrEqual(bounds.y[1]);
      expect(axes.x[0] + axes.x[1]).toBeCloseTo(bounds.x[0] + bounds.x[1]);
    }
  });

  it("is as tall as the server's shape asks, within the height allowed", () => {
    expect(fittedHeight(900, 400, fittedBounds(server))).toBe(400);
    expect(fittedHeight(900, 2000, fittedBounds(server))).toBeLessThan(900);
  });

  it("frames points with the plot's shape, inside the axes", () => {
    const aspect = 0.4;
    const full = filledAxes(fittedBounds(server), aspect);
    const frame = fittedWindow(
      [
        { x: 10, y: 10 },
        { x: 12, y: 30 },
      ],
      full,
      aspect,
    );
    expect(lengths(frame).y / lengths(frame).x).toBeCloseTo(aspect);
    expect(frame.y[0]).toBeLessThanOrEqual(8);
    expect(frame.y[1]).toBeGreaterThanOrEqual(32);
    // Near an edge, the window slides back inside rather than past it.
    expect(fittedWindow([{ x: 50, y: 70 }], full, aspect).y[1]).toBe(71);
    // A lone player keeps some squares around, however flat the plot.
    expect(lengths(fittedWindow([{ x: 50, y: 30 }], full, 0.2)).y).toBeCloseTo(10);
    // As tall as the server: the whole server.
    expect(fittedWindow(server, full, aspect)).toEqual(full);
  });

  it("keeps the middle and the width of a window when the plot changes shape", () => {
    const full = filledAxes(fittedBounds(server), 0.5);
    const window = reshapedWindow({ x: [20, 60], y: [20, 36] }, full, 0.5);
    expect(window).toEqual({ x: [20, 60], y: [18, 38] });
  });
});

describe("a very tall server (S4: 50 × 2 058 squares)", () => {
  const server: MapWindow = { x: [-4, 50], y: [-2, 2060] };
  const full = filledAxes(server, 1.5);

  it("shows a band at most 1.5 times taller than wide, the axes still holding the whole server", () => {
    expect(plotShape(server)).toEqual({ x: [-4, 50], y: [-2, 79] });
    expect(plotShape({ x: [0, 100], y: [0, 74] })).toEqual({ x: [0, 100], y: [0, 74] });
    expect(full).toEqual(server);
    // A wide plot: the band's height, empty squares on both sides.
    expect(filledAxes(server, 0.5)).toEqual({ x: [-58, 104], y: [-2, 2060] });
  });

  it("opens on a band around the players, never on the whole needle", () => {
    const window = fittedWindow(
      [
        { x: 0, y: 1000 },
        { x: 40, y: 1010 },
      ],
      full,
      1.5,
    );
    expect(window.x).toEqual([-2, 42]);
    expect(window.y[1] - window.y[0]).toBeCloseTo(66);
    expect(window.y[0]).toBeLessThan(1000);
    expect(window.y[1]).toBeGreaterThan(1010);
  });

  it("frames the band holding most of a selection too tall for one (an alliance spread over the server)", () => {
    const row = (y: number, count: number) => Array.from({ length: count }, (_, i) => ({ x: 3 + i, y }));
    const window = fittedWindow([...row(106, 30), ...row(250, 10), { x: 5, y: 1127 }, { x: 6, y: 1246 }], full, 1.5);
    expect(window.x).toEqual(full.x);
    expect(window.y[1] - window.y[0]).toBeCloseTo(81);
    expect(window.y[0]).toBeLessThan(106);
    expect(window.y[1]).toBeGreaterThan(106);
  });

  it("keeps the whole of a dense stretch rather than its first player", () => {
    const window = fittedWindow(
      [{ x: 1, y: 0 }, ...[700, 720, 740, 760].map((y) => ({ x: 10, y })), { x: 1, y: 2000 }],
      full,
      1.5,
    );
    expect(window.y[0]).toBeLessThan(700);
    expect(window.y[1]).toBeGreaterThan(760);
  });
});

describe("the window a zoom leaves", () => {
  const full: MapWindow = { x: [-4, 50], y: [-2, 2060] };
  const current: MapWindow = { x: [-4, 50], y: [600, 681] };

  it("reads the values a request asked for", () => {
    expect(zoomedWindow({ dataZoomIndex: 1, startValue: 100, endValue: 181 }, current, full)).toEqual({
      x: [-4, 50],
      y: [100, 181],
    });
  });

  it("reads a zoom by hand, in percent of each axis", () => {
    const event = {
      batch: [
        { dataZoomId: "x", start: 25, end: 75 },
        { dataZoomId: "y", start: 0, end: 50 },
      ],
    };
    expect(zoomedWindow(event, current, full)).toEqual({ x: [9.5, 36.5], y: [-2, 1029] });
  });

  it("reads a reset to the whole server", () => {
    expect(zoomedWindow({ dataZoomIndex: 0, start: 0, end: 100 }, current, full)).toEqual(current);
    expect(zoomedWindow({ dataZoomIndex: 1, start: 0, end: 100 }, current, full)).toEqual(full);
  });

  it("keeps the current window for what it cannot read", () => {
    expect(zoomedWindow({ dataZoomId: "other", start: 10, end: 20 }, current, full)).toEqual(current);
    expect(zoomedWindow({}, current, full)).toEqual(current);
  });
});

describe("a server of 216 000 players", () => {
  it("is measured without overflowing the stack", () => {
    const players = Array.from({ length: 216_654 }, (_, i) => ({ x: i % 50, y: Math.floor(i / 105) }));
    expect(fittedBounds(players)).toEqual({ x: [-2, 51], y: [-2, 2065] });
    expect(fittedWindow(players, fittedBounds(players), 1.5).x).toEqual([-2, 51]);
  });
});
