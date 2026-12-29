import { describe, expect, it } from "vitest";
import type { Alliance, Player } from "@optizzz/game/exports";
import {
  addChip,
  highlightedPlayers,
  initialChips,
  needsBanned,
  searchSuggestions,
  shownPlayers,
  type Chip,
} from "./selection";

let nextId = 1;
const player = (pseudo: string, fields: Partial<Player> = {}): Player => ({
  id: nextId++,
  pseudo,
  alliance: null,
  masterPlayerId: null,
  x: 0,
  y: 0,
  field: 1000,
  grade: null,
  buildingScore: 0,
  technologyScore: 0,
  trophyScore: 0,
  onHoliday: false,
  isBanned: false,
  ...fields,
});

const alliance = (tag: string, name = tag, playersCount = 1): Alliance => ({
  tag,
  name,
  playersCount,
  totalField: 0,
  totalBuildingScore: 0,
  totalTechnologyScore: 0,
  totalTrophyScore: 0,
  diplomacy: { pacts: [], wars: [] },
});

describe("searchSuggestions", () => {
  const players = [
    player("Élodie", { alliance: "ANGE" }),
    player("Melodie"),
    player("Banni", { isBanned: true }),
    player("Angelo"),
  ];
  const shown = shownPlayers(players, false);
  const alliances = [alliance("ANGE", "Les anges", 12), alliance("Evo", "Évolution")];

  it("ignores case and accents, prefixes first", () => {
    const labels = searchSuggestions("elod", shown, alliances, []).map((s) => s.label);
    expect(labels).toEqual(["Élodie", "Melodie"]);
  });

  it("finds alliances by tag or name, and players, the banned only when shown", () => {
    expect(searchSuggestions("ange", shown, alliances, []).map((s) => s.target)).toEqual([
      { kind: "alliance", tag: "ANGE" },
      { kind: "player", id: players[3]?.id },
    ]);
    expect(searchSuggestions("evolu", shown, alliances, []).map((s) => s.label)).toEqual(["Evo"]);
    expect(searchSuggestions("ban", shown, alliances, [])).toEqual([]);
    expect(searchSuggestions("ban", shownPlayers(players, true), alliances, [])).toEqual([
      { target: { kind: "player", id: players[2]?.id }, label: "Banni", detail: "sans alliance · 0 ; 0 · banni" },
    ]);
  });

  it("leaves out what is already chosen, and gives at most `limit`", () => {
    const chips: Chip[] = [{ kind: "alliance", tag: "ANGE", color: "#000" }];
    expect(searchSuggestions("ange", shown, alliances, chips).map((s) => s.label)).toEqual(["Angelo"]);
    expect(searchSuggestions("e", shown, alliances, [], 2)).toHaveLength(2);
    expect(searchSuggestions("  ", shown, alliances, [])).toEqual([]);
  });

  it("offers the players without an alliance as one chip, counting them", () => {
    const [first] = searchSuggestions("sans al", shown, alliances, []);
    expect(first).toEqual({ target: { kind: "unaffiliated" }, label: "Sans alliance", detail: "2 joueurs" });
    expect(searchSuggestions("sans al", shownPlayers(players, true), alliances, [])[0]?.detail).toBe("3 joueurs");
    const chips: Chip[] = [{ kind: "unaffiliated", color: "#000" }];
    expect(searchSuggestions("sans al", shown, alliances, chips)).toEqual([]);
  });
});

describe("needsBanned", () => {
  const veil = [player("V1", { alliance: "VEIL", isBanned: true }), player("V2", { alliance: "veil", isBanned: true })];
  const evo = [player("E1", { alliance: "EVO" }), player("E2", { alliance: "EVO", isBanned: true })];
  const all = [...veil, ...evo];

  it("asks for the banned when a chip stands for none but them", () => {
    expect(needsBanned([{ kind: "alliance", tag: "VEIL" }], all)).toBe(true);
    expect(needsBanned([{ kind: "player", id: evo[1]?.id ?? 0 }], all)).toBe(true);
  });

  it("does not when each chip has someone not banned, or no one at all", () => {
    expect(needsBanned([{ kind: "alliance", tag: "EVO" }], all)).toBe(false);
    expect(needsBanned([{ kind: "alliance", tag: "NONE" }], all)).toBe(false);
    expect(needsBanned([], all)).toBe(false);
  });
});

describe("addChip", () => {
  const palette = ["#0a5fa8", "#9cc9ef"];

  it("gives the first colour of the palette no chip uses, and adds a target only once", () => {
    let chips = addChip([], { kind: "alliance", tag: "EVO" }, palette);
    chips = addChip(chips, { kind: "player", id: 3 }, palette);
    chips = addChip(chips, { kind: "alliance", tag: "EVO" }, palette);
    expect(addChip(addChip([], { kind: "unaffiliated" }, palette), { kind: "unaffiliated" }, palette)).toHaveLength(1);
    expect(chips).toEqual([
      { kind: "alliance", tag: "EVO", color: "#0a5fa8" },
      { kind: "player", id: 3, color: "#9cc9ef" },
    ]);
  });

  it("past the palette, gives each chip a shade of its own", () => {
    const four = ["#0a5fa8", "#9cc9ef", "#102a55", "#5aa9e6"];
    let chips: Chip[] = [];
    for (let id = 1; id <= 12; id++) chips = addChip(chips, { kind: "player", id }, four);
    expect(new Set(chips.map((chip) => chip.color)).size).toBe(12);
    expect(chips.slice(0, 4).map((chip) => chip.color)).toEqual(four);
    expect(chips.every((chip) => /^#[0-9a-f]{6}$/.test(chip.color))).toBe(true);
  });

  it("skips a colour that looks like one already on the map", () => {
    const chips: Chip[] = [{ kind: "player", id: 1, color: "#0b60a9" }];
    expect(addChip(chips, { kind: "player", id: 2 }, palette).at(-1)?.color).toBe("#9cc9ef");
  });
});

describe("initialChips", () => {
  const stored: Chip[] = [{ kind: "alliance", tag: "EVO", color: "#112233" }];
  const mine = { tag: "ANGE", color: "#0a5fa8" };
  const palette = ["#b88600", "#7d4800"];

  it("starts with my alliance, then keeps what was chosen last", () => {
    expect(initialChips(null, mine, null, palette)).toEqual([{ kind: "alliance", tag: "ANGE", color: "#0a5fa8" }]);
    expect(initialChips(stored, mine, null, palette)).toEqual(stored);
    expect(initialChips(null, null, null, palette)).toEqual([]);
  });

  it("opened on a target: my alliance and that target, whatever was chosen last", () => {
    const chips = initialChips(stored, mine, { kind: "player", id: 7 }, palette);
    expect(
      chips.map((chip) => (chip.kind === "player" ? chip.id : chip.kind === "alliance" ? chip.tag : null)),
    ).toEqual(["ANGE", 7]);
    expect(chips.map((chip) => chip.kind)).toEqual(["alliance", "player"]);
    expect(initialChips(stored, mine, { kind: "alliance", tag: "ange" }, palette)).toHaveLength(1);
  });
});

describe("highlightedPlayers", () => {
  it("colours each chosen player by its chip, a player's own chip over its alliance's, the banned when shown", () => {
    const a = player("A", { alliance: "EVO" });
    const b = player("B", { alliance: "EVO" });
    const banned = player("C", { alliance: "evo", isBanned: true });
    const chips: Chip[] = [
      { kind: "player", id: b.id, color: "#b" },
      { kind: "alliance", tag: "Evo", color: "#e" },
    ];
    const all = [a, b, banned, player("D")];
    const highlighted = highlightedPlayers(chips, shownPlayers(all, false));
    expect([...highlighted].map(([p, chip]) => [p.pseudo, chip.color])).toEqual([
      ["A", "#e"],
      ["B", "#b"],
    ]);
    expect([...highlightedPlayers(chips, shownPlayers(all, true)).keys()].map((p) => p.pseudo)).toEqual([
      "A",
      "B",
      "C",
    ]);
  });

  it("leaves in grey the players a chip's filter rules out, not those of a player's own chip", () => {
    const small = player("Small", { alliance: "EVO", field: 500 });
    const big = player("Big", { alliance: "EVO", field: 20_000 });
    const loner = player("Loner", { field: 100 });
    const chosen = player("Chosen", { field: 100 });
    const filter = { field: { min: 10_000, max: null } };
    const chips: Chip[] = [
      { kind: "alliance", tag: "EVO", color: "#e", filter },
      { kind: "unaffiliated", color: "#u", filter },
      { kind: "player", id: chosen.id, color: "#c" },
    ];
    const highlighted = highlightedPlayers(chips, [small, big, loner, chosen]);
    expect([...highlighted.keys()].map((p) => p.pseudo)).toEqual(["Big", "Chosen"]);
  });

  it("colours the players without an alliance with the « Sans alliance » chip", () => {
    const a = player("A", { alliance: "EVO" });
    const b = player("B");
    const c = player("C");
    const chips: Chip[] = [
      { kind: "unaffiliated", color: "#u" },
      { kind: "player", id: c.id, color: "#c" },
    ];
    const highlighted = highlightedPlayers(chips, shownPlayers([a, b, c, player("D", { isBanned: true })], false));
    expect([...highlighted].map(([p, chip]) => [p.pseudo, chip.color])).toEqual([
      ["B", "#u"],
      ["C", "#c"],
    ]);
  });
});
