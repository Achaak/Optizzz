import { describe, expect, it } from "vitest";
import { withinReach } from "./reach";

describe("withinReach", () => {
  const kept = (reach: Parameters<typeof withinReach>[2]) =>
    [333, 334, 499, 500, 1000, 2000, 2001, 2999, 3000].filter((field) => withinReach(field, 1000, reach));

  it("keeps whom I may attack: from 50 % of my TDC to 300 %, excluded", () => {
    expect(kept("mine")).toEqual([500, 1000, 2000, 2001, 2999]);
  });

  it("keeps who may attack me: the same rule from their side", () => {
    expect(kept("theirs")).toEqual([334, 499, 500, 1000, 2000]);
  });

  it("keeps everyone otherwise", () => {
    expect(kept("all")).toHaveLength(9);
  });
});
