import { describe, expect, it } from "vitest";
import { pushUpwardTriangle } from "./meshWinding";

/** The upward part of the direction a triangle faces, from the order of its corners. */
function upwardFacing(positions: number[], [a, b, c]: number[]): number {
  const corner = (index: number) => positions.slice(index * 3, index * 3 + 3);
  const [ax, , az] = corner(a);
  const [bx, , bz] = corner(b);
  const [cx, , cz] = corner(c);
  return (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
}

describe("pushUpwardTriangle", () => {
  // Three corners on the ground: the origin, one metre east, and one metre south.
  const positions = [0, 0, 0, 1, 0, 0, 0, 0, 1];

  it("keeps a triangle that already faces up", () => {
    const indices: number[] = [];
    pushUpwardTriangle(positions, indices, 0, 2, 1);
    expect(indices).toEqual([0, 2, 1]);
    expect(upwardFacing(positions, indices)).toBeGreaterThan(0);
  });

  it("turns round a triangle that faces down", () => {
    const indices: number[] = [];
    pushUpwardTriangle(positions, indices, 0, 1, 2);
    expect(indices).toEqual([0, 2, 1]);
    expect(upwardFacing(positions, indices)).toBeGreaterThan(0);
  });

  it("adds to the triangles already there", () => {
    const indices = [7, 8, 9];
    pushUpwardTriangle(positions, indices, 0, 1, 2);
    expect(indices).toHaveLength(6);
    expect(indices.slice(0, 3)).toEqual([7, 8, 9]);
  });
});
