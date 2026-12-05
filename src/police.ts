/**
 * How the police go after a wanted player: officers on foot run them down and arrest them
 * when they catch them, and police cars drive at them, stop to let officers out, and at
 * high wanted levels ram the player's car. Nobody draws a gun. Positions are in metres from
 * the map's origin, and headings in degrees clockwise from north.
 */
import { shortestTurn } from "./car";
import { personHitBy } from "./crash";
import type { Incident } from "./wanted";

/** Where the player is, as the police see it. */
export interface Suspect {
  east: number;
  north: number;
  isDriving: boolean;
  /** Metres a second. */
  speed: number;
  /** How high above the ground the player is flying, in metres, if they are. */
  altitude?: number;
}

/** A player flying higher than this cannot be grabbed by officers or rammed by cars. */
export const FLYING_ABOVE_METERS = 3;

function isFlying(suspect: Suspect): boolean {
  return (suspect.altitude ?? 0) > FLYING_ABOVE_METERS;
}

/** What the police have seen and done since this was last asked. */
export interface PoliceReport {
  seesPlayer: boolean;
  /** An officer has hold of the player and has arrested them. */
  arrested: boolean;
  /** How hard each police car that rammed the player hit, as the speed between them in m/s. */
  rams: number[];
  /** Trouble the police heard about: officers punched, and what the crowd reported. */
  incidents: Incident[];
}

/** True where a building stands, so the police go round it. */
export type IsBlocked = (east: number, north: number) => boolean;

/** Which way to head from a spot to reach the player round buildings, or null to head straight. */
export type WayFinder = (east: number, north: number) => number | null;

/** Nearer than this, the police head straight for the player. */
const CLOSE_IN_METERS = 5;

export interface Officer {
  east: number;
  north: number;
  heading: number;
  health: number;
  /** Running after the player, walking off once they are no longer wanted, or knocked out. */
  state: "chasing" | "leaving" | "down";
  /** How far through falling over a knocked-out officer is, from 0 to 1. */
  fallen: number;
  staggerFor: number;
  staggerWay: [number, number];
  staggerPace: number;
  /** Seconds the officer has had hold of the player. */
  holdingFor: number;
  /** Going round a building: turning right (1) or left (-1) of the way to the player, or 0. */
  detourSide: -1 | 0 | 1;
}

export interface PoliceCar {
  east: number;
  north: number;
  heading: number;
  /** Metres a second; negative is reversing. */
  speed: number;
  /** Officers still inside, who get out when the car stops by the player. */
  crew: number;
  /** Driving after the player, stopped with its officers out, or driving off. */
  state: "chasing" | "stopped" | "leaving";
  /** Seconds until it may ram again, and seconds left backing out of a dead end. */
  ramPause: number;
  reversingFor: number;
  /** Going round a building: turning right (1) or left (-1) of the way to the player, or 0. */
  detourSide: -1 | 0 | 1;
}

export const OFFICER_HEALTH = 3;
/** A little faster than the player walks (7 m/s), and well short of a sprint. */
const OFFICER_METERS_PER_SECOND = 7.6;
const LEAVING_METERS_PER_SECOND = 1.6;
/** An officer this close has hold of a player on foot, or of a car that has all but stopped. */
const GRAB_METERS = 1.3;
const GRAB_CAR_METERS = 3.2;
const STOPPED_CAR_METERS_PER_SECOND = 2;
/** Held this long, the player is arrested. */
export const ARREST_SECONDS = 1;
const STAGGER_SECONDS = 0.35;
const STAGGER_METERS_PER_SECOND = 2.6;
const FALL_PER_SECOND = 2.5;
/** An officer hit by a fast car is thrown forward for a moment, at up to this speed. */
const CAR_THROW_SECONDS = 0.45;
const CAR_THROW_MOST_METERS_PER_SECOND = 9;

/** About 54 mph: enough to keep up with traffic, though a fast driver can get away. */
const CAR_TOP_METERS_PER_SECOND = 24;
const CAR_LEAVING_METERS_PER_SECOND = 11;
const CAR_SPEED_UP = 9;
const CAR_SLOW_DOWN = 16;
const CAR_TURN_DEGREES_PER_SECOND = 80;
/** A car this close to a player on foot, or to one who has stopped driving, stops for its officers. */
const CAR_STOPS_WITHIN_METERS = 14;
/** Close behind a driving player, a car that may not ram keeps this far back. */
const CAR_FOLLOW_METERS = 9;
const RAM_METERS = 3.6;
const RAM_PAUSE_SECONDS = 2.5;
const REVERSE_SECONDS = 1.1;
/** Going round a building, ways are tried this many degrees apart. */
const DETOUR_STEP_DEGREES = 15;
/** How far ahead an officer on foot looks for walls. */
const OFFICER_LOOK_AHEAD_METERS = 1.5;
/** The police see the player within these distances. */
const OFFICER_SIGHT_METERS = 45;
const CAR_SIGHT_METERS = 70;

function headingTowards(east: number, north: number): number {
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}

function wayOf(heading: number): [number, number] {
  const radians = (heading * Math.PI) / 180;
  return [Math.sin(radians), Math.cos(radians)];
}

/** Moves something on foot, sliding along a wall rather than stopping dead at it. */
function stepAround(
  mover: { east: number; north: number },
  eastBy: number,
  northBy: number,
  isBlocked: IsBlocked,
): void {
  if (!isBlocked(mover.east + eastBy, mover.north + northBy)) {
    mover.east += eastBy;
    mover.north += northBy;
  } else if (!isBlocked(mover.east + eastBy, mover.north)) {
    mover.east += eastBy;
  } else if (!isBlocked(mover.east, mover.north + northBy)) {
    mover.north += northBy;
  }
}

export function startOfficer(east: number, north: number, heading: number): Officer {
  return {
    east,
    north,
    heading,
    health: OFFICER_HEALTH,
    state: "chasing",
    fallen: 0,
    staggerFor: 0,
    staggerWay: [0, 0],
    staggerPace: STAGGER_METERS_PER_SECOND,
    holdingFor: 0,
    detourSide: 0,
  };
}

/** The player lands a hit on an officer: they stagger, and three punches' worth knock them out. */
export function punchOfficer(
  officer: Officer,
  fromEast: number,
  fromNorth: number,
  punches = 1,
): Incident {
  const awayEast = officer.east - fromEast;
  const awayNorth = officer.north - fromNorth;
  const away = Math.hypot(awayEast, awayNorth) || 1;
  officer.staggerWay = [awayEast / away, awayNorth / away];
  officer.staggerFor = STAGGER_SECONDS;
  officer.staggerPace = STAGGER_METERS_PER_SECOND;
  officer.holdingFor = 0;
  // A stun bolt or the blade counts as more than one punch.
  officer.health -= punches;
  if (officer.health <= 0) {
    officer.state = "down";
    return "officerKnockout";
  }
  return "officerAssault";
}

/**
 * The player's car hits an officer, going at `speed` with its nose at `heading`: fast, they
 * are thrown forward and knocked out; slowly, they stumble aside and carry on. Returns what
 * the police would call it, or null for a nudge.
 */
export function hitOfficerWithCar(
  officer: Officer,
  heading: number,
  speed: number,
): Incident | null {
  const hit = personHitBy(speed);
  if (!hit || officer.state === "down") {
    return null;
  }
  const [aheadEast, aheadNorth] = wayOf(heading);
  officer.holdingFor = 0;
  if (hit === "knocked down") {
    officer.staggerWay = [aheadEast, aheadNorth];
    officer.staggerFor = CAR_THROW_SECONDS;
    officer.staggerPace = Math.min(CAR_THROW_MOST_METERS_PER_SECOND, Math.abs(speed) * 0.6);
    officer.health = 0;
    officer.state = "down";
    return "officerKnockout";
  }
  officer.staggerWay = [aheadNorth, -aheadEast];
  officer.staggerFor = STAGGER_SECONDS;
  officer.staggerPace = STAGGER_METERS_PER_SECOND * 1.4;
  return null;
}

/**
 * Moves an officer on by a moment. `suspect` is null when the player is no longer wanted.
 * Says whether the officer has just arrested the player.
 */
export function stepOfficer(
  officer: Officer,
  seconds: number,
  suspect: Suspect | null,
  isBlocked: IsBlocked,
  wayToPlayer?: WayFinder,
): boolean {
  if (officer.state === "down") {
    officer.fallen = Math.min(1, officer.fallen + FALL_PER_SECOND * seconds);
  }
  // Staggering from a punch, or thrown by a car while falling.
  if (officer.staggerFor > 0) {
    const step = Math.min(seconds, officer.staggerFor);
    officer.staggerFor -= step;
    const [wayEast, wayNorth] = officer.staggerWay;
    stepAround(
      officer,
      wayEast * officer.staggerPace * step,
      wayNorth * officer.staggerPace * step,
      isBlocked,
    );
    return false;
  }
  if (officer.state === "down") {
    return false;
  }
  if (!suspect && officer.state === "chasing") {
    // No longer wanted: the officer turns and walks away.
    officer.state = "leaving";
    officer.heading = (officer.heading + 180) % 360;
  }
  if (officer.state === "leaving" || !suspect) {
    const [wayEast, wayNorth] = wayOf(officer.heading);
    stepAround(
      officer,
      wayEast * LEAVING_METERS_PER_SECOND * seconds,
      wayNorth * LEAVING_METERS_PER_SECOND * seconds,
      isBlocked,
    );
    officer.holdingFor = 0;
    return false;
  }
  const toEast = suspect.east - officer.east;
  const toNorth = suspect.north - officer.north;
  const distance = Math.hypot(toEast, toNorth);
  const straightAt = headingTowards(toEast, toNorth);
  const towards =
    (distance > CLOSE_IN_METERS ? wayToPlayer?.(officer.east, officer.north) : null) ?? straightAt;
  const canGrab = isFlying(suspect)
    ? false
    : suspect.isDriving
      ? distance < GRAB_CAR_METERS && Math.abs(suspect.speed) < STOPPED_CAR_METERS_PER_SECOND
      : distance < GRAB_METERS;
  if (canGrab) {
    officer.heading = straightAt;
    officer.holdingFor += seconds;
    return officer.holdingFor >= ARREST_SECONDS;
  }
  officer.holdingFor = 0;
  // Run at the player, stopping just short of them, and round any building in the way.
  const way = wayRound(officer, towards, OFFICER_LOOK_AHEAD_METERS, isBlocked);
  const run = Math.min(OFFICER_METERS_PER_SECOND * seconds, Math.max(0, distance - 0.9));
  if (way === null) {
    stepAround(officer, (toEast / distance) * run, (toNorth / distance) * run, isBlocked);
    return false;
  }
  officer.heading = way;
  const [wayEast, wayNorth] = wayOf(way);
  stepAround(officer, wayEast * run, wayNorth * run, isBlocked);
  return false;
}

export function startPoliceCar(east: number, north: number, heading: number): PoliceCar {
  return {
    east,
    north,
    heading,
    speed: 0,
    crew: 2,
    state: "chasing",
    ramPause: 0,
    reversingFor: 0,
    detourSide: 0,
  };
}

/** Turning from a heading one way in steps, the first way clear for a distance ahead. */
function firstClearWay(
  mover: { east: number; north: number },
  from: number,
  side: 1 | -1,
  lookAhead: number,
  isBlocked: IsBlocked,
): { heading: number; turned: number } | null {
  for (let turned = 0; turned <= 180; turned += DETOUR_STEP_DEGREES) {
    const heading = (from + side * turned + 360) % 360;
    const [wayEast, wayNorth] = wayOf(heading);
    if (!isBlocked(mover.east + wayEast * lookAhead, mover.north + wayNorth * lookAhead)) {
      return { heading, turned };
    }
  }
  return null;
}

/**
 * The way to go: straight at the target if that is clear for a distance ahead, or else round
 * the building in the way. Going round, it keeps turning the same way, the side that first
 * looked shorter, so it follows the wall instead of dithering, until the way is clear again.
 * Null if every way is blocked.
 */
function wayRound(
  mover: { east: number; north: number; detourSide: -1 | 0 | 1 },
  straightAt: number,
  lookAhead: number,
  isBlocked: IsBlocked,
): number | null {
  if (firstClearWay(mover, straightAt, 1, lookAhead, isBlocked)?.turned === 0) {
    mover.detourSide = 0;
    return straightAt;
  }
  if (mover.detourSide === 0) {
    const right = firstClearWay(mover, straightAt, 1, lookAhead, isBlocked);
    const left = firstClearWay(mover, straightAt, -1, lookAhead, isBlocked);
    mover.detourSide = left && (!right || left.turned < right.turned) ? -1 : 1;
  }
  return firstClearWay(mover, straightAt, mover.detourSide, lookAhead, isBlocked)?.heading ?? null;
}

/**
 * Moves a police car on by a moment. `suspect` is null when the player is no longer wanted;
 * `mayRam` lets the car drive into the player's car. Says how many officers got out, and how
 * hard the car rammed the player (0 if it did not).
 */
export function stepPoliceCar(
  car: PoliceCar,
  seconds: number,
  suspect: Suspect | null,
  mayRam: boolean,
  isBlocked: IsBlocked,
  wayToPlayer?: WayFinder,
): { officersOut: number; ram: number } {
  const result = { officersOut: 0, ram: 0 };
  car.ramPause = Math.max(0, car.ramPause - seconds);
  if (!suspect && car.state === "chasing") {
    car.state = "leaving";
  }
  if (car.state === "stopped") {
    car.speed = 0;
    return result;
  }
  let wantedHeading = car.heading;
  let wantedSpeed = CAR_LEAVING_METERS_PER_SECOND;
  if (car.state === "chasing" && suspect) {
    const toEast = suspect.east - car.east;
    const toNorth = suspect.north - car.north;
    const distance = Math.hypot(toEast, toNorth);
    wantedHeading =
      (distance > CLOSE_IN_METERS ? wayToPlayer?.(car.east, car.north) : null) ??
      headingTowards(toEast, toNorth);
    const hasStopped =
      !suspect.isDriving || Math.abs(suspect.speed) < STOPPED_CAR_METERS_PER_SECOND;
    if (isFlying(suspect)) {
      // A car cannot reach a helicopter: it keeps up below, at a distance.
      wantedSpeed = distance > CAR_STOPS_WITHIN_METERS ? CAR_TOP_METERS_PER_SECOND * 0.8 : 0;
    } else if (hasStopped && distance < CAR_STOPS_WITHIN_METERS) {
      wantedSpeed = 0;
      if (Math.abs(car.speed) < 0.5) {
        car.state = "stopped";
        result.officersOut = car.crew;
        car.crew = 0;
        return result;
      }
    } else if (mayRam) {
      wantedSpeed = CAR_TOP_METERS_PER_SECOND;
      if (distance < RAM_METERS && car.ramPause === 0) {
        result.ram = Math.max(1, Math.abs(car.speed - suspect.speed));
        car.ramPause = RAM_PAUSE_SECONDS;
        car.speed *= 0.3;
      }
    } else {
      // Keeps up close behind, but does not drive into the player.
      wantedSpeed = Math.min(
        CAR_TOP_METERS_PER_SECOND,
        Math.max(0, suspect.speed + (distance - CAR_FOLLOW_METERS) * 1.5),
      );
    }
  }
  if (car.reversingFor > 0) {
    car.reversingFor = Math.max(0, car.reversingFor - seconds);
    wantedSpeed = -5;
    // Backing out, it turns the other way, to come out facing round the obstacle.
    wantedHeading = car.heading - 60;
  } else {
    const lookAhead = Math.max(4, Math.abs(car.speed) * 0.6);
    const steering = wayRound(car, wantedHeading, lookAhead, isBlocked);
    if (steering === null) {
      car.reversingFor = REVERSE_SECONDS;
    } else {
      wantedHeading = steering;
    }
  }
  const change = wantedSpeed - car.speed;
  const rate = Math.abs(wantedSpeed) > Math.abs(car.speed) ? CAR_SPEED_UP : CAR_SLOW_DOWN;
  car.speed += Math.sign(change) * Math.min(Math.abs(change), rate * seconds);
  // A car can only turn while it is moving, and turns quickest once it is under way.
  const grip = Math.min(1, Math.abs(car.speed) / 6);
  const turn = shortestTurn(car.heading, wantedHeading);
  const most = CAR_TURN_DEGREES_PER_SECOND * grip * seconds;
  car.heading = (car.heading + Math.max(-most, Math.min(most, turn)) + 360) % 360;
  const [wayEast, wayNorth] = wayOf(car.heading);
  const nextEast = car.east + wayEast * car.speed * seconds;
  const nextNorth = car.north + wayNorth * car.speed * seconds;
  if (isBlocked(nextEast, nextNorth)) {
    car.speed = 0;
    car.reversingFor = REVERSE_SECONDS;
  } else {
    car.east = nextEast;
    car.north = nextNorth;
  }
  return result;
}

/** Whether any officer, police car or police helicopter on the chase can see the player. */
export function canPoliceSee(
  officers: Officer[],
  cars: PoliceCar[],
  suspect: Suspect,
  helis: PoliceHeli[] = [],
): boolean {
  const within = (thing: { east: number; north: number }, meters: number): boolean =>
    Math.hypot(thing.east - suspect.east, thing.north - suspect.north) < meters;
  return (
    officers.some(
      (officer) => officer.state === "chasing" && within(officer, OFFICER_SIGHT_METERS),
    ) ||
    cars.some((car) => car.state !== "leaving" && within(car, CAR_SIGHT_METERS)) ||
    helis.some((heli) => heli.state === "circling" && within(heli, HELI_SIGHT_METERS))
  );
}

/**
 * A police helicopter: it flies in from afar, circles over the player with its searchlight
 * on them, and flies off when the chase is over.
 */
export interface PoliceHeli {
  east: number;
  north: number;
  altitude: number;
  /** Degrees clockwise from north: the way it is flying. */
  heading: number;
  state: "coming" | "circling" | "leaving";
  /** Where on its circle round the player it is, in radians. */
  orbit: number;
}

/** It circles this far out from the player, this high above them, this fast. */
export const POLICE_HELI_ORBIT = { radius: 45, above: 45, lowest: 55, radiansPerSecond: 0.22 };
const HELI_METERS_PER_SECOND = 34;
const HELI_CLIMB_METERS_PER_SECOND = 8;
/** From up there it sees the player from far off. */
const HELI_SIGHT_METERS = 300;
/** It turns up from this far away. */
export const HELI_ARRIVES_FROM_METERS = 500;

/** A police helicopter starting out far away from the player, on its way to them. */
export function startPoliceHeli(suspect: Suspect, fromRadians: number): PoliceHeli {
  return {
    east: suspect.east + Math.cos(fromRadians) * HELI_ARRIVES_FROM_METERS,
    north: suspect.north + Math.sin(fromRadians) * HELI_ARRIVES_FROM_METERS,
    altitude: 90,
    heading: 0,
    state: "coming",
    orbit: fromRadians,
  };
}

/** Moves a police helicopter on for one step: in to its circle, round it, or away. */
export function stepPoliceHeli(heli: PoliceHeli, seconds: number, suspect: Suspect | null): void {
  if (!suspect) {
    heli.state = "leaving";
  }
  let targetEast: number;
  let targetNorth: number;
  let targetAltitude: number;
  if (heli.state === "leaving" || !suspect) {
    // Straight on the way it faces, climbing away.
    const facing = (heli.heading * Math.PI) / 180;
    targetEast = heli.east + Math.sin(facing) * 100;
    targetNorth = heli.north + Math.cos(facing) * 100;
    targetAltitude = 140;
  } else {
    if (heli.state === "circling") {
      heli.orbit += POLICE_HELI_ORBIT.radiansPerSecond * seconds;
    }
    targetEast = suspect.east + Math.cos(heli.orbit) * POLICE_HELI_ORBIT.radius;
    targetNorth = suspect.north + Math.sin(heli.orbit) * POLICE_HELI_ORBIT.radius;
    targetAltitude = Math.max(
      POLICE_HELI_ORBIT.lowest,
      (suspect.altitude ?? 0) + POLICE_HELI_ORBIT.above,
    );
  }
  const toEast = targetEast - heli.east;
  const toNorth = targetNorth - heli.north;
  const distance = Math.hypot(toEast, toNorth);
  const step = Math.min(distance, HELI_METERS_PER_SECOND * seconds);
  if (distance > 0.01) {
    heli.east += (toEast / distance) * step;
    heli.north += (toNorth / distance) * step;
    if (step > 0.01) {
      heli.heading = headingTowards(toEast, toNorth);
    }
  }
  const climb = Math.max(
    -HELI_CLIMB_METERS_PER_SECOND * seconds,
    Math.min(HELI_CLIMB_METERS_PER_SECOND * seconds, targetAltitude - heli.altitude),
  );
  heli.altitude += climb;
  if (heli.state === "coming" && distance < 10) {
    heli.state = "circling";
  }
}
