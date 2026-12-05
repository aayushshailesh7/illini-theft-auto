import { describe, expect, it } from "vitest";
import {
  CAR_LENGTH_METERS,
  CAR_WIDTH_METERS,
  carPartOutline,
  nextSpeed,
  shortestTurn,
  TOP_REVERSE_SPEED_METERS_PER_SECOND,
  TOP_SPEED_METERS_PER_SECOND,
  turnRateDegrees,
  type CarControls,
} from "./car";
import { bearingBetween, distanceMeters, isPointInPolygon } from "./geo";
import { movePosition } from "./walk";

const greenStreet = { lng: -88.2297, lat: 40.1103 };
const noPedals: CarControls = { throttle: 0, steer: 0, handbrake: false };
const accelerating: CarControls = { ...noPedals, throttle: 1 };
const braking: CarControls = { ...noPedals, throttle: -1 };

/** The speed after holding the same controls for a while, in small steps like the game's. */
function speedAfter(startSpeed: number, controls: CarControls, seconds: number): number {
  let speed = startSpeed;
  for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) {
    speed = nextSpeed(speed, controls, 1 / 60);
  }
  return speed;
}

describe("nextSpeed", () => {
  it("pulls away from a standstill", () => {
    expect(speedAfter(0, accelerating, 1)).toBeGreaterThan(5);
  });

  it("never exceeds the top speed", () => {
    expect(speedAfter(0, accelerating, 60)).toBe(TOP_SPEED_METERS_PER_SECOND);
  });

  it("brakes from top speed to a stop faster than it gets up to top speed", () => {
    // The brake pedal becomes reverse once the car has stopped, so "stopped" is zero or below.
    expect(speedAfter(TOP_SPEED_METERS_PER_SECOND, braking, 2)).toBeLessThanOrEqual(0);
    expect(speedAfter(0, accelerating, 2)).toBeLessThan(TOP_SPEED_METERS_PER_SECOND);
  });

  it("stops before it reverses, then reverses up to a slow limit", () => {
    expect(speedAfter(10, braking, 0.3)).toBeGreaterThan(0);
    expect(speedAfter(0, braking, 60)).toBe(-TOP_REVERSE_SPEED_METERS_PER_SECOND);
  });

  it("brakes out of reverse when the accelerator is pressed", () => {
    expect(nextSpeed(-5, accelerating, 0.1)).toBeGreaterThan(-5);
    expect(nextSpeed(-5, accelerating, 0.1)).toBeLessThanOrEqual(0);
  });

  it("rolls to a stop when no pedal is pressed and stays stopped", () => {
    expect(speedAfter(10, noPedals, 10)).toBe(0);
    expect(nextSpeed(0, noPedals, 1)).toBe(0);
  });

  it("stops hard on the handbrake even with the accelerator down", () => {
    expect(speedAfter(TOP_SPEED_METERS_PER_SECOND, { ...accelerating, handbrake: true }, 1.5)).toBe(
      0,
    );
  });
});

describe("turnRateDegrees", () => {
  it("does not turn a car that is standing still", () => {
    expect(turnRateDegrees(0, 1)).toBe(0);
  });

  it("does not turn with the wheel straight", () => {
    expect(turnRateDegrees(10, 0)).toBe(0);
  });

  it("turns clockwise when steering right and anticlockwise when steering left", () => {
    expect(turnRateDegrees(8, 1)).toBeGreaterThan(0);
    expect(turnRateDegrees(8, -1)).toBeCloseTo(-turnRateDegrees(8, 1), 6);
  });

  it("swings the other way in reverse", () => {
    expect(turnRateDegrees(-4, 1)).toBeLessThan(0);
  });

  it("turns less sharply at top speed than at a street-corner speed", () => {
    expect(turnRateDegrees(TOP_SPEED_METERS_PER_SECOND, 1)).toBeLessThan(turnRateDegrees(6, 1));
  });

  it("can make a street corner: a quarter turn in a few seconds at low speed", () => {
    expect(turnRateDegrees(6, 1)).toBeGreaterThan(25);
  });
});

describe("shortestTurn", () => {
  it("goes the short way round through north", () => {
    expect(shortestTurn(350, 10)).toBe(20);
    expect(shortestTurn(10, 350)).toBe(-20);
  });

  it("is zero for the same direction, however it is written", () => {
    expect(shortestTurn(90, 90)).toBe(0);
    expect(shortestTurn(0, 360)).toBe(0);
    expect(shortestTurn(-90, 270)).toBe(0);
  });

  it("never asks for more than half a turn", () => {
    for (const target of [0, 45, 135, 179, 181, 225, 315]) {
      expect(Math.abs(shortestTurn(0, target))).toBeLessThanOrEqual(180);
    }
  });
});

describe("carPartOutline", () => {
  const outline = carPartOutline(greenStreet, 270, CAR_LENGTH_METERS, CAR_WIDTH_METERS);

  it("is a closed ring around the car's position", () => {
    expect(outline).toHaveLength(5);
    expect(outline[4]).toEqual(outline[0]);
    expect(isPointInPolygon(greenStreet, [outline])).toBe(true);
  });

  it("is as long and as wide as the car, and points the way the car faces", () => {
    const [frontLeft, frontRight, backRight] = outline.map(([lng, lat]) => ({ lng, lat }));
    expect(distanceMeters(frontLeft, frontRight)).toBeCloseTo(CAR_WIDTH_METERS, 1);
    expect(distanceMeters(frontRight, backRight)).toBeCloseTo(CAR_LENGTH_METERS, 1);
    expect(bearingBetween(backRight, frontRight)).toBeCloseTo(270, 0);
  });

  it("can be shifted along the car for parts such as the cabin", () => {
    const cabin = carPartOutline(greenStreet, 270, 2, 1.6, -0.5);
    const cabinMiddle = movePosition(greenStreet, 270, -0.5, 0);
    expect(isPointInPolygon(cabinMiddle, [cabin])).toBe(true);
    expect(isPointInPolygon(movePosition(greenStreet, 270, 1.5, 0), [cabin])).toBe(false);
  });
});
