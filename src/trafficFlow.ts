/**
 * How traffic behaves round other vehicles. Cars and buses still follow their road, but each
 * driver now looks at the strip of road ahead and slows for whatever is in it: the car in
 * front, a bus crossing, a parked car sticking out, the player's car, or the player on foot.
 * They queue with a gap, give way at crossings, and are never moved into another vehicle. A
 * vehicle the player crashes into is knocked off its line and steers back onto it.
 *
 * Positions are in metres east and north of the map's origin, speeds in metres a second.
 */

import { boxOverlap, gapAhead, VEHICLE_SIZES, type CarBox } from "./carCollisions";
import { createSpatialGrid } from "./spatialGrid";
import { poseOf, stepMover, type Mover } from "./traffic";
import type { Road } from "./worldData";

export type VehicleKind = keyof typeof VEHICLE_SIZES;

/** A car or bus in traffic. Its mover's speed is how fast it is going right now. */
export interface Vehicle {
  kind: VehicleKind;
  mover: Mover;
  /** The speed it settles at on a clear road. */
  cruise: number;
  /** Where it is, with any shove, for others to look at and run into. */
  box: CarBox;
  /** How far a crash has knocked it off its line, how fast it is still sliding, and its spin. */
  shove: [number, number];
  shoveSpeed: [number, number];
  spinDegrees: number;
  /** Seconds it has been standing still, for giving up on a jam. */
  stoppedFor: number;
  /** What it last slowed down for most, for finding out why traffic stands still. */
  waitingFor: WaitReason;
}

/** What a vehicle in traffic slowed down for. */
export type WaitReason =
  "nothing" | "following" | "crossing" | "oncoming" | "parked" | "player" | "blocked";

/** A vehicle in traffic ran into something that is not traffic, such as the player's car. */
export interface Bump {
  /** Which of the `others` it hit. */
  other: number;
  /** How fast it was going, which way, and how heavy it is. */
  speed: number;
  heading: number;
  mass: number;
}

/** Drivers look this far ahead of their nose, and stop this far short of what is there. */
const LOOK_AHEAD_METERS = 26;
const STOPPING_GAP_METERS = 1.8;
/** The strip a driver watches is this much wider than the vehicle, either side. */
const LANE_MARGIN_METERS = 0.1;
/** A driver's speed for each metre of clear road beyond the stopping gap. */
const SPEED_PER_METER_OF_GAP = 0.8;
const SPEEDING_UP = 3;
const CREEPING_SPEED = 0.25;
const BRAKING = 14;
/** An oncoming vehicle whose middle is this near the line ahead of a driver is head-on. */
const HEAD_ON_METERS = 0.7;
/** Headings this far apart, either way, are crossing rather than following or oncoming. */
const CROSSING_DEGREES = [40, 140];
/** A knocked vehicle's slide dies away, and it steers back to its line, at these rates a second. */
const SLIDE_FRICTION = 4.5;
const BACK_TO_LINE = 1.1;
const SPIN_FADE = 2.2;
const MOST_SPIN_DEGREES = 28;
const SPIN_DEGREES_PER_METER_PER_SECOND = 3.5;
/** A vehicle going faster than this when it is stopped by something counts as bumping it. */
const BUMP_SPEED = 1.5;
/** Vehicles are filed in squares this wide; the widest search reaches a bus's length further. */
const CELL_METERS = 16;
const SEARCH_METERS = LOOK_AHEAD_METERS + VEHICLE_SIZES.bus.halfLength * 2;
/** Boxes may touch by this much before it counts as one inside the other. */
const TOUCHING_METERS = 0.02;

/** A new vehicle on its line, going at its cruising speed. */
export function createVehicle(kind: VehicleKind, mover: Mover, roads: Road[]): Vehicle {
  const pose = poseOf(mover, roads);
  return {
    kind,
    mover,
    cruise: mover.speed,
    box: { ...pose, ...VEHICLE_SIZES[kind] },
    shove: [0, 0],
    shoveSpeed: [0, 0],
    spinDegrees: 0,
    stoppedFor: 0,
    waitingFor: "nothing",
  };
}

/**
 * A crash changes a vehicle's velocity by so much east and north. What runs along its road
 * changes its speed; the rest slides it sideways off its line and spins it a little.
 */
export function shoveVehicle(vehicle: Vehicle, east: number, north: number): void {
  const radians = (vehicle.box.heading * Math.PI) / 180;
  const [aheadEast, aheadNorth] = [Math.sin(radians), Math.cos(radians)];
  const along = east * aheadEast + north * aheadNorth;
  const speed = vehicle.mover.speed + along;
  vehicle.mover.speed = Math.max(0, speed);
  // A shove backwards beyond a stop, and all of a shove sideways, become a slide.
  const backwards = Math.min(0, speed);
  const sideways = east * aheadNorth - north * aheadEast;
  vehicle.shoveSpeed[0] += aheadEast * backwards + aheadNorth * sideways;
  vehicle.shoveSpeed[1] += aheadNorth * backwards - aheadEast * sideways;
  vehicle.spinDegrees = Math.max(
    -MOST_SPIN_DEGREES,
    Math.min(MOST_SPIN_DEGREES, vehicle.spinDegrees + sideways * SPIN_DEGREES_PER_METER_PER_SECOND),
  );
}

/** The smallest angle between two headings, from 0 to 180 degrees. */
function headingsApart(first: number, second: number): number {
  return Math.abs(((((first - second) % 360) + 540) % 360) - 180);
}

export interface TrafficFlow {
  /** The vehicles that stand still: parked cars. Traffic stops for them and never enters them. */
  setParked(parked: CarBox[]): void;
  /**
   * Moves every vehicle on by a moment. `others` are things that are not traffic but are in
   * the road now: the player's car, or the player on foot. Says which vehicles reached the
   * end of their road, by their place in the list, and which ran into one of the others.
   */
  step(
    vehicles: (Vehicle | null)[],
    roads: Road[],
    seconds: number,
    others: CarBox[],
  ): { ended: number[]; bumps: Bump[] };
  /** Whether a spot is clear of every vehicle and parked car by a distance, for a new arrival. */
  isClear(vehicles: (Vehicle | null)[], east: number, north: number, meters: number): boolean;
}

export function createTrafficFlow(): TrafficFlow {
  const moving = createSpatialGrid(CELL_METERS);
  const parkedGrid = createSpatialGrid(CELL_METERS);
  let parked: CarBox[] = [];
  const candidate: CarBox = { east: 0, north: 0, heading: 0, halfLength: 0, halfWidth: 0 };

  /** How much deeper into another box a move would take a vehicle than it already is. */
  function isDeeper(before: CarBox, after: CarBox, other: CarBox): boolean {
    const now = boxOverlap(after, other);
    if (!now || now.depth <= TOUCHING_METERS) {
      return false;
    }
    return now.depth > (boxOverlap(before, other)?.depth ?? 0) + 1e-4;
  }

  return {
    setParked(next) {
      parked = next;
      parkedGrid.clear();
      next.forEach((box, index) => parkedGrid.insert(index, box.east, box.north));
    },

    isClear(vehicles, east, north, meters) {
      let isClear = true;
      const tooClose = (box: CarBox): boolean =>
        Math.hypot(box.east - east, box.north - north) < meters + box.halfLength;
      moving.forEachNear(east, north, meters + VEHICLE_SIZES.bus.halfLength, (id) => {
        const vehicle = vehicles[id];
        if (vehicle && tooClose(vehicle.box)) {
          isClear = false;
        }
        return !isClear;
      });
      if (isClear) {
        parkedGrid.forEachNear(east, north, meters + VEHICLE_SIZES.car.halfLength, (id) => {
          isClear = !tooClose(parked[id]);
          return !isClear;
        });
      }
      return isClear;
    },

    step(vehicles, roads, seconds, others) {
      const ended: number[] = [];
      const bumps: Bump[] = [];
      moving.clear();
      vehicles.forEach((vehicle, index) => {
        if (vehicle) {
          moving.insert(index, vehicle.box.east, vehicle.box.north);
        }
      });

      vehicles.forEach((vehicle, index) => {
        if (!vehicle) {
          return;
        }
        const { box, mover } = vehicle;
        const watched = box.halfWidth + LANE_MARGIN_METERS;
        let allowed = vehicle.cruise;
        vehicle.waitingFor = "nothing";
        const slowFor = (gap: number | null, reason: WaitReason): void => {
          if (gap === null) {
            return;
          }
          const speed = Math.max(0, (gap - STOPPING_GAP_METERS) * SPEED_PER_METER_OF_GAP);
          if (speed < allowed) {
            allowed = speed;
            vehicle.waitingFor = reason;
          }
        };

        // Other traffic: the car in front, and whatever is crossing.
        moving.forEachNear(box.east, box.north, SEARCH_METERS, (id) => {
          const other = vehicles[id];
          if (id === index || !other) {
            return;
          }
          const gap = gapAhead(box, other.box, watched, LOOK_AHEAD_METERS);
          if (gap === null) {
            return;
          }
          const apart = headingsApart(box.heading, other.box.heading);
          if (apart >= CROSSING_DEGREES[1]) {
            // Coming the other way: on a bend it swings into the strip ahead while keeping to
            // its own lane, so it is only waited for when it is truly head-on.
            const radians = (box.heading * Math.PI) / 180;
            const right =
              (other.box.east - box.east) * Math.cos(radians) -
              (other.box.north - box.north) * Math.sin(radians);
            if (Math.abs(right) < HEAD_ON_METERS) {
              slowFor(gap, "oncoming");
            }
            return;
          }
          // Two vehicles each in the other's way (at a crossing, or where roads merge) would
          // both wait for ever, so one goes first: the earlier in the list.
          const goesFirst =
            index < id &&
            gapAhead(
              other.box,
              box,
              other.box.halfWidth + LANE_MARGIN_METERS,
              LOOK_AHEAD_METERS,
            ) !== null;
          if (!goesFirst) {
            const isCrossing = apart > CROSSING_DEGREES[0];
            slowFor(gap, isCrossing ? "crossing" : "following");
          }
        });
        parkedGrid.forEachNear(box.east, box.north, SEARCH_METERS, (id) => {
          slowFor(gapAhead(box, parked[id], watched, LOOK_AHEAD_METERS), "parked");
        });
        for (const other of others) {
          slowFor(gapAhead(box, other, watched, LOOK_AHEAD_METERS), "player");
        }

        const speedBefore = mover.speed;
        mover.speed =
          allowed > mover.speed
            ? Math.min(allowed, mover.speed + SPEEDING_UP * seconds)
            : Math.max(allowed, mover.speed - BRAKING * seconds);
        if (allowed < CREEPING_SPEED && mover.speed < CREEPING_SPEED) {
          // Close enough: it stops, rather than inching up for ever.
          mover.speed = 0;
        }

        // Where it would be after this moment: along its road, with its slide and its spin.
        const { segment, along } = mover;
        const [shoveEast, shoveNorth] = vehicle.shove;
        const [slideEast, slideNorth] = vehicle.shoveSpeed;
        const isOnRoad = stepMover(mover, roads, seconds);
        if (!isOnRoad) {
          ended.push(index);
          return;
        }
        const slideKept = Math.exp(-SLIDE_FRICTION * seconds);
        const shoveKept = Math.exp(-BACK_TO_LINE * seconds);
        vehicle.shove[0] = (shoveEast + slideEast * seconds) * shoveKept;
        vehicle.shove[1] = (shoveNorth + slideNorth * seconds) * shoveKept;
        vehicle.shoveSpeed[0] = slideEast * slideKept;
        vehicle.shoveSpeed[1] = slideNorth * slideKept;
        vehicle.spinDegrees *= Math.exp(-SPIN_FADE * seconds);
        const pose = poseOf(mover, roads);
        candidate.east = pose.east + vehicle.shove[0];
        candidate.north = pose.north + vehicle.shove[1];
        candidate.heading = pose.heading + vehicle.spinDegrees;
        candidate.halfLength = box.halfLength;
        candidate.halfWidth = box.halfWidth;

        // Never into another vehicle: a move that would go deeper into one is not made.
        let blockedByOther = -1;
        let isBlocked = false;
        moving.forEachNear(candidate.east, candidate.north, SEARCH_METERS, (id) => {
          const other = vehicles[id];
          isBlocked = id !== index && other !== null && isDeeper(box, candidate, other.box);
          return isBlocked;
        });
        if (!isBlocked) {
          parkedGrid.forEachNear(candidate.east, candidate.north, SEARCH_METERS, (id) => {
            isBlocked = isDeeper(box, candidate, parked[id]);
            return isBlocked;
          });
        }
        if (!isBlocked) {
          blockedByOther = others.findIndex((other) => isDeeper(box, candidate, other));
          isBlocked = blockedByOther >= 0;
        }
        if (isBlocked) {
          // It stays where it was, stopped dead; a slide into something ends there too.
          mover.segment = segment;
          mover.along = along;
          mover.speed = 0;
          vehicle.waitingFor = "blocked";
          vehicle.shove[0] = shoveEast;
          vehicle.shove[1] = shoveNorth;
          vehicle.shoveSpeed[0] = 0;
          vehicle.shoveSpeed[1] = 0;
          if (blockedByOther >= 0 && speedBefore > BUMP_SPEED) {
            bumps.push({
              other: blockedByOther,
              speed: speedBefore,
              heading: box.heading,
              mass: VEHICLE_SIZES[vehicle.kind].mass,
            });
          }
        } else {
          box.east = candidate.east;
          box.north = candidate.north;
          box.heading = candidate.heading;
        }
        vehicle.stoppedFor = mover.speed < 0.3 ? vehicle.stoppedFor + seconds : 0;
      });
      return { ended, bumps };
    },
  };
}
