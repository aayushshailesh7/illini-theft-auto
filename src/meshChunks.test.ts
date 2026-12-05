import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { chunkGeometry, splitIntoChunks } from "./meshChunks";

/** Small flat triangles in a row along x, from 0 to `length` metres, `count` of them. */
function rowOfTriangles(count: number, length: number): BufferGeometry {
  const positions: number[] = [];
  for (let triangle = 0; triangle < count; triangle += 1) {
    const x = (triangle / count) * length;
    positions.push(x, 0, 0, x + 0.1, 0, 0, x, 0, 0.1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return geometry;
}

describe("splitting a mesh that covers the map into squares", () => {
  it("gives each square its own triangles, sharing the vertices, with its own bounds", () => {
    const geometry = rowOfTriangles(6000, 1000);
    const pieces = chunkGeometry(geometry, 250);
    expect(pieces).toHaveLength(4);
    // Every triangle is in exactly one piece.
    expect(pieces.reduce((sum, piece) => sum + (piece.index?.count ?? 0), 0)).toBe(6000 * 3);
    for (const piece of pieces) {
      expect(piece.getAttribute("position")).toBe(geometry.getAttribute("position"));
      expect(piece.boundingSphere?.radius).toBeLessThan(130);
    }
  });

  it("leaves small meshes, and meshes all in one square, whole", () => {
    expect(chunkGeometry(rowOfTriangles(100, 1000), 250)).toEqual([]);
    expect(chunkGeometry(rowOfTriangles(6000, 100), 250)).toEqual([]);
  });

  it("draws details marked as near-only only within their reach of the camera", () => {
    const root = new Group();
    const mesh = new Mesh(rowOfTriangles(6000, 1000), new MeshBasicMaterial());
    mesh.userData.reachMeters = 200;
    root.add(mesh);
    const chunks = splitIntoChunks(root, 500);
    // Cut finer than the 500 m asked for: into squares of half the reach.
    expect(mesh.children).toHaveLength(10);
    chunks.showNear(new Vector3(0, 0, 0));
    const shown = mesh.children.filter((piece) => piece.visible);
    expect(shown.length).toBeGreaterThanOrEqual(2);
    expect(shown.length).toBeLessThanOrEqual(3);
    chunks.showNear(new Vector3(1000, 0, 0));
    expect(mesh.children[0].visible).toBe(false);
  });

  it("puts the pieces under the mesh, which is no longer drawn itself, but still hides them", () => {
    const root = new Group();
    const mesh = new Mesh(rowOfTriangles(6000, 1000), new MeshBasicMaterial());
    mesh.castShadow = true;
    root.add(mesh);
    splitIntoChunks(root, 250);
    expect(mesh.children).toHaveLength(4);
    expect(mesh.layers.mask).toBe(0);
    for (const piece of mesh.children) {
      expect(piece.layers.mask).toBe(1);
      expect(piece.castShadow).toBe(true);
    }
  });
});
