import { describe, expect, it } from "vitest";
import { blockCells, createNavGrid, headingDownhill, measureDistances } from "./navField";

/** Follows the downhill way from a spot, a metre at a time, and says where it ended up. */
function follow(grid: ReturnType<typeof createNavGrid>, east: number, north: number, steps = 200) {
  let spot = { east, north };
  for (let step = 0; step < steps; step += 1) {
    const heading = headingDownhill(grid, spot.east, spot.north);
    if (heading === null) {
      break;
    }
    const radians = (heading * Math.PI) / 180;
    spot = { east: spot.east + Math.sin(radians), north: spot.north + Math.cos(radians) };
  }
  return spot;
}

describe("finding the way round buildings", () => {
  it("measures the way round a wall, not through it", () => {
    const grid = createNavGrid(0, 0, 50, 2);
    // A wall 40 m long, east to west, 10 m north of the target.
    blockCells(grid, { west: -20, south: 9, east: 20, north: 12 }, () => true);
    measureDistances(grid, 0, 0);
    const behindWall = grid.distance[Math.floor((20 - grid.south) / 2) * grid.columns + 25];
    expect(behindWall).toBeGreaterThan(30);
  });

  it("leads into a courtyard through its only opening", () => {
    const grid = createNavGrid(0, 0, 60, 2);
    // A building round a courtyard 20 m across, open only on its south side.
    blockCells(grid, { west: -20, south: -20, east: 20, north: 20 }, (east, north) => {
      const isCourtyard = Math.abs(east) < 10 && Math.abs(north) < 10;
      const isOpening = Math.abs(east) < 4 && north < 0;
      return !isCourtyard && !isOpening;
    });
    measureDistances(grid, 0, 0);
    // From the north side, the way round the building and in at the south.
    const end = follow(grid, 0, 40);
    expect(Math.hypot(end.east, end.north)).toBeLessThan(3);
  });

  it("gives no way off the grid", () => {
    const grid = createNavGrid(0, 0, 20, 2);
    measureDistances(grid, 0, 0);
    expect(headingDownhill(grid, 100, 0)).toBeNull();
  });
});
