/**
 * What happens when the player's car hits something. A head-on hit stops the car dead and
 * bounces it back a little; a glancing one scrapes off some speed. Hard hits damage the car,
 * which then smokes, cannot go as fast, and pulls to one side. Speeds are in metres a second,
 * and headings in degrees clockwise from north.
 */

/** Hitting something head-on at this speed (about 45 mph) is as hard as a crash gets. */
export const HARDEST_CRASH_METERS_PER_SECOND = 20;
/** Most of the speed going into the obstacle: the car stops and bounces back this share. */
const HEAD_ON_SHARE = 0.75;
const BOUNCE_SHARE = 0.2;
/** A glancing hit keeps this much less speed, the more squarely it hits. */
const SCRAPE_LOSS = 0.8;
/** The worst crash adds this much damage, where 1 is wrecked. */
const DAMAGE_PER_HARDEST_CRASH = 0.45;
/** Wrecked, the car reaches only this share of its top speed, and pulls this hard to one side. */
const WRECKED_TOP_SPEED_SHARE = 0.55;
const WRECKED_STEER_PULL = 0.18;
/** From this much damage the car smokes. */
export const SMOKES_FROM_DAMAGE = 0.35;
/** Hitting a person faster than this knocks them down; slower, they are pushed aside. */
export const KNOCKDOWN_METERS_PER_SECOND = 5;

/** A crash's result: the car's speed after it, and how hard it was, from 0 to 1. */
export interface Crash {
  speed: number;
  strength: number;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * The car going at `speed` (negative when reversing) with its nose at `heading` hits
 * something whose surface faces `facing`: the way from the obstacle out towards the car.
 */
export function crashInto(speed: number, heading: number, facing: number): Crash {
  const travel = speed >= 0 ? heading : heading + 180;
  // How much of the car's speed goes straight into the obstacle.
  const squareness = Math.max(0, -Math.cos(toRadians(travel - facing)));
  const into = Math.abs(speed) * squareness;
  const strength = Math.min(1, into / HARDEST_CRASH_METERS_PER_SECOND);
  if (squareness > HEAD_ON_SHARE) {
    return { speed: -Math.sign(speed) * into * BOUNCE_SHARE, strength };
  }
  return { speed: speed * (1 - squareness * SCRAPE_LOSS), strength };
}

/** How much damage a crash of some strength does, where 1 is a wreck. Bumps do none. */
export function damageFrom(strength: number): number {
  return strength < 0.1 ? 0 : strength ** 1.3 * DAMAGE_PER_HARDEST_CRASH;
}

/** How a damaged car drives: the share of its top speed it can reach, and its pull to the right. */
export function handlingOf(damage: number): { topSpeedShare: number; steerPull: number } {
  const wear = Math.max(0, Math.min(1, damage));
  return {
    topSpeedShare: 1 - (1 - WRECKED_TOP_SPEED_SHARE) * wear,
    // Bent steering: the car only starts pulling once it is properly damaged.
    steerPull: wear > 0.3 ? ((wear - 0.3) / 0.7) * WRECKED_STEER_PULL : 0,
  };
}

/** The car hits someone on foot: fast enough, they are knocked down; slower, pushed aside. */
export function personHitBy(speed: number): "knocked down" | "pushed aside" | null {
  const pace = Math.abs(speed);
  if (pace >= KNOCKDOWN_METERS_PER_SECOND) {
    return "knocked down";
  }
  return pace > 0.5 ? "pushed aside" : null;
}

/** Whether a spot is within the car's outline: a box round its centre, facing `heading`. */
export function isUnderCar(
  carEast: number,
  carNorth: number,
  heading: number,
  east: number,
  north: number,
  halfLength: number,
  halfWidth: number,
): boolean {
  const radians = toRadians(heading);
  const toEast = east - carEast;
  const toNorth = north - carNorth;
  const ahead = toEast * Math.sin(radians) + toNorth * Math.cos(radians);
  const right = toEast * Math.cos(radians) - toNorth * Math.sin(radians);
  return Math.abs(ahead) <= halfLength && Math.abs(right) <= halfWidth;
}
