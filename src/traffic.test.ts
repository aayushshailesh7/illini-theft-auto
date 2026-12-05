import { describe, expect, it } from "vitest";
import {
  compassHeading,
  parkedSpotsAlong,
  poseOf,
  reactionTo,
  stepMover,
  trafficLaneOffset,
  turnAround,
  type Mover,
} from "./traffic";
import type { Road } from "./worldData";
import { keepToOneWay } from "./worldTraffic";

/** A street 100 m long heading east, and another heading north. */
const roads: Road[] = [
  { kind: "street", width: 10, isOneWay: false, points: [0, 0, 100, 0] },
  { kind: "street", width: 10, isOneWay: false, points: [0, 0, 0, 50, 0, 100] },
];
const mover = (overrides: Partial<Mover> = {}): Mover => ({
  road: 0,
  segment: 0,
  along: 0,
  direction: 1,
  speed: 10,
  offset: 2.5,
  ...overrides,
});

describe("traffic and walkers", () => {
  it("reads headings like a compass", () => {
    expect(compassHeading(0, 1)).toBe(0);
    expect(compassHeading(1, 0)).toBe(90);
    expect(compassHeading(-1, 0)).toBe(270);
  });

  it("keeps to the right of the road, facing the way it goes", () => {
    // Heading east, the right-hand side is south.
    expect(poseOf(mover({ along: 10 }), roads)).toEqual({ east: 10, north: -2.5, heading: 90 });
  });

  it("moves along a road and round its bends, and says when it reaches the end", () => {
    const car = mover({ road: 1, offset: 0 });
    expect(stepMover(car, roads, 6)).toBe(true);
    expect(car.segment).toBe(1);
    expect(poseOf(car, roads).north).toBeCloseTo(60, 6);
    expect(stepMover(car, roads, 10)).toBe(false);
  });

  it("turns a walker round where they stand", () => {
    const walker = mover({ along: 30 });
    turnAround(walker, roads);
    expect(walker.direction).toBe(-1);
    const pose = poseOf({ ...walker, offset: 0 }, roads);
    expect(pose.east).toBeCloseTo(30, 6);
    expect(pose.heading).toBe(270);
  });

  it("parks cars along both sides of a street, facing the way traffic on that side goes", () => {
    const spots = parkedSpotsAlong(roads.slice(0, 1), () => 0);
    expect(spots.length).toBeGreaterThan(10);
    for (const spot of spots) {
      // Inside the street's 10 m width, near its edges, and clear of the ends.
      expect(Math.abs(spot.north)).toBeCloseTo(4.1, 6);
      expect(spot.east).toBeGreaterThan(5);
      expect(spot.east).toBeLessThan(95);
      expect(spot.heading).toBe(spot.north < 0 ? 90 : 270);
    }
  });
});

describe("where traffic drives on a road", () => {
  const road = (kind: Road["kind"], width: number, isOneWay = false): Road => ({
    kind,
    width,
    isOneWay,
    points: [0, 0, 100, 0],
  });

  it("leaves room for the cars parked along a street, and for traffic coming the other way", () => {
    // On an 8 m street a parked car's inner side is 2.2 m from the middle.
    const offset = trafficLaneOffset(road("street", 8));
    expect(offset + 0.9).toBeLessThan(2.2);
    expect(offset - 0.9).toBeGreaterThan(0);
  });

  it("uses the middle of each half of a main road, and the middle of a one-way road", () => {
    expect(trafficLaneOffset(road("major", 10))).toBe(2.5);
    expect(trafficLaneOffset(road("street", 8, true))).toBe(0);
  });
});

describe("one-way streets", () => {
  const oneWay: Road[] = [
    { kind: "street", width: 8, isOneWay: true, points: [0, 0, 50, 0, 100, 0] },
  ];

  it("turn a car going the wrong way round, where it stands", () => {
    expect(keepToOneWay(mover({ segment: 1, direction: -1 }), oneWay)).toMatchObject({
      segment: 1,
      direction: 1,
    });
  });

  it("drop a car that would start at the road's far end, and leave two-way roads alone", () => {
    expect(keepToOneWay(mover({ segment: 2, direction: -1 }), oneWay)).toBeNull();
    expect(keepToOneWay(mover({ direction: -1 }), roads)?.direction).toBe(-1);
  });
});

describe("people making way for the player", () => {
  // Walking north from the origin.
  const walker = { east: 0, north: 0, heading: 0 };

  it("ignore a player who is not close", () => {
    expect(reactionTo(walker, { east: 30, north: 0, isDriving: false, speed: 2 })).toEqual({
      push: 0,
      isFleeing: false,
    });
    expect(reactionTo(walker, null).push).toBe(0);
  });

  it("step aside, away from a walker close by, without running", () => {
    // The player is just to the walker's right (east), so they step left.
    const reaction = reactionTo(walker, { east: 1, north: 0.5, isDriving: false, speed: 1 });
    expect(reaction.push).toBeLessThan(0);
    expect(reaction.isFleeing).toBe(false);
  });

  it("jump well clear and run from a car driven at them", () => {
    const reaction = reactionTo(walker, { east: -3, north: 6, isDriving: true, speed: 15 });
    // The car is to their left (west), so they jump right.
    expect(reaction.push).toBeGreaterThan(2);
    expect(reaction.isFleeing).toBe(true);
  });

  it("do not run from a car that is parked or crawling", () => {
    expect(reactionTo(walker, { east: 4, north: 4, isDriving: true, speed: 1 }).isFleeing).toBe(
      false,
    );
  });
});
