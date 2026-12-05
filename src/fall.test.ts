import { describe, expect, it } from "vitest";
import { fallDamage, MOST_FALL_DAMAGE, nextFall, SAFE_FALL_METERS, startFall } from "./fall";

const FULL_HEALTH = 100;

/** Falls from a height to a surface, a frame at a time, and returns how far the feet dropped. */
function dropFrom(feetMeters: number, surfaceMeters: number): number {
  let fall = startFall(feetMeters, 0);
  for (let frame = 0; frame < 10_000; frame += 1) {
    const next = nextFall(fall, surfaceMeters, 1 / 60);
    if ("landedMeters" in next) {
      return fall.topMeters - next.landedMeters;
    }
    fall = next.fall;
  }
  throw new Error("never landed");
}

describe("fall damage", () => {
  it("does no harm on a short drop, like stepping off a low ledge", () => {
    expect(fallDamage(1, false)).toBe(0);
    expect(fallDamage(SAFE_FALL_METERS, false)).toBe(0);
  });

  it("hurts more the further the fall", () => {
    expect(fallDamage(8, false)).toBeGreaterThan(0);
    expect(fallDamage(15, false)).toBeGreaterThan(fallDamage(8, false));
    expect(fallDamage(8, false)).toBeLessThan(FULL_HEALTH);
  });

  it("kills from high up, but never takes more than the most", () => {
    expect(fallDamage(30, false)).toBeGreaterThanOrEqual(FULL_HEALTH);
    expect(fallDamage(500, false)).toBe(MOST_FALL_DAMAGE);
  });

  it("does no harm when landing in water", () => {
    expect(fallDamage(40, true)).toBe(0);
  });
});

describe("falling", () => {
  it("lands on the surface below, having dropped the whole way", () => {
    expect(dropFrom(20, 0)).toBe(20);
    expect(dropFrom(20, 12)).toBe(8);
  });

  it("counts a jump's rise in the height of the fall", () => {
    let fall = startFall(10, 5);
    let landed = false;
    while (!landed) {
      const next = nextFall(fall, 0, 1 / 60);
      landed = "landedMeters" in next;
      if (!landed && "fall" in next) {
        fall = next.fall;
      }
    }
    expect(fall.topMeters).toBeGreaterThan(10.5);
  });
});
