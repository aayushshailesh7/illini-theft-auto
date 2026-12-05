import { describe, expect, it } from "vitest";
import {
  boxOverlap,
  exchangeMomentum,
  gapAhead,
  VEHICLE_SIZES,
  velocityOf,
  type CarBox,
} from "./carCollisions";

const car = (east: number, north: number, heading = 0): CarBox => ({
  east,
  north,
  heading,
  ...VEHICLE_SIZES.car,
});
const bus = (east: number, north: number, heading = 0): CarBox => ({
  east,
  north,
  heading,
  ...VEHICLE_SIZES.bus,
});

describe("whether two cars overlap", () => {
  it("is false for cars nose to tail with a gap, and side by side in two lanes", () => {
    expect(boxOverlap(car(0, 0), car(0, 4.6))).toBeNull();
    expect(boxOverlap(car(0, 0), car(2, 0))).toBeNull();
  });

  it("is true once they touch, and says the short way out", () => {
    // The first is 4 m behind the second, both facing north: 0.4 m of overlap, back the way it came.
    const overlap = boxOverlap(car(0, 0), car(0, 4));
    expect(overlap?.depth).toBeCloseTo(0.4, 6);
    expect(overlap?.away[0]).toBeCloseTo(0, 6);
    expect(overlap?.away[1]).toBeCloseTo(-1, 6);
  });

  it("knows a car across another's nose from one clear of it", () => {
    // A car facing east, across the road just ahead of one facing north.
    expect(boxOverlap(car(0, 0), car(0, 2.8, 90))).not.toBeNull();
    expect(boxOverlap(car(0, 0), car(0, 3.3, 90))).toBeNull();
    // Corner to corner at an angle: the boxes' own shapes decide, not circles round them.
    expect(boxOverlap(car(0, 0), car(2.6, 3.9, 45))).toBeNull();
    expect(boxOverlap(car(0, 0), car(2.4, 3.6, 45))).not.toBeNull();
  });
});

describe("how far ahead the next thing is", () => {
  it("is the space between a car's nose and the tail of the car in front", () => {
    expect(gapAhead(car(0, 0), car(0, 10), 1.1, 30)).toBeCloseTo(10 - 4.4, 6);
  });

  it("ignores cars in the next lane, behind, or beyond how far the driver looks", () => {
    expect(gapAhead(car(0, 0), car(3, 10), 1.1, 30)).toBeNull();
    expect(gapAhead(car(0, 0), car(0, -10), 1.1, 30)).toBeNull();
    expect(gapAhead(car(0, 0), car(0, 60), 1.1, 30)).toBeNull();
  });

  it("sees a bus crossing the road, though both its ends are off to the sides", () => {
    // The bus is 12 m long, lying east-west across the lane 10 m ahead.
    const gap = gapAhead(car(0, 0), bus(0, 10, 90), 1.1, 30);
    expect(gap).toBeCloseTo(10 - 1.28 - 2.2, 6);
  });

  it("sees a parked car that only sticks into the lane a little", () => {
    // Parked 1.5 m to the right: its left side is 0.6 m from the lane's middle, inside 1.1 m.
    expect(gapAhead(car(0, 0), car(1.5, 12), 1.1, 30)).toBeCloseTo(12 - 4.4, 6);
    expect(gapAhead(car(0, 0), car(2.2, 12), 1.1, 30)).toBeNull();
  });
});

describe("two vehicles hitting", () => {
  it("shares momentum between equal cars: the one hit from behind is sent on", () => {
    // The first, going north at 10 m/s, hits a stopped car ahead of it: away points south.
    const hit = exchangeMomentum(velocityOf(0, 10), 1, [0, 0], 1, [0, -1]);
    expect(hit.closingSpeed).toBeCloseTo(10, 6);
    // With a quarter of the speed bounced back: the first keeps 3.75, the second gets 6.25.
    expect(10 + hit.first[1]).toBeCloseTo(3.75, 6);
    expect(hit.second[1]).toBeCloseTo(6.25, 6);
    // Momentum is the same before and after.
    expect(10 + hit.first[1] + hit.second[1]).toBeCloseTo(10, 6);
  });

  it("barely moves a bus, and throws the car back", () => {
    const hit = exchangeMomentum(velocityOf(0, 10), 1, [0, 0], VEHICLE_SIZES.bus.mass, [0, -1]);
    expect(hit.second[1]).toBeCloseTo(1.25, 6);
    expect(10 + hit.first[1]).toBeCloseTo(-1.25, 6);
  });

  it("changes nothing for vehicles already moving apart", () => {
    const hit = exchangeMomentum(velocityOf(180, 5), 1, [0, 0], 1, [0, -1]);
    expect(hit.first).toEqual([0, 0]);
    expect(hit.second).toEqual([0, 0]);
  });
});
