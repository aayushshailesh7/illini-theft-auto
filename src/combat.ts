/**
 * The rules of the sci-fi gear: an inventory of a blaster and an energy blade, and the
 * hostile security drones overhead. Since 2026-11-10 the blaster's stun bolts and the blade
 * work on people too, as fists do (see brawl.ts and PLAN.md): they knock people out, with no
 * blood, and nobody is shown killed.
 */

export type Item = "hands" | "blaster" | "blade";

/** What the player carries, in the order of the number keys that pick each one. */
export const INVENTORY: { item: Item; name: string }[] = [
  { item: "hands", name: "Hands" },
  { item: "blaster", name: "Blaster" },
  { item: "blade", name: "Energy blade" },
];

/** A security drone, in metres from the world's origin. */
export interface Drone {
  east: number;
  north: number;
  height: number;
  /** Where on its circle round the player it is, in radians. */
  angle: number;
  /** How far from the player it circles. */
  radius: number;
  /** Seconds until it can be seen again after being knocked down, or 0 while flying. */
  downFor: number;
}

/** A blaster bolt in flight. */
export interface Bolt {
  east: number;
  north: number;
  height: number;
  /** Which way it flies, as a unit vector [east, up, north]. */
  direction: [number, number, number];
  /** Metres it has flown, so it can be dropped once it is far away. */
  flown: number;
}

export const BOLT_SPEED_METERS_PER_SECOND = 140;
export const BOLT_RANGE_METERS = 250;
/** How close a bolt or blade has to come to a drone's middle to hit it. */
export const DRONE_RADIUS_METERS = 1.3;
/** How far the blade reaches, and how wide its swing is either side of straight ahead. */
export const BLADE_REACH_METERS = 3.2;
const BLADE_ARC_COSINE = Math.cos(Math.PI / 3);
/** Drones circle the player this far away and this high, swooping down now and then. */
const CIRCLE_SPEED_RADIANS_PER_SECOND = 0.35;
const CRUISING_HEIGHT_METERS = 10;
const SWOOP_LOWEST_METERS = 2.2;
const CHASE_METERS_PER_SECOND = 6;
/** How long a downed drone stays down before another takes its place. */
export const RESPAWN_SECONDS = 6;

/** The item a number key picks: 1 for the first, and so on. Null for any other key. */
export function itemForKey(code: string): Item | null {
  const match = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  if (!match) {
    return null;
  }
  return INVENTORY[Number(match[1]) - 1]?.item ?? null;
}

/**
 * Moves a drone for one step: round its circle about the player, drifting in towards it,
 * and swooping low on part of each lap, which is when the blade can reach it.
 */
export function stepDrone(
  drone: Drone,
  seconds: number,
  playerEast: number,
  playerNorth: number,
  time: number,
): void {
  if (drone.downFor > 0) {
    drone.downFor = Math.max(0, drone.downFor - seconds);
    return;
  }
  drone.angle += CIRCLE_SPEED_RADIANS_PER_SECOND * seconds * (drone.radius > 20 ? 1 : 1.6);
  const wantedEast = playerEast + Math.cos(drone.angle) * drone.radius;
  const wantedNorth = playerNorth + Math.sin(drone.angle) * drone.radius;
  const gapEast = wantedEast - drone.east;
  const gapNorth = wantedNorth - drone.north;
  const gap = Math.hypot(gapEast, gapNorth);
  const step = Math.min(gap, CHASE_METERS_PER_SECOND * seconds * Math.max(1, gap / 20));
  if (gap > 0) {
    drone.east += (gapEast / gap) * step;
    drone.north += (gapNorth / gap) * step;
  }
  // Each drone swoops at its own time, from cruising height down to just above head height.
  const swoop = Math.max(0, Math.sin(time * 0.0007 + drone.radius));
  drone.height =
    CRUISING_HEIGHT_METERS - (CRUISING_HEIGHT_METERS - SWOOP_LOWEST_METERS) * swoop ** 3;
}

/** Moves a bolt on. Returns false once it has flown out of range. */
export function stepBolt(bolt: Bolt, seconds: number): boolean {
  const distance = BOLT_SPEED_METERS_PER_SECOND * seconds;
  bolt.east += bolt.direction[0] * distance;
  bolt.height += bolt.direction[1] * distance;
  bolt.north += bolt.direction[2] * distance;
  bolt.flown += distance;
  return bolt.flown < BOLT_RANGE_METERS && bolt.height > 0;
}

/**
 * The first flying drone a straight line passes close enough to hit, going from one point to
 * another, each as [east, up, north]; or -1 if it misses them all.
 */
export function droneHitAlong(
  from: [number, number, number],
  to: [number, number, number],
  drones: Drone[],
): number {
  const along = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const lengthSquared = along[0] ** 2 + along[1] ** 2 + along[2] ** 2 || 1;
  let hit = -1;
  let nearestShare = Infinity;
  drones.forEach((drone, index) => {
    if (drone.downFor > 0) {
      return;
    }
    const toDrone = [drone.east - from[0], drone.height - from[1], drone.north - from[2]];
    // How far along the line the closest point to the drone is, from 0 at the start to 1.
    const share = Math.max(
      0,
      Math.min(
        1,
        (toDrone[0] * along[0] + toDrone[1] * along[1] + toDrone[2] * along[2]) / lengthSquared,
      ),
    );
    const miss = Math.hypot(
      toDrone[0] - along[0] * share,
      toDrone[1] - along[1] * share,
      toDrone[2] - along[2] * share,
    );
    if (miss <= DRONE_RADIUS_METERS && share < nearestShare) {
      nearestShare = share;
      hit = index;
    }
  });
  return hit;
}

/**
 * Whether something is within a swing of the blade: within `reach` of the eye, and in front,
 * inside the arc of the swing. `toEast` and `toNorth` are how far it is from the eye over the
 * ground and `toUp` how far above it; `aheadEast` and `aheadNorth` are the unit vector the
 * player faces along. A plain test with no square roots or angles unless it is in reach, so
 * it stays cheap however many things are tried.
 */
export function isInBladeArc(
  toEast: number,
  toNorth: number,
  toUp: number,
  aheadEast: number,
  aheadNorth: number,
  reach: number,
): boolean {
  const flatSquared = toEast * toEast + toNorth * toNorth;
  if (flatSquared + toUp * toUp > reach * reach) {
    return false;
  }
  // Right on top of the player counts, whichever way they face.
  const flat = Math.sqrt(flatSquared);
  return flat < 1e-6 || toEast * aheadEast + toNorth * aheadNorth >= flat * BLADE_ARC_COSINE;
}

/**
 * The flying drones a swing of the blade reaches: within reach of the player's eye, and in
 * front of them, within the arc of the swing. `heading` is in compass degrees.
 */
export function dronesInBladeReach(
  east: number,
  north: number,
  eyeHeight: number,
  heading: number,
  drones: Drone[],
): number[] {
  const facing = (heading * Math.PI) / 180;
  const [aheadEast, aheadNorth] = [Math.sin(facing), Math.cos(facing)];
  const reached: number[] = [];
  drones.forEach((drone, index) => {
    const isReached =
      drone.downFor === 0 &&
      isInBladeArc(
        drone.east - east,
        drone.north - north,
        drone.height - eyeHeight,
        aheadEast,
        aheadNorth,
        BLADE_REACH_METERS + DRONE_RADIUS_METERS,
      );
    if (isReached) {
      reached.push(index);
    }
  });
  return reached;
}

/**
 * How far a point is from the nearest part of a straight line between two others, each as
 * [east, up, north]: for telling whether a bolt's flight this frame passed through someone.
 */
export function distanceFromPath(
  from: [number, number, number],
  to: [number, number, number],
  east: number,
  up: number,
  north: number,
): number {
  const along = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const toPoint = [east - from[0], up - from[1], north - from[2]];
  const lengthSquared = along[0] ** 2 + along[1] ** 2 + along[2] ** 2 || 1;
  const share = Math.max(
    0,
    Math.min(
      1,
      (toPoint[0] * along[0] + toPoint[1] * along[1] + toPoint[2] * along[2]) / lengthSquared,
    ),
  );
  return Math.hypot(
    toPoint[0] - along[0] * share,
    toPoint[1] - along[1] * share,
    toPoint[2] - along[2] * share,
  );
}

/** A bolt or the blade reaches someone whose chest is within this of it. */
export const PERSON_RADIUS_METERS = 0.55;
/** How high above the ground a standing person's chest is. */
export const CHEST_HEIGHT_METERS = 1.2;
