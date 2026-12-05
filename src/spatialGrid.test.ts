import { describe, expect, it } from "vitest";
import { createSpatialGrid } from "./spatialGrid";

function near(
  grid: ReturnType<typeof createSpatialGrid>,
  east: number,
  north: number,
  meters: number,
) {
  const found: number[] = [];
  grid.forEachNear(east, north, meters, (id) => {
    found.push(id);
  });
  return found.sort((a, b) => a - b);
}

describe("the grid for finding what is near a spot", () => {
  it("finds things in the cells a circle touches, and not those far away", () => {
    const grid = createSpatialGrid(10);
    grid.insert(1, 5, 5);
    grid.insert(2, 14, 5);
    grid.insert(3, 95, 95);
    grid.insert(4, -3, -3);
    expect(near(grid, 6, 6, 5)).toEqual([1, 2]);
    expect(near(grid, 0, 0, 2)).toEqual([1, 4]);
    expect(near(grid, 90, 90, 6)).toEqual([3]);
    expect(near(grid, 50, 50, 5)).toEqual([]);
  });

  it("is empty after being cleared, and can be filled again", () => {
    const grid = createSpatialGrid(10);
    grid.insert(1, 5, 5);
    grid.clear();
    expect(near(grid, 5, 5, 5)).toEqual([]);
    grid.insert(7, 5, 5);
    expect(near(grid, 5, 5, 5)).toEqual([7]);
  });

  it("stops looking as soon as the visitor says it has what it wants", () => {
    const grid = createSpatialGrid(10);
    grid.insert(1, 1, 1);
    grid.insert(2, 2, 2);
    grid.insert(3, 3, 3);
    let visits = 0;
    grid.forEachNear(2, 2, 3, () => {
      visits += 1;
      return true;
    });
    expect(visits).toBe(1);
  });
});
