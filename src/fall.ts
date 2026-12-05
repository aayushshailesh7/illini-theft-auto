/** Falling on foot, off a roof or out of the helicopter: how fast, and how much the landing hurts. */

/** A drop shorter than this does no harm, so stepping off a low ledge is safe. */
export const SAFE_FALL_METERS = 3;
/** Health lost for each metre fallen beyond the safe drop: a fall of about 25 m is fatal. */
export const FALL_DAMAGE_PER_METER = 4.5;
/** The most a fall can take, more than full health, so a very high one always kills. */
export const MOST_FALL_DAMAGE = 150;
/** How much of a fall's damage a landing in water still does: none, as water is soft. */
export const WATER_DAMAGE_SHARE = 0;
/** How hard a faller is pulled down, in metres a second squared. */
export const FALL_GRAVITY = 14;
/** How fast a faller can go at most, in metres a second, held back by the air. */
const TOP_FALL_SPEED = 55;

export interface Fall {
  /** How high the faller's feet are, in metres above the ground plan. */
  feetMeters: number;
  /** Metres a second upward: negative while falling. */
  upSpeed: number;
  /** The highest the feet have been since leaving the ground or a roof. */
  topMeters: number;
}

/** A fall starting from feet at a height, going up (or down) at a speed. */
export function startFall(feetMeters: number, upSpeed: number): Fall {
  return { feetMeters, upSpeed, topMeters: feetMeters };
}

/**
 * The fall a moment later, over a surface at a height. Returns the landing height once the
 * feet reach the surface, or the fall still under way.
 */
export function nextFall(
  fall: Fall,
  surfaceMeters: number,
  seconds: number,
): { fall: Fall } | { landedMeters: number } {
  const upSpeed = Math.max(-TOP_FALL_SPEED, fall.upSpeed - FALL_GRAVITY * seconds);
  const feetMeters = fall.feetMeters + upSpeed * seconds;
  if (feetMeters <= surfaceMeters) {
    return { landedMeters: surfaceMeters };
  }
  return { fall: { feetMeters, upSpeed, topMeters: Math.max(fall.topMeters, feetMeters) } };
}

/** The health a landing takes, from the height of the drop and whether it ends in water. */
export function fallDamage(dropMeters: number, isIntoWater: boolean): number {
  const beyondSafe = Math.max(0, dropMeters - SAFE_FALL_METERS);
  const damage = Math.min(MOST_FALL_DAMAGE, beyondSafe * FALL_DAMAGE_PER_METER);
  return isIntoWater ? damage * WATER_DAMAGE_SHARE : damage;
}
