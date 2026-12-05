import { describe, expect, it } from "vitest";
import {
  createJunctionTest,
  crosswalkBars,
  findJunctions,
  placeFurniture,
  pointsAlong,
  treesLiningPaths,
} from "./streetFurniture";
import type { Road } from "./worldData";

/** A main road running east, crossed at east = 100 by a street running north. */
const roads: Road[] = [
  { kind: "major", width: 12, isOneWay: false, points: [0, 0, 100, 0, 200, 0] },
  { kind: "street", width: 8, isOneWay: false, points: [100, -100, 100, 0, 100, 100] },
  { kind: "path", width: 2.2, isOneWay: false, points: [0, 50, 200, 50] },
];

describe("street furniture", () => {
  it("steps along a line at even spacing, round its corners", () => {
    const points = pointsAlong([0, 0, 10, 0, 10, 10], 5, 0);
    expect(points.map((point) => [point.east, point.north])).toEqual([
      [0, 0],
      [5, 0],
      [10, 0],
      [10, 5],
      [10, 10],
    ]);
  });

  it("finds where streets meet, and notes a main road there", () => {
    const junctions = findJunctions(roads);
    expect(junctions).toEqual([{ east: 100, north: 0, hasMainRoad: true }]);
    const isNear = createJunctionTest(junctions);
    expect(isNear(103, 2)).toBe(true);
    expect(isNear(150, 0)).toBe(false);
  });

  it("puts lamp posts beside the road, not in it, and none in the junction", () => {
    const { lampPosts } = placeFurniture(roads, findJunctions(roads));
    expect(lampPosts.length).toBeGreaterThan(5);
    for (const lamp of lampPosts) {
      const besideMainRoad = Math.abs(Math.abs(lamp.north) - 6.8) < 0.01;
      const besideStreet = Math.abs(Math.abs(lamp.east - 100) - 4.8) < 0.01;
      expect(besideMainRoad || besideStreet).toBe(true);
      expect(Math.hypot(lamp.east - 100, lamp.north)).toBeGreaterThan(9);
    }
  });

  it("lights footpaths with lamps only inside the areas asked for", () => {
    const path: Road = { kind: "path", width: 2.2, isOneWay: false, points: [0, 50, 200, 50] };
    const withLamps = placeFurniture([path], [], [{ west: 0, south: 0, east: 100, north: 100 }]);
    expect(withLamps.lampPosts.length).toBeGreaterThan(2);
    for (const lamp of withLamps.lampPosts) {
      expect(lamp.east).toBeLessThan(100);
      expect(Math.abs(lamp.north - 50)).toBeCloseTo(1.7, 6);
    }
    expect(placeFurniture([path], []).lampPosts).toEqual([]);
  });

  it("puts benches beside paths and a bin next to some of them", () => {
    const { benches, trashCans } = placeFurniture(roads, findJunctions(roads));
    expect(benches.length).toBeGreaterThan(2);
    expect(benches.every((bench) => Math.abs(Math.abs(bench.north - 50) - 2.1) < 0.01)).toBe(true);
    expect(trashCans.length).toBe(Math.ceil(benches.length / 2));
  });

  it("paints zebra crossings across the roads leading into a junction with a main road", () => {
    const bars = crosswalkBars(roads, findJunctions(roads));
    // Four arms, each with bars across its width.
    expect(bars.length).toBeGreaterThan(16);
    for (const bar of bars) {
      const middleEast = bar.reduce((sum, [east]) => sum + east, 0) / 4;
      const middleNorth = bar.reduce((sum, [, north]) => sum + north, 0) / 4;
      expect(Math.hypot(middleEast - 100, middleNorth)).toBeGreaterThan(5);
      expect(Math.hypot(middleEast - 100, middleNorth)).toBeLessThan(15);
    }
  });

  it("lines paths with trees on both sides, only inside the given area and where clear", () => {
    const area = { west: 0, south: 0, east: 100, north: 100 };
    const trees = treesLiningPaths(roads, area, (east) => east < 80);
    // Every 20 m on both sides of the path, from 10 m to 70 m along.
    expect(trees.length / 2).toBe(8);
    for (let index = 0; index < trees.length; index += 2) {
      expect(trees[index]).toBeLessThan(80);
      expect(Math.abs(Math.abs(trees[index + 1] - 50) - 4.3)).toBeLessThan(0.01);
      // Spaced out, so a lawn with paths stays a lawn and does not become a wood.
      for (let other = index + 2; other < trees.length; other += 2) {
        const apart = Math.hypot(trees[index] - trees[other], trees[index + 1] - trees[other + 1]);
        expect(apart).toBeGreaterThan(8.5);
      }
    }
  });
});
