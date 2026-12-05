import { describe, expect, it } from "vitest";
import { PROPS } from "./worldFurniture";

describe("street furniture shapes", () => {
  // Regression: a planter's round shrub could not be merged with its square box, which
  // stopped the whole campus from loading.
  it("all build into one shape each, with a colour for every corner", () => {
    for (const [name, build] of Object.entries(PROPS)) {
      const shape = build();
      expect(shape, name).not.toBeNull();
      const corners = shape.getAttribute("position").count;
      expect(corners, name).toBeGreaterThan(0);
      expect(shape.getAttribute("color").count, name).toBe(corners);
    }
  });
});
