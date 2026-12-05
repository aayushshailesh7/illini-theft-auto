import { describe, expect, it } from "vitest";
import { crashInto, damageFrom, handlingOf, isUnderCar, personHitBy } from "./crash";

describe("crashing the car", () => {
  it("stops the car dead and bounces it back off a wall hit head-on", () => {
    // Driving north at 20 m/s into a wall that faces south.
    const crash = crashInto(20, 0, 180);
    expect(crash.speed).toBeLessThan(0);
    expect(crash.speed).toBeGreaterThan(-6);
    expect(crash.strength).toBeCloseTo(1);
  });

  it("only scrapes off some speed in a glancing hit", () => {
    // Driving north, brushing a wall that faces west.
    const crash = crashInto(20, 10, 270);
    expect(crash.speed).toBeGreaterThan(15);
    expect(crash.strength).toBeLessThan(0.2);
  });

  it("is gentler the slower the car goes", () => {
    expect(crashInto(5, 0, 180).strength).toBeLessThan(crashInto(15, 0, 180).strength);
  });

  it("knows a reversing car hits what is behind it", () => {
    // Reversing south (nose north) into a wall that faces north.
    expect(crashInto(-5, 0, 0).speed).toBeGreaterThan(0);
  });

  it("damages the car only in real crashes, and a wrecked car drives worse", () => {
    expect(damageFrom(0.05)).toBe(0);
    expect(damageFrom(1)).toBeGreaterThan(0.3);
    expect(handlingOf(0)).toEqual({ topSpeedShare: 1, steerPull: 0 });
    expect(handlingOf(1).topSpeedShare).toBeLessThan(0.7);
    expect(handlingOf(1).steerPull).toBeGreaterThan(0);
  });

  it("knocks down people hit fast and pushes aside people hit slowly", () => {
    expect(personHitBy(12)).toBe("knocked down");
    expect(personHitBy(2)).toBe("pushed aside");
    expect(personHitBy(0)).toBeNull();
  });

  it("tells whether a spot is under the car's outline", () => {
    // A car facing east: long east to west, narrow north to south.
    expect(isUnderCar(0, 0, 90, 2, 0.5, 2.3, 1)).toBe(true);
    expect(isUnderCar(0, 0, 90, 0.5, 2, 2.3, 1)).toBe(false);
  });
});
