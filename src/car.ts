import type { LngLat, Ring } from "./geo";
import { movePosition } from "./walk";

/** 100 mph, which Aayush asked for on 2026-10-19. */
export const TOP_SPEED_METERS_PER_SECOND = 44.7;
export const TOP_REVERSE_SPEED_METERS_PER_SECOND = 6;
export const CAR_LENGTH_METERS = 4.4;
export const CAR_WIDTH_METERS = 1.8;
const ENGINE_ACCELERATION = 9;
const REVERSE_ACCELERATION = 4;
const BRAKE_DECELERATION = 24;
const HANDBRAKE_DECELERATION = 32;
/** Slowing down from drag and rolling when no pedal is pressed. */
const COASTING_DECELERATION = 2.5;
const WHEELBASE_METERS = 2.7;
const SHARPEST_STEER_DEGREES = 32;
/** The faster the car goes, the less the wheels turn; at this speed they turn half as far. */
const STEER_EASING_SPEED = 9;
/** The tyres can only pull the car sideways this hard (m/s²), which stops it spinning on the spot. */
const TYRE_GRIP = 8;

export interface CarControls {
  /** 1 is the accelerator pressed, -1 is the brake (or reverse once stopped). */
  throttle: number;
  /** 1 steers fully right, -1 fully left. */
  steer: number;
  handbrake: boolean;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function towardsZero(value: number, amount: number): number {
  return value > 0 ? Math.max(0, value - amount) : Math.min(0, value + amount);
}

/** The car's speed a moment later. Negative speeds are reversing. */
export function nextSpeed(speed: number, controls: CarControls, seconds: number): number {
  if (controls.handbrake) {
    return towardsZero(speed, HANDBRAKE_DECELERATION * seconds);
  }
  if (controls.throttle > 0) {
    return speed < 0
      ? towardsZero(speed, BRAKE_DECELERATION * seconds)
      : Math.min(TOP_SPEED_METERS_PER_SECOND, speed + ENGINE_ACCELERATION * seconds);
  }
  if (controls.throttle < 0) {
    return speed > 0
      ? towardsZero(speed, BRAKE_DECELERATION * seconds)
      : Math.max(-TOP_REVERSE_SPEED_METERS_PER_SECOND, speed - REVERSE_ACCELERATION * seconds);
  }
  return towardsZero(speed, COASTING_DECELERATION * seconds);
}

/**
 * How fast the car turns, in degrees a second, clockwise seen from above.
 * A stopped car does not turn, and a reversing car swings the other way, as real ones do.
 */
export function turnRateDegrees(speed: number, steer: number): number {
  if (speed === 0 || steer === 0) {
    return 0;
  }
  const steerDegrees =
    (steer * SHARPEST_STEER_DEGREES) / (1 + Math.abs(speed) / STEER_EASING_SPEED);
  const turnRate = (speed / WHEELBASE_METERS) * Math.tan(toRadians(steerDegrees));
  const mostTheTyresAllow = TYRE_GRIP / Math.abs(speed);
  const limited = Math.max(-mostTheTyresAllow, Math.min(mostTheTyresAllow, turnRate));
  return (limited * 180) / Math.PI;
}

/** The smallest turn from one compass direction to another: between -180 and 180 degrees. */
export function shortestTurn(fromDegrees: number, toDegrees: number): number {
  return ((((toDegrees - fromDegrees) % 360) + 540) % 360) - 180;
}

/**
 * The outline on the ground of a rectangular part of a car, as a closed ring.
 * The part is centred on the car's centre line, a given distance ahead of its middle.
 */
export function carPartOutline(
  carPosition: LngLat,
  headingDegrees: number,
  lengthMeters: number,
  widthMeters: number,
  aheadOfMiddleMeters = 0,
): Ring {
  const corner = (ahead: number, right: number): number[] => {
    const point = movePosition(carPosition, headingDegrees, aheadOfMiddleMeters + ahead, right);
    return [point.lng, point.lat];
  };
  const halfLength = lengthMeters / 2;
  const halfWidth = widthMeters / 2;
  const frontLeft = corner(halfLength, -halfWidth);
  return [
    frontLeft,
    corner(halfLength, halfWidth),
    corner(-halfLength, halfWidth),
    corner(-halfLength, -halfWidth),
    frontLeft,
  ];
}
