import { describe, expect, it } from "vitest";
import { ICE_CELL_METERS, iceAt } from "./ice";

describe("icy patches", () => {
  it("cover a small share of the roads, in patches, not everywhere", () => {
    let icy = 0;
    let samples = 0;
    for (let east = -500; east < 500; east += 1.3) {
      for (let north = -500; north < 500; north += 1.3) {
        samples += 1;
        icy += Number(iceAt(east, north) > 0.5);
      }
    }
    expect(icy / samples).toBeGreaterThan(0.005);
    expect(icy / samples).toBeLessThan(0.08);
  });

  it("are the same every time, and solid in the middle with a soft edge", () => {
    // Find a patch, then check its middle is fully icy and well away from it is not.
    let found: [number, number] | null = null;
    for (let east = 0; east < 2000 && !found; east += 0.5) {
      if (iceAt(east, 3.5) === 1) {
        found = [east, 3.5];
      }
    }
    expect(found).not.toBeNull();
    const [east, north] = found as [number, number];
    expect(iceAt(east, north)).toBe(1);
    expect(iceAt(east + ICE_CELL_METERS * 0.5 + 4, north + 40)).toBeLessThan(1);
  });
});
