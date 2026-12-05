import { describe, expect, it } from "vitest";
import {
  BOLT_RANGE_METERS,
  droneHitAlong,
  dronesInBladeReach,
  isInBladeArc,
  itemForKey,
  stepBolt,
  stepDrone,
  type Bolt,
  type Drone,
} from "./combat";

const drone = (overrides: Partial<Drone> = {}): Drone => ({
  east: 0,
  north: 20,
  height: 2,
  angle: 0,
  radius: 20,
  downFor: 0,
  ...overrides,
});

describe("the inventory", () => {
  it("picks items with the number keys, in order", () => {
    expect(itemForKey("Digit1")).toBe("hands");
    expect(itemForKey("Digit2")).toBe("blaster");
    expect(itemForKey("Numpad3")).toBe("blade");
    expect(itemForKey("Digit9")).toBeNull();
    expect(itemForKey("KeyW")).toBeNull();
  });
});

describe("blaster bolts", () => {
  it("hit a drone they pass close to, and the nearest one first", () => {
    const drones = [drone({ north: 30 }), drone({ north: 20 })];
    expect(droneHitAlong([0, 2, 0], [0, 2, 40], drones)).toBe(1);
  });

  it("miss drones off to the side, and ones already knocked down", () => {
    expect(droneHitAlong([0, 2, 0], [0, 2, 40], [drone({ east: 5 })])).toBe(-1);
    expect(droneHitAlong([0, 2, 0], [0, 2, 40], [drone({ downFor: 3 })])).toBe(-1);
  });

  it("fly out of range and then stop", () => {
    const bolt: Bolt = { east: 0, north: 0, height: 2, direction: [0, 0, 1], flown: 0 };
    expect(stepBolt(bolt, 0.1)).toBe(true);
    expect(bolt.north).toBeGreaterThan(0);
    expect(stepBolt(bolt, BOLT_RANGE_METERS)).toBe(false);
  });
});

describe("the energy blade", () => {
  it("reaches a drone just in front, but not one behind or far away", () => {
    // Facing north (heading 0).
    expect(dronesInBladeReach(0, 0, 1.7, 0, [drone({ north: 2.5 })])).toEqual([0]);
    expect(dronesInBladeReach(0, 0, 1.7, 0, [drone({ north: -2.5 })])).toEqual([]);
    expect(dronesInBladeReach(0, 0, 1.7, 0, [drone({ north: 12 })])).toEqual([]);
  });

  it("swings through an arc a third of a turn wide, and no wider", () => {
    // Facing north: 50 degrees to the right is inside the swing, 70 degrees is not.
    const at = (degrees: number): [number, number] => [
      2 * Math.sin((degrees * Math.PI) / 180),
      2 * Math.cos((degrees * Math.PI) / 180),
    ];
    expect(isInBladeArc(...at(50), 0, 0, 1, 3)).toBe(true);
    expect(isInBladeArc(...at(-50), 0, 0, 1, 3)).toBe(true);
    expect(isInBladeArc(...at(70), 0, 0, 1, 3)).toBe(false);
    // Too far above the eye is out of reach, though it is straight ahead.
    expect(isInBladeArc(0, 2, 2.5, 0, 1, 3)).toBe(false);
    // Standing on the very spot counts, whichever way the player faces.
    expect(isInBladeArc(0, 0, 0, 0, 1, 3)).toBe(true);
  });
});

describe("security drones", () => {
  it("close in on the player and stay down for a while once hit", () => {
    const flying = drone({ east: 300, north: 300 });
    for (let step = 0; step < 600; step += 1) {
      stepDrone(flying, 0.1, 0, 0, step * 100);
    }
    expect(Math.hypot(flying.east, flying.north)).toBeLessThan(60);
    const downed = drone({ downFor: 2 });
    stepDrone(downed, 0.5, 0, 0, 0);
    expect(downed.downFor).toBeCloseTo(1.5, 6);
  });
});
