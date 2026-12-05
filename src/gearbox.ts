/**
 * A simulated six-speed gearbox, so the rev counter climbs through each gear and drops back
 * when it shifts up, as in a real car. The car's speed comes from its physics (car.ts); this
 * only works out which gear it would be in and how fast the engine would be turning.
 */

export const IDLE_RPM = 850;
/** The red zone on the rev counter starts here; the dial goes up to the most. */
export const REDLINE_RPM = 6800;
export const MOST_RPM = 8000;
/** The automatic gearbox changes up near the red zone, and down when the revs fall low. */
const UPSHIFT_RPM = 6300;
const DOWNSHIFT_RPM = 2400;
/** The speed, in metres a second, that each gear reaches at the red zone. Gear 0 is unused. */
export const GEAR_TOP_SPEEDS = [0, 8, 14, 21, 29, 37, 46];
const TOP_GEAR = GEAR_TOP_SPEEDS.length - 1;
/** Reverse reaches the red zone at this speed. */
const REVERSE_TOP_SPEED = 7;
/** How quickly the revs follow where they should be: most of the way in a tenth of a second. */
const REV_FOLLOW_PER_SECOND = 14;
/** Pressing the accelerator lifts the revs a little above what the speed alone gives. */
const THROTTLE_REVS = 400;
/** Below this speed, with no pedal down, the car is idling in neutral. */
const STANDSTILL_METERS_PER_SECOND = 0.3;

export interface Drivetrain {
  /** 1 to 6 going forward, 0 in neutral, -1 in reverse. */
  gear: number;
  rpm: number;
}

export const IDLING: Drivetrain = { gear: 0, rpm: IDLE_RPM };

/** The gear as a dashboard shows it: R, N, or the number. */
export function gearLabel(gear: number): string {
  if (gear < 0) {
    return "R";
  }
  return gear === 0 ? "N" : String(gear);
}

/** How fast the engine turns in a gear at a speed, before the accelerator's lift. */
function revsAt(speed: number, topSpeed: number): number {
  return IDLE_RPM + (Math.abs(speed) / topSpeed) * (REDLINE_RPM - IDLE_RPM);
}

/**
 * The gear and revs after a moment of driving at a speed (metres a second, negative when
 * reversing) with the accelerator at `throttle` (1 down, 0 off, -1 braking).
 */
export function nextDrivetrain(
  previous: Drivetrain,
  speed: number,
  throttle: number,
  seconds: number,
): Drivetrain {
  let gear = previous.gear;
  let target: number;
  if (speed < -STANDSTILL_METERS_PER_SECOND) {
    gear = -1;
    target = revsAt(speed, REVERSE_TOP_SPEED);
  } else if (Math.abs(speed) <= STANDSTILL_METERS_PER_SECOND && throttle <= 0) {
    gear = 0;
    target = IDLE_RPM;
  } else {
    gear = Math.max(1, gear);
    // Change up while the revs are near the red zone, down while they are low.
    while (gear < TOP_GEAR && revsAt(speed, GEAR_TOP_SPEEDS[gear]) > UPSHIFT_RPM) {
      gear += 1;
    }
    while (gear > 1 && revsAt(speed, GEAR_TOP_SPEEDS[gear]) < DOWNSHIFT_RPM) {
      gear -= 1;
    }
    target = revsAt(speed, GEAR_TOP_SPEEDS[gear]);
  }
  if (throttle > 0) {
    target += THROTTLE_REVS * throttle;
  }
  target = Math.min(MOST_RPM, target);
  const follow = 1 - Math.exp(-REV_FOLLOW_PER_SECOND * seconds);
  return { gear, rpm: previous.rpm + (target - previous.rpm) * follow };
}
