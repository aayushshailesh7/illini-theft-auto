import type { Road, RoadKind } from "./worldData";

/** A car parked at the side of a street, in metres from the world's origin. */
export interface ParkedSpot {
  east: number;
  north: number;
  /** Degrees clockwise from north. */
  heading: number;
  color: string;
}

/** Someone or something moving along a road: a car in traffic or a person on a path. */
export interface Mover {
  road: number;
  /** The point of the road's line it last passed, counting from 0. */
  segment: number;
  /** How far past that point it is, in metres. */
  along: number;
  /** 1 to travel the way the road's points go, -1 the other way. */
  direction: 1 | -1;
  /** Metres a second. */
  speed: number;
  /** How far to the right of the road's middle it keeps, in metres. */
  offset: number;
  /** How far it has stepped aside from its usual line, to the right if positive. */
  push?: number;
  /** Seconds it will keep running from a car driven at it. */
  fleeFor?: number;
  /** Seconds a car has been coming at it, for the moment it takes to notice. */
  alarmedFor?: number;
}

/** What people on foot need to know about the player, to keep out of the way. */
export interface PlayerNearby {
  east: number;
  north: number;
  isDriving: boolean;
  /** Metres a second. */
  speed: number;
  /** How high above the ground the player is flying, in metres, if they are. */
  altitude?: number;
}

/** People step aside for a walker this close. */
const PERSONAL_SPACE_METERS = 2.4;
const STEP_ASIDE_METERS = 1.3;
/** A car coming faster than this, this close, makes people jump out of the way and run. */
const DANGER_SPEED = 4;
const DANGER_METERS = 11;
const JUMP_ASIDE_METERS = 3.6;

/** Where a mover is, in metres from the world's origin, and which way it faces. */
export interface MoverPose {
  east: number;
  north: number;
  heading: number;
}

/** Ordinary car colours, mostly greys, whites and blacks with a few bright ones. */
export const CAR_COLORS = [
  "#f2f2f0",
  "#1d1f22",
  "#8d9196",
  "#c7cacd",
  "#283a5c",
  "#8c1f1f",
  "#e5e1d8",
  "#3d4a3f",
  "#2a2a2a",
  "#d97a1c",
];
/** A parked car on one side of a street every so far, where there is one. */
const PARKING_SPACING_METERS = 9;
/** The share of parking spaces that have a car in. */
const PARKING_OCCUPANCY = 0.2;
/** How far in from the edge of the street a parked car's middle is: tight against the kerb. */
const PARKING_INSET_METERS = 0.9;
/** A lane of traffic keeps this far from the middle of a parked car, and of the road. */
const LANE_FROM_PARKED_METERS = 2;
const LEAST_LANE_OFFSET_METERS = 0.95;

/**
 * How far to the right of a road's middle its traffic drives. One-way roads use the middle.
 * Streets with cars parked along them leave those cars room, so traffic does not drive
 * through them; main roads, with no parking, use the middle of each half.
 */
export function trafficLaneOffset(road: Road): number {
  if (road.isOneWay) {
    return 0;
  }
  const quarter = road.width / 4;
  return road.kind === "street"
    ? Math.max(
        LEAST_LANE_OFFSET_METERS,
        Math.min(quarter, road.width / 2 - PARKING_INSET_METERS - LANE_FROM_PARKED_METERS),
      )
    : quarter;
}
/** Grid squares for finding roads near a point quickly. */
const GRID_METERS = 150;

/** Degrees clockwise from north for a step of so far east and so far north. */
export function compassHeading(stepEast: number, stepNorth: number): number {
  return ((Math.atan2(stepEast, stepNorth) * 180) / Math.PI + 360) % 360;
}

/**
 * Parks cars along both sides of residential streets: every few metres there is a space, and
 * some spaces have a car in, facing the way traffic on that side goes. `random` returns a
 * number from 0 up to 1, as Math.random does.
 */
export function parkedSpotsAlong(roads: Road[], random: () => number): ParkedSpot[] {
  const spots: ParkedSpot[] = [];
  for (const road of roads) {
    if (road.kind !== "street" || road.isOneWay) {
      continue;
    }
    const inset = road.width / 2 - PARKING_INSET_METERS;
    for (let index = 0; index + 3 < road.points.length; index += 2) {
      const [east0, north0, east1, north1] = road.points.slice(index, index + 4);
      const length = Math.hypot(east1 - east0, north1 - north0);
      const [alongEast, alongNorth] = [(east1 - east0) / length, (north1 - north0) / length];
      // Spaces start a little way in from each end, clear of junctions.
      for (let distance = 6; distance < length - 6; distance += PARKING_SPACING_METERS) {
        for (const side of [1, -1]) {
          if (random() >= PARKING_OCCUPANCY) {
            continue;
          }
          // To the right of the way along is (north, -east); the left side faces the other way.
          spots.push({
            east: east0 + alongEast * distance + alongNorth * inset * side,
            north: north0 + alongNorth * distance - alongEast * inset * side,
            heading: compassHeading(alongEast * side, alongNorth * side),
            color: CAR_COLORS[Math.floor(random() * CAR_COLORS.length)],
          });
        }
      }
    }
  }
  return spots;
}

/** Where a mover is: along its road, kept to its side. */
export function poseOf(mover: Mover, roads: Road[]): MoverPose {
  const { points } = roads[mover.road];
  const start = mover.segment * 2;
  const end = start + 2 * mover.direction;
  const [east0, north0] = [points[start], points[start + 1]];
  const [east1, north1] = [points[end], points[end + 1]];
  const length = Math.hypot(east1 - east0, north1 - north0) || 1;
  const [alongEast, alongNorth] = [(east1 - east0) / length, (north1 - north0) / length];
  const sideways = mover.offset + (mover.push ?? 0);
  return {
    east: east0 + alongEast * mover.along + alongNorth * sideways,
    north: north0 + alongNorth * mover.along - alongEast * sideways,
    heading: compassHeading(alongEast, alongNorth),
  };
}

/**
 * How someone on foot reacts to the player: how far to step aside (to the right of the way
 * they are going if positive, away from the player), and whether to run. They make room for
 * someone walking close by, and jump clear of a car driven at them.
 */
export function reactionTo(
  pose: MoverPose,
  player: PlayerNearby | null,
): { push: number; isFleeing: boolean } {
  if (!player) {
    return { push: 0, isFleeing: false };
  }
  const toPlayerEast = player.east - pose.east;
  const toPlayerNorth = player.north - pose.north;
  const distance = Math.hypot(toPlayerEast, toPlayerNorth);
  const isDanger = player.isDriving && player.speed > DANGER_SPEED && distance < DANGER_METERS;
  const isCrowding = distance < PERSONAL_SPACE_METERS;
  if (!isDanger && !isCrowding) {
    return { push: 0, isFleeing: false };
  }
  // Which side of their path the player is on: to their right if positive.
  const facing = (pose.heading * Math.PI) / 180;
  const playerToTheRight = toPlayerEast * Math.cos(facing) - toPlayerNorth * Math.sin(facing);
  const away = playerToTheRight > 0 ? -1 : 1;
  return {
    push: away * (isDanger ? JUMP_ASIDE_METERS : STEP_ASIDE_METERS),
    isFleeing: isDanger,
  };
}

/**
 * Moves a mover on along its road. Returns false when it reaches the end of the road, where
 * the caller decides what happens next: a car turns off and another appears elsewhere, and a
 * person turns round.
 */
export function stepMover(mover: Mover, roads: Road[], seconds: number): boolean {
  const { points } = roads[mover.road];
  const lastPoint = points.length / 2 - 1;
  mover.along += mover.speed * seconds;
  for (;;) {
    const next = mover.segment + mover.direction;
    if (next < 0 || next > lastPoint) {
      return false;
    }
    const length = Math.hypot(
      points[next * 2] - points[mover.segment * 2],
      points[next * 2 + 1] - points[mover.segment * 2 + 1],
    );
    if (mover.along < length) {
      return true;
    }
    mover.along -= length;
    mover.segment = next;
  }
}

/** Sends a mover back the way it came, from where it stands. */
export function turnAround(mover: Mover, roads: Road[]): void {
  const lastPoint = roads[mover.road].points.length / 2 - 1;
  const next = mover.segment + mover.direction;
  if (next >= 0 && next <= lastPoint) {
    const { points } = roads[mover.road];
    const length = Math.hypot(
      points[next * 2] - points[mover.segment * 2],
      points[next * 2 + 1] - points[mover.segment * 2 + 1],
    );
    mover.along = Math.max(0, length - mover.along);
    mover.segment = next;
  } else {
    mover.along = 0;
  }
  mover.direction = mover.direction === 1 ? -1 : 1;
}

/**
 * A quick way to find the points of certain kinds of road near a spot, for putting movers
 * where the player can see them.
 */
export function createRoadFinder(roads: Road[], kinds: RoadKind[]) {
  const grid = new Map<string, [number, number][]>();
  const cellOf = (east: number, north: number): string =>
    `${Math.floor(east / GRID_METERS)},${Math.floor(north / GRID_METERS)}`;
  roads.forEach((road, roadIndex) => {
    if (!kinds.includes(road.kind) || road.points.length < 4) {
      return;
    }
    for (let point = 0; point < road.points.length / 2; point += 1) {
      const key = cellOf(road.points[point * 2], road.points[point * 2 + 1]);
      const entries = grid.get(key) ?? [];
      entries.push([roadIndex, point]);
      grid.set(key, entries);
    }
  });

  return {
    /**
     * A new mover at a random point of a road between two distances from a spot, or null if
     * there is none there.
     */
    spawn(
      east: number,
      north: number,
      nearest: number,
      furthest: number,
      speed: number,
      offset: (road: Road) => number,
      random: () => number,
    ): Mover | null {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const angle = random() * Math.PI * 2;
        const distance = nearest + random() * (furthest - nearest);
        const entries = grid.get(
          cellOf(east + Math.cos(angle) * distance, north + Math.sin(angle) * distance),
        );
        if (!entries) {
          continue;
        }
        const [roadIndex, point] = entries[Math.floor(random() * entries.length)];
        const lastPoint = roads[roadIndex].points.length / 2 - 1;
        // At the last point it can only go back; at the first, only forward.
        const direction: 1 | -1 = point === lastPoint || (point > 0 && random() < 0.5) ? -1 : 1;
        return {
          road: roadIndex,
          segment: point,
          along: 0,
          direction,
          speed,
          offset: offset(roads[roadIndex]),
        };
      }
      return null;
    },
  };
}
