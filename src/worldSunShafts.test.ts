import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { sunOnScreen } from "./worldSunShafts";

/** A camera at eye height looking north (towards -z in the scene). */
function camera(): PerspectiveCamera {
  const view = new PerspectiveCamera(60, 16 / 9, 0.5, 5000);
  view.position.set(0, 1.7, 0);
  view.lookAt(0, 1.7, -10);
  return view;
}

describe("where the sun is in the picture, for its beams of light", () => {
  it("is in the middle when the camera looks straight at it, with beams at full strength", () => {
    const sun = sunOnScreen(camera(), new Vector3(0, 0, -1));
    expect(sun.x).toBeCloseTo(0.5);
    expect(sun.y).toBeCloseTo(0.5);
    expect(sun.showing).toBe(1);
  });

  it("is high in the picture when the sun is up ahead", () => {
    const sun = sunOnScreen(camera(), new Vector3(0, 0.4, -1));
    expect(sun.y).toBeGreaterThan(0.7);
    expect(sun.showing).toBe(1);
  });

  it("has no beams once the sun is behind the camera", () => {
    expect(sunOnScreen(camera(), new Vector3(0, 0.3, 1)).showing).toBe(0);
  });

  it("fades the beams out as the sun leaves the side of the picture", () => {
    const justOff = sunOnScreen(camera(), new Vector3(1.4, 0, -1));
    const farOff = sunOnScreen(camera(), new Vector3(1, 0, -0.15));
    expect(justOff.showing).toBeGreaterThan(0);
    expect(justOff.showing).toBeLessThan(1);
    expect(farOff.showing).toBe(0);
  });
});
