import { describe, expect, it } from "vitest";
import { addLedge, emptyMeshData } from "./meshData";

/** A wall running east from the origin, facing south (outward is [0, -1]). */
const pointAlong = (distance: number, offset: number): [number, number] => [distance, -offset];

describe("a ledge standing out from a wall", () => {
  const data = emptyMeshData();
  addLedge(data, pointAlong, [0, -1], 1, 3, 2, 2.1, 0.15);
  const normals: number[][] = [];
  for (let vertex = 0; vertex < data.normals.length; vertex += 12) {
    normals.push(data.normals.slice(vertex, vertex + 3).map((value) => Math.round(value) + 0));
  }

  it("has a front, a top, an underside and two ends, and no back", () => {
    expect(data.positions.length / 3).toBe(20);
    expect(data.indices.length).toBe(30);
  });

  it("faces out of the wall, up, down and along it", () => {
    // In the scene, south is +z, up is +y, east is +x.
    expect(normals).toEqual([
      [0, 0, 1],
      [0, 1, 0],
      [0, -1, 0],
      [-1, 0, 0],
      [1, 0, 0],
    ]);
  });

  it("stands as far out as asked, between the heights asked", () => {
    const zs = data.positions.filter((_, index) => index % 3 === 2);
    const ys = data.positions.filter((_, index) => index % 3 === 1);
    expect(Math.max(...zs)).toBeCloseTo(0.15);
    expect(Math.min(...ys)).toBeCloseTo(2);
    expect(Math.max(...ys)).toBeCloseTo(2.1);
  });

  it("leaves out the faces it is told nobody sees", () => {
    const lean = emptyMeshData();
    addLedge(lean, pointAlong, [0, -1], 1, 3, 2, 2.1, 0.15, { bottom: false, startEnd: false });
    expect(lean.positions.length / 3).toBe(12);
  });
});
