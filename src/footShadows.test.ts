import { Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createFootShadows, shadowDarkness } from "./footShadows";

describe("soft shadows under people's feet", () => {
  it("are darkest in the middle and fade smoothly to nothing at the edge", () => {
    expect(shadowDarkness(0)).toBe(1);
    expect(shadowDarkness(0.5)).toBeCloseTo(0.5);
    expect(shadowDarkness(1)).toBe(0);
    expect(shadowDarkness(1.4)).toBe(0);
    for (let at = 0; at < 1; at += 0.1) {
      expect(shadowDarkness(at + 0.1)).toBeLessThanOrEqual(shadowDarkness(at));
    }
  });

  it("lie just above the ground, under where the person stands, the size asked", () => {
    const shadows = createFootShadows(2);
    shadows.place(1, new Vector3(5, 3, -2), 0, 0.9, 1.2);
    const matrix = new Matrix4();
    shadows.mesh.getMatrixAt(1, matrix);
    const position = new Vector3().setFromMatrixPosition(matrix);
    expect(position.x).toBeCloseTo(5);
    expect(position.y).toBeCloseTo(3.02);
    expect(position.z).toBeCloseTo(-2);
    const scale = new Vector3().setFromMatrixScale(matrix);
    expect(scale.x).toBeCloseTo(0.9);
    expect(scale.z).toBeCloseTo(1.2);
  });

  it("are hidden until placed, and when taken away", () => {
    const shadows = createFootShadows(1);
    const matrix = new Matrix4();
    shadows.mesh.getMatrixAt(0, matrix);
    expect(new Vector3().setFromMatrixScale(matrix).length()).toBe(0);
    shadows.place(0, new Vector3(), 0, 1, 1);
    shadows.place(0, null, 0, 1, 1);
    shadows.mesh.getMatrixAt(0, matrix);
    expect(new Vector3().setFromMatrixScale(matrix).length()).toBe(0);
  });
});
