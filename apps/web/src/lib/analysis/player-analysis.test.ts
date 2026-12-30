import { describe, expect, it } from "vitest";
import { playerAnalysisOf, type StoredFlood } from "./player-analysis";

const flood: StoredFlood = {
  since: new Date("2026-12-24T17:00:00Z"),
  at: new Date("2026-12-24T18:00:00Z"),
  victimId: 1,
  victimAlliance: "NX",
  amount: 107391,
  attackers: [2],
  candidates: [2, 3],
  alliance: "NX",
  sureness: "sure",
};
/** Today's alliances: everyone left NX since. */
const players = [
  { id: 1, pseudo: "Victim", alliance: "RB" },
  { id: 2, pseudo: "Attacker", alliance: "FUG" },
  { id: 3, pseudo: "Other", alliance: null },
];
const lineOf = (id: number, change: Partial<StoredFlood> = {}) =>
  playerAnalysisOf(id, { moves: [], floods: [{ ...flood, ...change }], players, days: 1 }).floods[0];

describe("the alliances of a player's floods", () => {
  it("are those of the moment for who took it", () => {
    expect(lineOf(1)).toMatchObject({
      direction: "lost",
      others: [{ id: 2, pseudo: "Attacker", alliance: "NX" }],
      alliance: "NX",
      inside: true,
    });
  });

  it("are those of the moment for the victim", () => {
    expect(lineOf(2)).toMatchObject({
      direction: "taken",
      others: [{ id: 1, pseudo: "Victim", alliance: "NX" }],
      alliance: "NX",
      inside: true,
    });
  });

  it("say none for a player who had none then", () => {
    expect(lineOf(1, { alliance: null })).toMatchObject({ others: [{ alliance: null }], alliance: null });
    expect(lineOf(2, { victimAlliance: null })).toMatchObject({ others: [{ alliance: null }], alliance: null });
  });

  it("are today's for several players who shared none: theirs were not kept", () => {
    expect(lineOf(1, { alliance: null, attackers: [2, 3], sureness: "combination" })).toMatchObject({
      others: [{ alliance: "FUG" }, { alliance: null }],
      alliance: null,
    });
  });
});
