import { describe, expect, it } from "vitest";
import { cornerToward, frontFacing, middleOf, ringByAngle } from "./worldLandmarks";

/** A building 20 m east to west and 10 m south to north, its south-west corner at the origin. */
const block = [0, 0, 20, 0, 20, 10, 0, 10, 0, 0];

describe("placing landmarks on their buildings", () => {
  it("finds the middle of an outline, not counting the repeated last point twice", () => {
    expect(middleOf(block)).toEqual([10, 5]);
  });

  it("finds the corner furthest in a direction, for Altgeld's tower", () => {
    const southEast: [number, number] = [Math.SQRT1_2, -Math.SQRT1_2];
    expect(cornerToward(block, southEast)).toEqual([20, 0]);
  });

  it("puts a porch in the middle of the front that faces the way asked", () => {
    const north = frontFacing(block, [0, 1]);
    expect(north.middle).toEqual([10, 10]);
    expect(north.width).toBe(20);
    // Walking along the front with the outside on the right means heading west.
    expect(north.along).toEqual([-1, 0]);
    const east = frontFacing(block, [1, 0]);
    expect(east.middle).toEqual([20, 5]);
    expect(east.width).toBe(10);
  });

  it("finds a ring's edge along evenly spaced lines out from its middle", () => {
    const square = [-10, -10, 10, -10, 10, 10, -10, 10, -10, -10];
    const points = ringByAngle(square, [0, 0], 8);
    expect(points).toHaveLength(16);
    // Due east first, then north-east to the corner.
    expect(points[0]).toBeCloseTo(10, 6);
    expect(points[1]).toBeCloseTo(0, 6);
    expect(points[2]).toBeCloseTo(10, 6);
    expect(points[3]).toBeCloseTo(10, 6);
  });

  it("measures the inside and outside of a stadium along the same lines", () => {
    const outside = [-50, -60, 50, -60, 50, 60, -50, 60, -50, -60];
    const inside = [-20, -40, 20, -40, 20, 40, -20, 40, -20, -40];
    const outer = ringByAngle(outside, [0, 0], 12);
    const inner = ringByAngle(inside, [0, 0], 12);
    for (let index = 0; index < 24; index += 2) {
      // Each outer point lies further out along the same line as its inner point.
      const outerAngle = Math.atan2(outer[index + 1], outer[index]);
      const innerAngle = Math.atan2(inner[index + 1], inner[index]);
      expect(outerAngle).toBeCloseTo(innerAngle, 6);
      expect(Math.hypot(outer[index], outer[index + 1])).toBeGreaterThan(
        Math.hypot(inner[index], inner[index + 1]),
      );
    }
  });
});
