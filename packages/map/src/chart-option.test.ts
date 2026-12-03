import { describe, expect, it } from "vitest";
import type { Player } from "@optizzz/game/exports";
import { buildServerMapOption, playerAt, SERIES, type ServerMapInput } from "./chart-option";
import type { Chip } from "./selection";

let nextId = 1;
const player = (pseudo: string, x: number, y: number, fields: Partial<Player> = {}): Player => ({
  id: nextId++,
  pseudo,
  alliance: null,
  masterPlayerId: null,
  x,
  y,
  field: 1000,
  grade: null,
  buildingScore: 0,
  technologyScore: 0,
  trophyScore: 0,
  onHoliday: false,
  isBanned: false,
  ...fields,
});

interface Series {
  data: { value: number[]; label?: { show?: boolean; formatter?: string } }[];
}

describe("server map option", () => {
  const me = player("Moi", 1, 1, { alliance: "MOI" });
  const a = player("A", 10, 10, { alliance: "EVO" });
  const b = player("B", 20, 10, { alliance: "EVO" });
  const solo = player("Solo", 40, 40, { masterPlayerId: a.id });
  const other = player("Autre", 30, 5);
  const banned = player("Banni", 50, 50, { isBanned: true });
  const chosenBanned = player("Banni choisi", 55, 50, { isBanned: true });
  const evo: Chip = { kind: "alliance", tag: "EVO", color: "#e" };
  const input = (pseudos: boolean): ServerMapInput => ({
    palette: {
      text: "#t",
      holiday: "#h",
      background: "#bg",
      selected: "#s",
      halo: "#halo",
      chips: ["#c"],
      allies: ["#al"],
      enemies: ["#en"],
    },
    players: [me, a, b, solo, other, banned, chosenBanned],
    highlighted: new Map<Player, Chip>([
      [me, { kind: "alliance", tag: "MOI", color: "#m" }],
      [a, evo],
      [b, evo],
      [solo, { kind: "player", id: solo.id, color: "#s" }],
      [chosenBanned, { kind: "player", id: chosenBanned.id, color: "#x" }],
    ]),
    me,
    reference: me,
    level: { level: 0, estimated: false },
    pseudos,
    focusedId: null,
    axes: { x: [0, 60], y: [0, 60] },
    size: { width: 600, height: 600 },
  });
  const series = (pseudos: boolean) => buildServerMapOption(input(pseudos)).series as Series[];

  it("draws every player in the background, the chosen ones over it and me apart", () => {
    const [background, chosen, mine] = series(true);
    expect(background?.data).toHaveLength(5);
    expect(chosen?.data.map((point) => point.label?.formatter)).toEqual(["A", "B", "⛓ Solo", "Banni choisi"]);
    expect(mine?.data[0]?.value).toEqual([1, 1]);
  });

  it("zoomed out, writes each alliance's tag instead of its members' pseudos, a lone player keeps theirs", () => {
    const [, chosen, , tags] = series(false);
    expect(chosen?.data.map((point) => point.label?.show)).toEqual([false, false, true, true]);
    expect(tags?.data).toEqual([{ value: [15, 10], label: { formatter: "EVO", color: "#e" } }]);
    expect(series(true)[SERIES.tags]?.data).toEqual([]);
  });

  it("forced, writes every chosen player's pseudo and no tag", () => {
    const [, chosen, , tags] = buildServerMapOption({ ...input(false), allNames: true }).series as Series[];
    expect(chosen?.data.map((point) => point.label?.show)).toEqual([true, true, true, true]);
    expect(tags?.data).toEqual([]);
  });

  it("can leave the other players of the server out", () => {
    const all = buildServerMapOption({ ...input(true), others: false }).series as Series[];
    expect(all[SERIES.background]?.data).toEqual([]);
    expect(all[SERIES.banned]?.data).toEqual([]);
    expect(all[SERIES.chosen]?.data).toHaveLength(4);
  });

  it("draws the banned apart, with a cross, chosen or not", () => {
    const all = series(true) as (Series & { symbol?: string })[];
    expect(all[SERIES.background]?.data).toHaveLength(5);
    expect(all[SERIES.banned]?.data).toEqual([
      [50, 50],
      [55, 50],
    ]);
    const cross = all[SERIES.banned]?.symbol;
    expect(cross).toMatch(/^path:/);
    const chosen = all[SERIES.chosen]?.data as ({ symbol?: string } | undefined)[];
    expect(chosen.map((point) => point?.symbol)).toEqual([undefined, undefined, undefined, cross]);
  });

  it("finds the player under a click in any series", () => {
    expect(playerAt(input(true), { seriesIndex: SERIES.background, dataIndex: 4 })).toBe(other);
    expect(playerAt(input(true), { seriesIndex: SERIES.chosen, dataIndex: 1 })).toBe(b);
    expect(playerAt(input(true), { seriesIndex: SERIES.me, dataIndex: 0 })).toBe(me);
    expect(playerAt(input(true), { seriesIndex: SERIES.banned, dataIndex: 1 })).toBe(chosenBanned);
    expect(playerAt(input(true), { seriesIndex: SERIES.tags, dataIndex: 0 })).toBeUndefined();
  });
});
