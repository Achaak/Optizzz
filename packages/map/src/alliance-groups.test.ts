import { describe, expect, it } from "vitest";
import type { Alliance } from "@optizzz/game/exports";
import { allianceGroups } from "./alliance-groups";

const alliance = (tag: string, totalField: number, diplomacy: Partial<Alliance["diplomacy"]> = {}): Alliance => ({
  tag,
  name: `Les ${tag}`,
  playersCount: 1,
  totalField,
  totalBuildingScore: 0,
  totalTechnologyScore: 0,
  totalTrophyScore: 0,
  diplomacy: { pacts: [], wars: [], ...diplomacy },
});

const alliances = [
  alliance("PETITE", 10),
  alliance("MOI", 50, {
    pacts: [
      { tag: "AMI", name: "PNA ", description: "" },
      { tag: "GRANDAMI", name: "", description: "" },
    ],
  }),
  alliance("AMI", 20),
  alliance("GRANDAMI", 90),
  alliance("GRANDE", 100),
  alliance("RIVALE", 30, { wars: ["moi"] }),
];

const summary = (...args: Parameters<typeof allianceGroups>) =>
  allianceGroups(...args).map(({ kind, entries }) => [kind, ...entries.map((e) => [e.alliance.tag, e.relation])]);

describe("allianceGroups", () => {
  it("puts my alliance, its pacts and its wars first, each group by decreasing TDC", () => {
    expect(summary(alliances, "MOI")).toEqual([
      ["mine", ["MOI", null]],
      ["pacts", ["GRANDAMI", "Pacte"], ["AMI", "PNA"]],
      ["wars", ["RIVALE", "Guerre subie"]],
      ["others", ["GRANDE", null], ["PETITE", null]],
    ]);
  });

  it("is the ranking alone without an alliance", () => {
    expect(summary(alliances, null)).toHaveLength(1);
  });

  it("searches tags and names, without case nor accents", () => {
    expect(summary(alliances, "MOI", "lés grand")).toEqual([
      ["pacts", ["GRANDAMI", "Pacte"]],
      ["others", ["GRANDE", null]],
    ]);
  });
});
