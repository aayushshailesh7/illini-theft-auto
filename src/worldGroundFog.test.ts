import { describe, expect, it } from "vitest";
import { fogAlongSight } from "./worldGroundFog";

describe("fog lying low over the streets", () => {
  it("is met in full along a level street, as much as the distance and its thickness", () => {
    expect(fogAlongSight(0.02, 0, 100, 0)).toBeCloseTo(2);
  });

  it("is thinner seen from higher up", () => {
    expect(fogAlongSight(0.02, 30, 100, 0)).toBeLessThan(fogAlongSight(0.02, 1.7, 100, 0) / 10);
  });

  it("is met less looking up at a roof than along the street, the same distance away", () => {
    const along = fogAlongSight(0.02, 1.7, 60, 0);
    const up = fogAlongSight(0.02, 1.7, 60, 0.5);
    expect(up).toBeLessThan(along / 3);
    expect(up).toBeGreaterThan(0);
  });

  it("is met more looking down from a roof towards the street than along the roof", () => {
    expect(fogAlongSight(0.02, 20, 40, -0.45)).toBeGreaterThan(fogAlongSight(0.02, 20, 40, 0));
  });

  it("is not there at all when its thickness is nothing", () => {
    expect(fogAlongSight(0, 1.7, 500, 0)).toBe(0);
  });
});
