import { describe, expect, it } from "vitest";
import { boxOverlap, VEHICLE_SIZES, type CarBox } from "./carCollisions";
import { createTrafficFlow, createVehicle, shoveVehicle, type Vehicle } from "./trafficFlow";
import type { Mover } from "./traffic";
import type { Road } from "./worldData";

/** A one-way street 600 m long heading east, and one crossing it heading north at 300 m. */
const roads: Road[] = [
  { kind: "street", width: 8, isOneWay: true, points: [0, 0, 600, 0] },
  { kind: "street", width: 8, isOneWay: true, points: [300, -300, 300, 300] },
];
const mover = (along: number, speed: number, road = 0): Mover => ({
  road,
  segment: 0,
  along,
  direction: 1,
  speed,
  offset: 0,
});
const car = (along: number, speed: number, road = 0): Vehicle =>
  createVehicle("car", mover(along, speed, road), roads);

/** Runs traffic for some seconds, checking after every step that no two vehicles overlap. */
function run(vehicles: (Vehicle | null)[], seconds: number, others: CarBox[] = []): void {
  const flow = createTrafficFlow();
  for (let time = 0; time < seconds; time += 1 / 60) {
    flow.step(vehicles, roads, 1 / 60, others);
    const boxes = [...vehicles.flatMap((vehicle) => (vehicle ? [vehicle.box] : [])), ...others];
    for (let first = 0; first < boxes.length; first += 1) {
      for (let second = first + 1; second < boxes.length; second += 1) {
        expect(boxOverlap(boxes[first], boxes[second])?.depth ?? 0).toBeLessThan(0.05);
      }
    }
  }
}

describe("traffic looking out for other vehicles", () => {
  it("slows a fast car behind a slow one to follow it with a gap, never touching", () => {
    const slow = car(40, 5);
    const fast = car(0, 15);
    run([slow, fast], 20);
    expect(fast.mover.speed).toBeCloseTo(5, 0);
    const gap = slow.box.east - fast.box.east - 2 * VEHICLE_SIZES.car.halfLength;
    expect(gap).toBeGreaterThan(1.5);
    expect(gap).toBeLessThan(15);
  });

  it("stops behind the player's car standing in the road, and waits", () => {
    const player: CarBox = { east: 100, north: 0, heading: 0, ...VEHICLE_SIZES.car };
    const driver = car(0, 14);
    run([driver], 15, [player]);
    expect(driver.mover.speed).toBe(0);
    expect(driver.stoppedFor).toBeGreaterThan(3);
    // Short of the player's car, which lies across the road, by about the stopping gap.
    const gap = 100 - VEHICLE_SIZES.car.halfWidth - driver.box.east - VEHICLE_SIZES.car.halfLength;
    expect(gap).toBeGreaterThan(1);
    expect(gap).toBeLessThan(3);
  });

  it("stops for someone on foot who steps out, and drives on once they have gone", () => {
    const walker: CarBox = { east: 60, north: 0.5, heading: 0, halfLength: 0.4, halfWidth: 0.4 };
    const driver = car(0, 12);
    const vehicles = [driver];
    run(vehicles, 10, [walker]);
    expect(driver.mover.speed).toBe(0);
    run(vehicles, 6);
    expect(driver.mover.speed).toBeGreaterThan(8);
  });

  it("lets cars cross each other's road without touching or waiting for ever", () => {
    // Both reach the crossing at the same moment.
    const eastbound = car(200, 12);
    const northbound = car(200, 12, 1);
    run([eastbound, northbound], 30);
    expect(eastbound.box.east).toBeGreaterThan(330);
    expect(northbound.box.north).toBeGreaterThan(30);
  });

  it("does not drive into a parked car that sticks into its lane", () => {
    const flow = createTrafficFlow();
    const parked: CarBox = { east: 80, north: -1.2, heading: 90, ...VEHICLE_SIZES.car };
    flow.setParked([parked]);
    const driver = car(0, 13);
    for (let step = 0; step < 900; step += 1) {
      flow.step([driver], roads, 1 / 60, []);
      expect(boxOverlap(driver.box, parked)?.depth ?? 0).toBeLessThan(0.05);
    }
    expect(driver.mover.speed).toBe(0);
  });

  it("says when a vehicle reaches the end of its road", () => {
    const flow = createTrafficFlow();
    const driver = car(590, 12);
    let ended: number[] = [];
    for (let step = 0; step < 120 && ended.length === 0; step += 1) {
      ended = flow.step([driver], roads, 1 / 60, []).ended;
    }
    expect(ended).toEqual([0]);
  });

  it("reports a car that is stopped dead by the player pulling out right in front of it", () => {
    const flow = createTrafficFlow();
    const driver = car(0, 14);
    // The player's car appears across the road just ahead of its nose: too close to brake for.
    const player: CarBox = { east: 5.2, north: 0, heading: 0, ...VEHICLE_SIZES.car };
    const bumps = [];
    for (let step = 0; step < 30; step += 1) {
      bumps.push(...flow.step([driver], roads, 1 / 60, [player]).bumps);
      expect(boxOverlap(driver.box, player)?.depth ?? 0).toBeLessThan(0.05);
    }
    expect(bumps.length).toBe(1);
    expect(bumps[0].speed).toBeGreaterThan(5);
    expect(bumps[0].heading).toBe(90);
  });
});

describe("a vehicle the player crashes into", () => {
  it("is sent on faster by a blow from behind", () => {
    const hit = car(100, 6);
    shoveVehicle(hit, 5, 0);
    expect(hit.mover.speed).toBeCloseTo(11, 6);
    expect(Math.hypot(...hit.shoveSpeed)).toBeCloseTo(0, 6);
  });

  it("is knocked sideways off its line by a blow from the side, and steers back", () => {
    const hit = car(100, 8);
    // Heading east, struck from its right (the south): thrown north.
    shoveVehicle(hit, 0, 8);
    const vehicles = [hit];
    run(vehicles, 0.6);
    const knocked = hit.box.north;
    expect(knocked).toBeGreaterThan(0.6);
    expect(Math.abs(hit.spinDegrees)).toBeGreaterThan(1);
    run(vehicles, 6);
    expect(Math.abs(hit.box.north)).toBeLessThan(0.1);
    expect(Math.abs(hit.spinDegrees)).toBeLessThan(0.1);
    expect(knocked).toBeLessThan(3);
  });

  it("is stopped, and slid back, by a blow head-on harder than its own speed", () => {
    const hit = car(100, 4);
    shoveVehicle(hit, -9, 0);
    expect(hit.mover.speed).toBe(0);
    expect(hit.shoveSpeed[0]).toBeCloseTo(-5, 6);
  });
});
