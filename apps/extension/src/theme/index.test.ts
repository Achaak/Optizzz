import { describe, expect, it } from "vitest";
import { colorDistance, MIN_COLOR_DISTANCE } from "@optizzz/map/color-distance";
import { CHART_COLORS } from ".";

describe("CHART_COLORS", () => {
  it("keeps my alliance, the pacts and the wars apart from each other, colour blindness included", () => {
    const colors = [CHART_COLORS.member, ...CHART_COLORS.allies, ...CHART_COLORS.enemies];
    const tooClose = colors.flatMap((color, index) =>
      colors.slice(index + 1).filter((other) => colorDistance(color, other) < MIN_COLOR_DISTANCE),
    );
    expect(tooClose).toEqual([]);
  });
});
