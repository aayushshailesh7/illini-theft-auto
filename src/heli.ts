/**
 * How the helicopter flies: arcade physics that still feel weighty. Tilting the nose or
 * banking makes it move that way, picking up speed slowly and losing it slowly; let go and
 * it levels out and settles into a hover. Space climbs and Shift descends; the rotor must
 * be up to speed to lift.
 */

const GRAVITY = 9.8;
/** The steepest the nose tilts and the furthest it banks, in degrees, at full stick. */
export const MOST_PITCH_DEGREES = 25;
export const MOST_ROLL_DEGREES = 26;
/** How quickly the tilt follows the stick, and levels out again: a share a second. */
const TILT_RESPONSE = 2.6;
/** Drag that brings it to a top speed of about 38 m/s (86 mph) at full tilt. */
const LINEAR_DRAG = 0.08;
const SQUARE_DRAG = 0.001;
/** Turning on the spot, in degrees a second at full pedal, reached gradually. */
const MOST_YAW_DEGREES_PER_SECOND = 75;
const YAW_RESPONSE = 3;
/** Climbing and descending, in metres a second at full collective, reached gradually. */
const CLIMB_METERS_PER_SECOND = 9;
const DESCEND_METERS_PER_SECOND = 7;
const VERTICAL_RESPONSE = 1.4;
/**
 * Near the ground a descent eases off to a gentle touchdown, as a pilot flares: below this
 * height, it comes down no faster than this, slowing quickly. A dive at speed or a dead engine
 * still hits hard.
 */
const CUSHION_BELOW_METERS = 5;
const CUSHIONED_DESCENT_METERS_PER_SECOND = 2.2;
const CUSHION_RESPONSE = 4;
/** A banked turn at speed turns the nose too, a little, as a real one does. */
const BANK_TURN_SHARE = 0.5;
/** The rotor spins up to flying speed in this long, and winds down twice as slowly. */
const ROTOR_SPIN_UP_SECONDS = 3;
/** Below this share of rotor speed it cannot lift off. */
export const LIFT_OFF_ROTOR = 0.8;
/** The highest it can fly, in metres. */
export const CEILING_METERS = 400;
/** Touching down slower than these, nearly level, is a landing; harder is a crash. */
export const SAFE_LANDING = { downMetersPerSecond: 4, alongMetersPerSecond: 6, tiltDegrees: 15 };
/** Damage done by a crash for each metre a second of speed beyond safe. */
const DAMAGE_PER_EXCESS_SPEED = 0.07;
/** A crash this fast or faster wrecks it outright. */
export const WRECKING_SPEED = 16;

export interface HeliState {
  /** Metres east and north of where it started counting, and metres above the ground plan. */
  east: number;
  north: number;
  altitude: number;
  /** Metres a second east, north and up. */
  velocity: [number, number, number];
  /** Degrees clockwise from north. */
  heading: number;
  yawRate: number;
  /** Nose down positive, right wing down positive, in degrees. */
  pitch: number;
  roll: number;
  /** How fast the rotor turns, from 0 (still) to 1 (flying speed). */
  rotor: number;
  /** From 0 (new) to 1 (wrecked). */
  damage: number;
  /** Resting on the ground or a roof. */
  isLanded: boolean;
}

/** The pilot's controls, each from -1 to 1. */
export interface HeliControls {
  /** W forward (nose down, positive), S back. */
  pitch: number;
  /** D right (positive), A left. */
  roll: number;
  /** Turning the nose: right positive. */
  yaw: number;
  /** Space up (positive), Shift down. */
  lift: number;
  /** Whether the engine is running: it is while someone is at the controls. */
  isEngineOn: boolean;
}

export function parkedHeli(
  east: number,
  north: number,
  altitude: number,
  heading: number,
): HeliState {
  return {
    east,
    north,
    altitude,
    velocity: [0, 0, 0],
    heading,
    yawRate: 0,
    pitch: 0,
    roll: 0,
    rotor: 0,
    damage: 0,
    isLanded: true,
  };
}

/** Moves a value towards a target by a share of the gap each second, smoothly. */
function approach(value: number, target: number, response: number, seconds: number): number {
  return value + (target - value) * (1 - Math.exp(-response * seconds));
}

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** How fast it is going along the ground, in metres a second. */
export function groundSpeed(state: HeliState): number {
  return Math.hypot(state.velocity[0], state.velocity[1]);
}

/**
 * One step of flight, with no ground or buildings in the way (see touchDown and hitWall).
 * Tilting the nose or banking gives a push that way, as a rotor tilted with the body does;
 * drag holds the speed down; without stick, it levels out and hovers. `heightAboveGround`,
 * if known, lets a descent ease off just above the ground.
 */
export function stepHeli(
  state: HeliState,
  controls: HeliControls,
  seconds: number,
  heightAboveGround = Infinity,
): HeliState {
  const rotor = Math.min(
    1,
    Math.max(
      0,
      state.rotor +
        (controls.isEngineOn
          ? seconds / ROTOR_SPIN_UP_SECONDS
          : -seconds / (ROTOR_SPIN_UP_SECONDS * 2)),
    ),
  );
  const canFly = rotor >= LIFT_OFF_ROTOR && controls.isEngineOn;
  const wantsUp = controls.lift > 0;
  if (state.isLanded && !(canFly && wantsUp)) {
    // Sitting on its skids: it can turn on the spot once the rotor is turning, nothing more.
    const yawRate = approach(
      state.yawRate,
      canFly ? controls.yaw * MOST_YAW_DEGREES_PER_SECOND * 0.5 : 0,
      YAW_RESPONSE,
      seconds,
    );
    return {
      ...state,
      rotor,
      yawRate,
      heading: (state.heading + yawRate * seconds + 360) % 360,
      velocity: [0, 0, 0],
      pitch: approach(state.pitch, 0, TILT_RESPONSE * 2, seconds),
      roll: approach(state.roll, 0, TILT_RESPONSE * 2, seconds),
    };
  }
  // A damaged helicopter answers the stick less well.
  const control = canFly ? 1 - state.damage * 0.4 : 0;
  const pitch = approach(
    state.pitch,
    controls.pitch * MOST_PITCH_DEGREES * control,
    TILT_RESPONSE,
    seconds,
  );
  const roll = approach(
    state.roll,
    controls.roll * MOST_ROLL_DEGREES * control,
    TILT_RESPONSE,
    seconds,
  );
  const speed = groundSpeed(state);
  const bankTurn =
    speed > 5
      ? ((GRAVITY * Math.tan(toRadians(roll))) / speed) * (180 / Math.PI) * BANK_TURN_SHARE
      : 0;
  const yawRate = approach(
    state.yawRate,
    controls.yaw * MOST_YAW_DEGREES_PER_SECOND * control + bankTurn,
    YAW_RESPONSE,
    seconds,
  );
  const heading = (state.heading + yawRate * seconds + 360) % 360;
  // The push from the tilted rotor, along the nose and out to the side.
  const forward = GRAVITY * Math.tan(toRadians(pitch));
  const sideways = GRAVITY * Math.tan(toRadians(roll));
  const facing = toRadians(heading);
  const pushEast = Math.sin(facing) * forward + Math.cos(facing) * sideways;
  const pushNorth = Math.cos(facing) * forward - Math.sin(facing) * sideways;
  const drag = LINEAR_DRAG + SQUARE_DRAG * speed;
  const east = state.velocity[0] + (pushEast - state.velocity[0] * drag) * seconds;
  const north = state.velocity[1] + (pushNorth - state.velocity[1] * drag) * seconds;
  // Up and down: the collective sets a climb or descent; let go and it holds its height. A
  // rotor that has stopped turning lifts nothing, and it drops.
  let targetUp = canFly
    ? controls.lift > 0
      ? controls.lift * CLIMB_METERS_PER_SECOND
      : controls.lift * DESCEND_METERS_PER_SECOND
    : -GRAVITY * 2;
  const isCushioned = canFly && heightAboveGround < CUSHION_BELOW_METERS && targetUp < 0;
  if (isCushioned) {
    targetUp = Math.max(targetUp, -CUSHIONED_DESCENT_METERS_PER_SECOND);
  }
  let up = approach(
    state.velocity[2],
    targetUp,
    !canFly ? 0.6 : isCushioned ? CUSHION_RESPONSE : VERTICAL_RESPONSE,
    seconds,
  );
  if (state.altitude >= CEILING_METERS && up > 0) {
    up = 0;
  }
  return {
    ...state,
    east: state.east + east * seconds,
    north: state.north + north * seconds,
    altitude: Math.min(CEILING_METERS, state.altitude + up * seconds),
    velocity: [east, north, up],
    heading,
    yawRate,
    pitch,
    roll,
    rotor,
    isLanded: false,
  };
}

/** What touching something did: the damage done, and whether that was a crash. */
export interface Impact {
  damage: number;
  /** How hard, from 0 (nothing) to 1 and more, for the camera's shake and the noise. */
  strength: number;
}

/**
 * Keeps it on or above the ground (or the roof under it) at height `ground`. Coming down
 * gently and nearly level, it lands; coming down hard, tilted or fast, it crashes, and the
 * harder the worse.
 */
export function touchDown(state: HeliState, ground: number): { state: HeliState; impact: Impact } {
  const none = { damage: 0, strength: 0 };
  if (state.altitude > ground || (state.isLanded && state.altitude === ground)) {
    return { state, impact: none };
  }
  const down = Math.max(0, -state.velocity[2]);
  const along = groundSpeed(state);
  const tilt = Math.max(Math.abs(state.pitch), Math.abs(state.roll));
  const excess = Math.max(
    0,
    down - SAFE_LANDING.downMetersPerSecond,
    along - SAFE_LANDING.alongMetersPerSecond,
    tilt > SAFE_LANDING.tiltDegrees ? (tilt - SAFE_LANDING.tiltDegrees) * 0.3 : 0,
  );
  const impactSpeed = Math.hypot(down, along);
  const damage = impactSpeed >= WRECKING_SPEED ? 1 : Math.min(1, excess * DAMAGE_PER_EXCESS_SPEED);
  return {
    state: {
      ...state,
      altitude: ground,
      velocity: [0, 0, 0],
      pitch: 0,
      roll: 0,
      isLanded: true,
      damage: Math.min(1, state.damage + damage),
    },
    impact: { damage, strength: Math.min(1.5, impactSpeed / 10) },
  };
}

/**
 * Flying into a wall or a tree: it stops short and bounces back a little, damaged by how
 * fast it was going. `awayEast` and `awayNorth` point out from what it hit.
 */
export function hitWall(
  state: HeliState,
  awayEast: number,
  awayNorth: number,
): { state: HeliState; impact: Impact } {
  const length = Math.hypot(awayEast, awayNorth) || 1;
  const [outEast, outNorth] = [awayEast / length, awayNorth / length];
  // How fast it was going into the wall.
  const into = -(state.velocity[0] * outEast + state.velocity[1] * outNorth);
  const speed = Math.max(0, into);
  const damage =
    speed >= WRECKING_SPEED ? 1 : Math.min(1, Math.max(0, speed - 2) * DAMAGE_PER_EXCESS_SPEED);
  const bounce = 0.3 * speed;
  return {
    state: {
      ...state,
      velocity: [outEast * bounce, outNorth * bounce, state.velocity[2] * 0.5],
      damage: Math.min(1, state.damage + damage),
    },
    impact: { damage, strength: Math.min(1.5, speed / 10) },
  };
}
