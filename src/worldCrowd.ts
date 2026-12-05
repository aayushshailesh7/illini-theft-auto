import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Furniture, Placement } from "./streetFurniture";
import {
  createRoadFinder,
  poseOf,
  reactionTo,
  stepMover,
  turnAround,
  type Mover,
  type MoverPose,
  type PlayerNearby,
} from "./traffic";
import type { World } from "./worldData";
import { createFootShadows } from "./footShadows";
import { createSpatialGrid } from "./spatialGrid";
import { TUNABLES } from "./tunables";
import { steadyRandom } from "./worldTrees";
import { isUnderCar } from "./crash";
import {
  BLADE_REACH_METERS,
  CHEST_HEIGHT_METERS,
  distanceFromPath,
  isInBladeArc,
  PERSON_RADIUS_METERS,
} from "./combat";
import {
  hitBrawler,
  hitBrawlerWithCar,
  isGone,
  NPC_HEALTH,
  PUNCH_REACH_METERS,
  startBrawler,
  stepBrawler,
  WITNESS_METERS,
  witnessFight,
  type Brawler,
} from "./brawl";
import type { Incident } from "./wanted";

/**
 * The most people who can walk, ride, and sit or wait near the player at once: places in a
 * pool, filled and emptied as people come near and are left behind. How many are in use is
 * set by the crowd's density in tunables.ts.
 */
/** Where shadows under people lie: level with the top of the pavements and paths. */
const SHADOW_HEIGHT_METERS = 0.12;
/** How far a seated person is set down, to sit on a bench rather than stand. */
const SEATED_DROP_METERS = 0.4;
const WALKERS = Math.ceil(650 * TUNABLES.crowd.density);
const RIDERS = Math.ceil(60 * TUNABLES.crowd.density);
const IDLERS = Math.ceil(160 * TUNABLES.crowd.density);
const PEOPLE = WALKERS + RIDERS + IDLERS;
/** People appear this near and this far from the player, and are forgotten further away. */
const NEAREST_SPAWN_METERS = 15;
const FURTHEST_SPAWN_METERS = 200;
const FORGET_BEYOND_METERS = 240;
/** Outside the busy parts of campus, only this share of would-be walkers appear. */
const QUIET_AREA_SHARE = 0.3;
/** The share of walkers out with friends, and how many friends at most. */
const GROUP_SHARE = 0.35;
const MOST_FRIENDS = 3;
/** Sitting and waiting people are placed again once the player has moved this far. */
const IDLER_REFRESH_METERS = 40;
/** People beyond what the density asks for leave once they are this far from the player. */
const SURPLUS_LEAVES_BEYOND_METERS = 45;
const IDLER_REACH_METERS = 180;
/** How quickly someone steps aside, and how much faster they run from a car. */
const PUSH_EASE_PER_SECOND = 5;
/** Someone takes this long to notice a car coming at them, then dives aside this fast at most. */
const NOTICE_CAR_SECONDS = 0.35;
const DIVE_METERS_PER_SECOND = 3.5;
const RUN_SPEED_FACTOR = 3.2;
const FLEE_SECONDS = 2.5;
const BACKPACK_SHARE = 0.55;
/** A line of sight this close to someone's middle counts as aimed at them. */
const AIM_RADIUS_METERS = 0.45;
/** In the rain, most people standing or walking put up an umbrella. */
const UMBRELLA_SHARE = 0.7;
const UMBRELLA_COLORS = [
  "#1d2a44",
  "#7a1f24",
  "#2b2b2b",
  "#e84a27",
  "#2f6b8a",
  "#f2c14e",
  "#5b3a6b",
];
const SHIRT_COLORS = [
  "#e84a27",
  "#13294b",
  "#f2f2f0",
  "#3b7a57",
  "#7a3b69",
  "#d9b23f",
  "#4a6fa5",
  "#222",
  "#b5651d",
  "#5fa8d3",
];
const PANTS_COLORS = ["#2c3446", "#1f1f1f", "#5a4a3a", "#6b7380", "#3a4f6b", "#7a6a55"];
export const SKIN_TONES = ["#f1c9a5", "#e0ac83", "#c68a5e", "#8d5a3b", "#5c3a24", "#f5d6bd"];
const BACKPACK_COLORS = ["#1d2a44", "#7a1f24", "#2f4a33", "#3a3a3a", "#e84a27", "#5a4632"];
const STRAIGHT_UP = new Vector3(0, 1, 0);
/** A person this close to the car's middle, ahead or behind, or to its side, is hit by it. */
export const CAR_REACH = { halfLength: 2.4, halfWidth: 1.15 };

/** How many people a passing car knocked down, and how many it pushed aside. */
export interface CarSweep {
  knocked: number;
  pushed: number;
}
/** Where a health bar goes, and how full it is, from 0 to 1. */
export interface HealthBar {
  east: number;
  north: number;
  /** Metres above the ground: just over the person's head. */
  height: number;
  share: number;
}
/** The axis people fall over about: sideways, through their feet. */
const SIDEWAYS = new Vector3(1, 0, 0);

/** A rectangle of the map, in metres from its origin, where crowds are thickest. */
export interface BusyArea {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface Crowd {
  scenery: Group;
  /** Moves everyone on for one frame, around where the player is, keeping out of their way. */
  update(
    seconds: number,
    east: number,
    north: number,
    time: number,
    player: PlayerNearby | null,
  ): void;
  /** Sets how many of the crowd are out, from 0 (nobody) to 1 (everyone), as for the weather. */
  setShareOut(share: number): void;
  /** Opens umbrellas over most people on foot, as strongly as it is raining (0 to 1). */
  setRain(amount: number): void;
  /**
   * The person a line of sight from a point (scene coordinates, with a unit direction) passes
   * through first, within a reach, as their number; or -1 if it passes nobody.
   */
  personOnLine(from: Vector3, direction: Vector3, reach: number): number;
  /** Throws a punch along a line of sight from the eye. Returns true if it landed. */
  punch(from: Vector3, direction: Vector3): boolean;
  /** A stun bolt flew from one point to another, each [east, up, north]: true if it hit someone. */
  boltHit(from: [number, number, number], to: [number, number, number]): boolean;
  /** The blade swung from the eye, facing a compass heading. Says how many people it reached. */
  bladeSweep(east: number, north: number, eyeHeight: number, heading: number): number;
  /** The blaster was fired at a spot: people who hear it panic. */
  gunfireAt(east: number, north: number): void;
  /**
   * Whose health should show: everyone hit in the last few seconds, and `aimedAt` (a person's
   * number from personOnLine, or -1). Fills and returns `bars`, at most as many as it holds.
   */
  healthBars(aimedAt: number, bars: HealthBar[]): number;
  /**
   * The player's car, centred on a spot and going at `speed` towards `heading`, hits the
   * walkers under it: fast, they are knocked down; slowly, pushed aside. Says how many.
   */
  carSweep(east: number, north: number, heading: number, speed: number): CarSweep;
  /** A bench was knocked over: nobody sits on it again. */
  benchKnockedOver(east: number, north: number): void;
  /**
   * Where the heads of the people nearest a spot are, at most so many, within a distance:
   * [east, north, height of their mouth, which way they face in degrees].
   */
  headsNear(
    east: number,
    north: number,
    count: number,
    meters: number,
  ): [number, number, number, number][];
  /** What has happened since this was last asked that the police would hear about. */
  takeIncidents(): Incident[];
  /** How many punches have landed on the player since this was last asked. */
  takePunchesOnPlayer(): number;
}

/** One kind of body part for everyone, each person with their own colour and size. */
function bodyPart(
  geometry: BufferGeometry,
  colors: string[],
  salt: number,
  count: number,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, new MeshStandardMaterial({ roughness: 0.8 }), count);
  const color = new Color();
  for (let index = 0; index < count; index += 1) {
    mesh.setColorAt(
      index,
      color.set(colors[Math.floor(steadyRandom(index, salt) * colors.length)]),
    );
  }
  mesh.castShadow = true;
  // People move all over the map, so the batch must never be skipped as out of view.
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Crowds like a busy weekday on campus: walkers on every path and pavement, thickest on the
 * Main Quad and Green Street and some out in groups; cyclists and people on scooters; people
 * sitting on benches and waiting at bus stops. They step aside for the player, and jump
 * clear and run when the player drives at them. Only people near the player exist at all.
 */
export function createCrowd(world: World, furniture: Furniture, busyAreas: BusyArea[]): Crowd {
  const scenery = new Group();
  const { roads } = world;
  let draws = 0;
  const random = (): number => steadyRandom(31, (draws += 1));
  const isBusy = (east: number, north: number): boolean =>
    busyAreas.some(
      (area) => east > area.west && east < area.east && north > area.south && north < area.north,
    );

  const footFinder = createRoadFinder(roads, ["path", "street", "major"]);
  const rideFinder = createRoadFinder(roads, ["path", "street"]);

  // Every person is made of the same parts: shirt, trousers (standing or seated), head and a
  // backpack, each a batch for everyone. Walkers come first, then riders, then idlers.
  const shirts = bodyPart(
    new BoxGeometry(0.46, 0.62, 0.26).translate(0, 1.18, 0),
    SHIRT_COLORS,
    1,
    PEOPLE,
  );
  const legs = bodyPart(
    mergeGeometries([
      new BoxGeometry(0.16, 0.86, 0.2).translate(-0.11, 0.43, 0),
      new BoxGeometry(0.16, 0.86, 0.2).translate(0.11, 0.43, 0),
    ]),
    PANTS_COLORS,
    2,
    PEOPLE,
  );
  const seatedLegs = bodyPart(
    mergeGeometries([
      new BoxGeometry(0.16, 0.18, 0.5).translate(-0.11, 0.86, -0.18),
      new BoxGeometry(0.16, 0.18, 0.5).translate(0.11, 0.86, -0.18),
      new BoxGeometry(0.16, 0.46, 0.18).translate(-0.11, 0.6, -0.4),
      new BoxGeometry(0.16, 0.46, 0.18).translate(0.11, 0.6, -0.4),
    ]),
    PANTS_COLORS,
    2,
    PEOPLE,
  );
  const heads = bodyPart(
    new SphereGeometry(0.13, 10, 7).translate(0, 1.66, 0),
    SKIN_TONES,
    3,
    PEOPLE,
  );
  const backpacks = bodyPart(
    new BoxGeometry(0.34, 0.42, 0.16).translate(0, 1.16, 0.2),
    BACKPACK_COLORS,
    4,
    PEOPLE,
  );
  const umbrellas = bodyPart(
    mergeGeometries([
      new ConeGeometry(0.6, 0.32, 12, 1, true).translate(0, 2.08, 0),
      new CylinderGeometry(0.015, 0.015, 0.95, 6).translate(0.05, 1.6, -0.1),
    ]),
    UMBRELLA_COLORS,
    7,
    PEOPLE,
  );
  (umbrellas.material as MeshStandardMaterial).side = DoubleSide;
  umbrellas.castShadow = false;
  // A phone held up to the ear by people calling the police.
  const phones = bodyPart(
    new BoxGeometry(0.07, 0.14, 0.02).translate(0.16, 1.62, -0.06),
    ["#1a1a1a"],
    9,
    PEOPLE,
  );
  phones.castShadow = false;
  const parts = [shirts, legs, seatedLegs, heads, backpacks, umbrellas, phones];
  // Far away, a person is one plain block in their shirt's colour: twelve triangles, not
  // two hundred, and no shadow.
  const farBodies = bodyPart(
    new BoxGeometry(0.46, 1.72, 0.28).translate(0, 0.86, 0),
    SHIRT_COLORS,
    1,
    PEOPLE,
  );
  farBodies.castShadow = false;
  // Soft shadows on the ground under everyone near enough to be drawn in full.
  const footShadows = createFootShadows(PEOPLE);
  const shadowSpot = new Vector3();
  scenery.add(...parts, farBodies, footShadows.mesh);
  let rain = 0;
  let shareOut = 1;
  /** Where the crowd is centred, for telling who is far enough away to draw simply. */
  let centreEast = 0;
  let centreNorth = 0;
  /** Where everyone stood last frame, for keeping new arrivals from crowding them. */
  const nearby = createSpatialGrid(10);
  // Where each person stands, for finding who is in the crosshair. 0 in `standing` is nobody.
  const standingEast = new Float32Array(PEOPLE);
  const standingNorth = new Float32Array(PEOPLE);
  const standingHeight = new Float32Array(PEOPLE);
  const standing = new Uint8Array(PEOPLE);
  const standingHeading = new Float32Array(PEOPLE);
  const toPerson = new Vector3();
  const tilt = new Quaternion();

  // Bikes and scooters for the riders.
  const metal = new MeshStandardMaterial({ color: "#2b2f36", metalness: 0.6, roughness: 0.35 });
  const bikeShape = mergeGeometries([
    new CylinderGeometry(0.34, 0.34, 0.05, 14).rotateZ(Math.PI / 2).translate(0, 0.34, -0.55),
    new CylinderGeometry(0.34, 0.34, 0.05, 14).rotateZ(Math.PI / 2).translate(0, 0.34, 0.55),
    new BoxGeometry(0.05, 0.05, 1.0).translate(0, 0.62, 0),
    new BoxGeometry(0.05, 0.4, 0.05).translate(0, 0.62, 0.3),
    new BoxGeometry(0.5, 0.04, 0.04).translate(0, 1.0, -0.5),
  ]);
  const scooterShape = mergeGeometries([
    new BoxGeometry(0.18, 0.06, 0.8).translate(0, 0.12, 0),
    new CylinderGeometry(0.1, 0.1, 0.05, 12).rotateZ(Math.PI / 2).translate(0, 0.1, -0.42),
    new CylinderGeometry(0.1, 0.1, 0.05, 12).rotateZ(Math.PI / 2).translate(0, 0.1, 0.42),
    new BoxGeometry(0.04, 1.0, 0.04).translate(0, 0.62, -0.4),
    new BoxGeometry(0.45, 0.04, 0.04).translate(0, 1.1, -0.4),
  ]);
  const bikes = new InstancedMesh(bikeShape, metal, RIDERS);
  const scooters = new InstancedMesh(scooterShape, metal, RIDERS);
  for (const mesh of [bikes, scooters]) {
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scenery.add(mesh);
  }

  const walkers: (Mover | null)[] = Array.from({ length: WALKERS }, () => null);
  /** Walkers caught up in a fight, off their path; null for the rest. */
  const brawlers: (Brawler | null)[] = Array.from({ length: WALKERS }, () => null);
  const incidents: Incident[] = [];
  let punchesOnPlayer = 0;
  const riders: (Mover | null)[] = Array.from({ length: RIDERS }, () => null);
  /** People sitting and waiting; one hit by the car is up and gone from their seat. */
  const idlers: { spot: Placement; isSeated: boolean; isGone?: boolean }[] = [];
  const knockedBenches: Placement[] = [];
  let idlersPlacedAt: [number, number] | null = null;

  const matrix = new Matrix4();
  const turn = new Quaternion();
  const spot = new Vector3();
  const size = new Vector3();
  const nowhere = new Matrix4().compose(
    new Vector3(0, -100, 0),
    new Quaternion(),
    new Vector3(0, 0, 0),
  );

  /** Each person's own build: a little taller or shorter, and whether they carry a backpack. */
  const heightOf = (person: number): number => 0.88 + steadyRandom(person, 5) * 0.24;
  const hasBackpack = (person: number): boolean => steadyRandom(person, 6) < BACKPACK_SHARE;

  /** A walker, pulled out of the crowd's usual walking into a fight, or the one they are in. */
  function brawlerFor(slot: number): Brawler {
    const existing = brawlers[slot];
    if (existing) {
      return existing;
    }
    const walker = walkers[slot];
    const pose = walker
      ? poseOf(walker, roads)
      : { east: standingEast[slot], north: standingNorth[slot], heading: 0 };
    const brawler = startBrawler(pose.east, pose.north, pose.heading);
    brawlers[slot] = brawler;
    return brawler;
  }

  /**
   * Someone sitting or waiting who is hit by the car gets up off their seat: they take over
   * the place of the walker furthest away, to fall or stumble like anyone on foot.
   */
  function standUp(idler: (typeof idlers)[number], carEast: number, carNorth: number): number {
    let slot = 0;
    let furthest = -1;
    for (let other = 0; other < WALKERS; other += 1) {
      const meters =
        standing[other] === 1 && !brawlers[other]
          ? Math.hypot(standingEast[other] - carEast, standingNorth[other] - carNorth)
          : walkers[other] || brawlers[other]
            ? -1
            : Infinity;
      if (meters > furthest) {
        furthest = meters;
        slot = other;
      }
    }
    idler.isGone = true;
    walkers[slot] = null;
    brawlers[slot] = startBrawler(idler.spot.east, idler.spot.north, idler.spot.heading);
    return slot;
  }

  /**
   * Everyone within a distance of a spot who sees or hears something happen panics: one
   * search of the squares round the spot when it happens, not a check of everyone every frame.
   */
  function alarmWitnesses(
    victim: number,
    spot: { east: number; north: number },
    meters: number = WITNESS_METERS,
  ): void {
    nearby.forEachNear(spot.east, spot.north, meters, (other) => {
      if (other === victim || other >= WALKERS || !walkers[other]) {
        return;
      }
      const isNear =
        Math.hypot(standingEast[other] - spot.east, standingNorth[other] - spot.north) < meters;
      if (isNear) {
        witnessFight(brawlerFor(other), random);
      }
    });
  }

  /** Lands a hit on a walker from a spot: they are hurt, and whoever sees it panics. */
  function strike(victim: number, fromEast: number, fromNorth: number, damage: number): void {
    const brawler = brawlerFor(victim);
    if (brawler.mood === "down") {
      return;
    }
    incidents.push(hitBrawler(brawler, fromEast, fromNorth, damage, random));
    alarmWitnesses(victim, brawler);
  }

  /** Puts one person in place, standing, seated or hidden. */
  function placePerson(
    person: number,
    pose: MoverPose | null,
    lift: number,
    isSeated: boolean,
    fallen = 0,
    isOnPhone = false,
    isCrouched = false,
  ): void {
    if (!pose) {
      for (const part of parts) {
        part.setMatrixAt(person, nowhere);
      }
      farBodies.setMatrixAt(person, nowhere);
      footShadows.place(person, null, 0, 0, 0);
      standing[person] = 0;
      return;
    }
    // Knocked-out people are out of the crosshair and out of the fight.
    standing[person] = fallen > 0 ? 0 : 1;
    standingEast[person] = pose.east;
    standingNorth[person] = pose.north;
    standingHeading[person] = pose.heading;
    standingHeight[person] = lift + (isSeated ? 0.8 : 1.2);
    const height = heightOf(person);
    turn.setFromAxisAngle(STRAIGHT_UP, (-pose.heading * Math.PI) / 180);
    if (fallen > 0) {
      // Falling over backwards, pivoting on the feet, until lying flat.
      turn.multiply(tilt.setFromAxisAngle(SIDEWAYS, (fallen * Math.PI) / 2));
    }
    // Someone cowering is crouched down small.
    const tall = isCrouched ? height * 0.55 : height;
    size.set(0.95 + (height - 0.88) * 0.4, tall, 0.95 + (height - 0.88) * 0.4);
    matrix.compose(spot.set(pose.east, lift, -pose.north), turn, size);
    const isFarOff =
      !isSeated &&
      fallen === 0 &&
      Math.hypot(pose.east - centreEast, pose.north - centreNorth) >
        TUNABLES.crowd.simpleBeyondMeters;
    farBodies.setMatrixAt(person, isFarOff ? matrix : nowhere);
    if (isFarOff) {
      for (const part of parts) {
        part.setMatrixAt(person, nowhere);
      }
      footShadows.place(person, null, 0, 0, 0);
      return;
    }
    // Under someone lying down, the shadow is as long as they are.
    // Wider than the person, so the soft edge shows round their feet and is not hidden under
    // them.
    const shadowLength = fallen > 0.5 ? 2.2 : isSeated ? 1.3 : 1.25;
    // On the top of the pavement, whatever the person's own height (running bobs them up and
    // down; sitting sets them lower, onto the bench).
    shadowSpot.copy(spot).setY(SHADOW_HEIGHT_METERS);
    footShadows.place(person, shadowSpot, pose.heading, isSeated ? 1.3 : 1.25, shadowLength);
    phones.setMatrixAt(person, isOnPhone ? matrix : nowhere);
    shirts.setMatrixAt(person, matrix);
    heads.setMatrixAt(person, matrix);
    (isSeated ? seatedLegs : legs).setMatrixAt(person, matrix);
    (isSeated ? legs : seatedLegs).setMatrixAt(person, nowhere);
    backpacks.setMatrixAt(person, hasBackpack(person) && !isSeated ? matrix : nowhere);
    // Umbrellas open as the rain comes on: they grow from nothing to full size.
    const hasUmbrella = rain > 0.05 && !isSeated && steadyRandom(person, 8) < UMBRELLA_SHARE;
    if (hasUmbrella) {
      size.multiplyScalar(Math.min(1, rain * 1.5));
      matrix.compose(spot, turn, size);
    }
    umbrellas.setMatrixAt(person, hasUmbrella ? matrix : nowhere);
  }

  /** How many of each kind of person the crowd's density asks for. */
  const walkersWanted = (): number => Math.round(WALKERS * shareOut);
  const ridersWanted = (): number => Math.round(RIDERS * shareOut);
  const idlersWanted = (): number => Math.round(IDLERS * shareOut);

  /** Whether a spot has room for someone new: nobody right beside it, and no crowd round it. */
  function hasRoomAt(east: number, north: number): boolean {
    let within = 0;
    let hasRoom = true;
    nearby.forEachNear(east, north, 10, (person) => {
      const meters = Math.hypot(standingEast[person] - east, standingNorth[person] - north);
      within += Number(meters < 10);
      hasRoom =
        meters >= TUNABLES.crowd.spacingMeters && within < TUNABLES.crowd.mostWithinTenMeters;
      return !hasRoom;
    });
    return hasRoom;
  }

  /** A new walker, sometimes with friends filling the next empty places beside them. */
  function spawnWalkers(slot: number, east: number, north: number): void {
    let leader: Mover | null = null;
    for (let attempt = 0; attempt < 6 && !leader; attempt += 1) {
      const candidate = footFinder.spawn(
        east,
        north,
        NEAREST_SPAWN_METERS,
        FURTHEST_SPAWN_METERS,
        1.1 + random() * 0.5,
        (road) => {
          // On streets they keep to the pavement; on paths, to their right-hand side.
          const side = random() < 0.5 ? -1 : 1;
          return road.kind === "path"
            ? side * (0.2 + random() * 0.5)
            : side * (road.width / 2 + 1.4 + random());
        },
        random,
      );
      if (candidate) {
        const pose = poseOf(candidate, roads);
        if (
          (isBusy(pose.east, pose.north) || random() < QUIET_AREA_SHARE) &&
          hasRoomAt(pose.east, pose.north)
        ) {
          leader = candidate;
        }
      }
    }
    walkers[slot] = leader;
    brawlers[slot] = null;
    if (!leader || random() > GROUP_SHARE) {
      return;
    }
    let friends = 1 + Math.floor(random() * MOST_FRIENDS);
    for (let other = slot + 1; other < walkersWanted() && friends > 0; other += 1) {
      if (walkers[other] === null) {
        brawlers[other] = null;
        walkers[other] = {
          ...leader,
          along: leader.along + (random() - 0.5) * 2,
          offset: leader.offset + (random() - 0.5) * 1.2,
        };
        friends -= 1;
      }
    }
  }

  /** Moves someone on foot or on wheels, making way for the player. */
  function walk(
    mover: Mover,
    seconds: number,
    player: PlayerNearby | null,
    isRider: boolean,
  ): boolean {
    const reaction = reactionTo(poseOf(mover, roads), player);
    // People take a moment to notice a car coming at them, so a fast one can catch them.
    mover.alarmedFor = reaction.isFleeing ? (mover.alarmedFor ?? 0) + seconds : 0;
    const hasNoticed = !reaction.isFleeing || mover.alarmedFor >= NOTICE_CAR_SECONDS;
    if (reaction.isFleeing && hasNoticed && !isRider) {
      mover.fleeFor = FLEE_SECONDS;
    }
    // While running from a car they stay clear of its path, even once it has gone past.
    const push = mover.push ?? 0;
    let pushTarget = hasNoticed ? reaction.push : push;
    if ((mover.fleeFor ?? 0) > 0 && pushTarget === 0) {
      pushTarget = push;
    }
    // Eased, and no faster than someone can dive aside.
    const change = (pushTarget - push) * Math.min(1, PUSH_EASE_PER_SECOND * seconds);
    const mostChange = DIVE_METERS_PER_SECOND * seconds;
    mover.push = push + Math.max(-mostChange, Math.min(mostChange, change));
    const isFleeing = (mover.fleeFor ?? 0) > 0;
    mover.fleeFor = Math.max(0, (mover.fleeFor ?? 0) - seconds);
    const speed = mover.speed;
    if (isFleeing) {
      mover.speed = speed * RUN_SPEED_FACTOR;
    }
    const isOnRoad = stepMover(mover, roads, seconds);
    mover.speed = speed;
    return isOnRoad;
  }

  /** Seats people on benches and stands them at bus stops near the player. */
  function placeIdlers(east: number, north: number): void {
    idlers.length = 0;
    const near = (place: Placement): boolean =>
      Math.hypot(place.east - east, place.north - north) < IDLER_REACH_METERS;
    const isStanding = (bench: Placement): boolean =>
      !knockedBenches.some(
        (knocked) => Math.hypot(knocked.east - bench.east, knocked.north - bench.north) < 0.5,
      );
    for (const bench of furniture.benches.filter(near).filter(isStanding)) {
      const facing = (bench.heading * Math.PI) / 180;
      const sitters = steadyRandom(Math.round(bench.east * 7 + bench.north), 1) < 0.5 ? 1 : 2;
      // Fewer benches are sat on when the campus is quieter.
      const benchesUsed = TUNABLES.crowd.density * shareOut * 1.6;
      if (steadyRandom(Math.round(bench.east * 3 + bench.north * 5), 12) > benchesUsed) {
        continue;
      }
      for (let sitter = 0; sitter < sitters && idlers.length < idlersWanted(); sitter += 1) {
        const along = sitters === 1 ? 0 : sitter === 0 ? -0.45 : 0.45;
        idlers.push({
          spot: {
            east: bench.east + Math.cos(facing) * along,
            north: bench.north - Math.sin(facing) * along,
            heading: bench.heading,
          },
          isSeated: true,
        });
      }
    }
    for (const stop of furniture.busStops.filter(near)) {
      const waiting = 2 + Math.floor(steadyRandom(Math.round(stop.east), 2) * 3);
      for (let person = 0; person < waiting && idlers.length < idlersWanted(); person += 1) {
        const facing = (stop.heading * Math.PI) / 180;
        const along = (person - waiting / 2) * 0.9;
        idlers.push({
          spot: {
            east: stop.east + Math.cos(facing) * along + Math.sin(facing) * 0.9,
            north: stop.north - Math.sin(facing) * along + Math.cos(facing) * 0.9,
            heading: stop.heading + (steadyRandom(person, 3) - 0.5) * 60,
          },
          isSeated: false,
        });
      }
    }
    idlersPlacedAt = [east, north];
  }

  return {
    scenery,
    setRain(amount) {
      rain = amount;
    },
    setShareOut(share) {
      if (share !== shareOut) {
        shareOut = Math.max(0, Math.min(1, share));
        // People sitting and waiting are placed again for the new number.
        idlersPlacedAt = null;
      }
    },
    takeIncidents() {
      return incidents.splice(0, incidents.length);
    },
    takePunchesOnPlayer() {
      const landed = punchesOnPlayer;
      punchesOnPlayer = 0;
      return landed;
    },
    punch(from, direction) {
      const victim = this.personOnLine(from, direction, PUNCH_REACH_METERS);
      if (victim < 0) {
        return false;
      }
      strike(victim, from.x, -from.z, TUNABLES.combat.punchDamage);
      return true;
    },
    boltHit(from, to) {
      const middleEast = (from[0] + to[0]) / 2;
      const middleNorth = (from[2] + to[2]) / 2;
      const reach = Math.hypot(to[0] - from[0], to[2] - from[2]) / 2 + PERSON_RADIUS_METERS;
      let victim = -1;
      nearby.forEachNear(middleEast, middleNorth, reach, (person) => {
        const isHit =
          person < WALKERS &&
          standing[person] === 1 &&
          distanceFromPath(
            from,
            to,
            standingEast[person],
            standingHeight[person],
            standingNorth[person],
          ) < PERSON_RADIUS_METERS;
        if (isHit) {
          victim = person;
        }
        return isHit;
      });
      if (victim < 0) {
        return false;
      }
      strike(victim, from[0], from[2], TUNABLES.combat.blasterDamage);
      return true;
    },
    bladeSweep(east, north, eyeHeight, heading) {
      const facing = (heading * Math.PI) / 180;
      const reached: number[] = [];
      nearby.forEachNear(east, north, BLADE_REACH_METERS, (person) => {
        const isReached =
          person < WALKERS &&
          standing[person] === 1 &&
          isInBladeArc(
            standingEast[person] - east,
            standingNorth[person] - north,
            CHEST_HEIGHT_METERS - eyeHeight,
            Math.sin(facing),
            Math.cos(facing),
            BLADE_REACH_METERS,
          );
        if (isReached) {
          reached.push(person);
        }
      });
      for (const person of reached) {
        strike(person, east, north, TUNABLES.combat.bladeDamage);
      }
      return reached.length;
    },
    gunfireAt(east, north) {
      alarmWitnesses(-1, { east, north }, TUNABLES.combat.gunfireHeardMeters);
    },
    healthBars(aimedAt, bars) {
      let count = 0;
      const add = (person: number, health: number): void => {
        if (count < bars.length && standing[person] === 1) {
          const bar = bars[count];
          bar.east = standingEast[person];
          bar.north = standingNorth[person];
          bar.height = standingHeight[person] + 0.85;
          bar.share = Math.max(0, health / NPC_HEALTH);
          count += 1;
        }
      };
      if (aimedAt >= 0) {
        add(aimedAt, brawlers[aimedAt]?.health ?? NPC_HEALTH);
      }
      for (let slot = 0; slot < WALKERS; slot += 1) {
        const brawler = brawlers[slot];
        if (brawler && brawler.shownFor > 0 && slot !== aimedAt) {
          add(slot, brawler.health);
        }
      }
      return count;
    },
    carSweep(east, north, heading, speed) {
      const sweep = { knocked: 0, pushed: 0 };
      const hit = (slot: number, brawler: Brawler): void => {
        const incident = hitBrawlerWithCar(brawler, east, north, heading, speed);
        if (incident) {
          incidents.push(incident);
          alarmWitnesses(slot, brawler);
          sweep.knocked += 1;
        } else if (brawler.staggerFor > 0) {
          sweep.pushed += 1;
        }
      };
      for (let person = 0; person < WALKERS; person += 1) {
        const isUnder =
          standing[person] === 1 &&
          isUnderCar(
            east,
            north,
            heading,
            standingEast[person],
            standingNorth[person],
            CAR_REACH.halfLength,
            CAR_REACH.halfWidth,
          );
        // Someone already stumbling out of the way is not hit again.
        if (!isUnder || (brawlers[person]?.staggerFor ?? 0) > 0) {
          continue;
        }
        const brawler = brawlerFor(person);
        hit(person, brawler);
      }
      // People sitting on benches and waiting at bus stops are hit too.
      idlers.forEach((idler, index) => {
        const isUnder =
          !idler.isGone &&
          standing[WALKERS + RIDERS + index] === 1 &&
          isUnderCar(
            east,
            north,
            heading,
            idler.spot.east,
            idler.spot.north,
            CAR_REACH.halfLength,
            CAR_REACH.halfWidth,
          );
        if (isUnder) {
          const slot = standUp(idler, east, north);
          hit(slot, brawlers[slot] as Brawler);
        }
      });
      return sweep;
    },
    headsNear(east, north, count, meters) {
      const near: { person: number; distance: number }[] = [];
      for (let person = 0; person < PEOPLE; person += 1) {
        const distance = Math.hypot(standingEast[person] - east, standingNorth[person] - north);
        if (standing[person] === 1 && distance < meters) {
          near.push({ person, distance });
        }
      }
      return near
        .sort((a, b) => a.distance - b.distance)
        .slice(0, count)
        .map(({ person }) => [
          standingEast[person],
          standingNorth[person],
          // From the chest, where people are measured, up to the mouth.
          standingHeight[person] + 0.38,
          standingHeading[person],
        ]);
    },
    benchKnockedOver(east, north) {
      knockedBenches.push({ east, north, heading: 0 });
    },
    personOnLine(from, direction, reach) {
      let nearest = -1;
      let nearestAlong = reach;
      // Only walkers: people sitting down or riding past are not part of a fight.
      for (let person = 0; person < WALKERS; person += 1) {
        if (!standing[person]) {
          continue;
        }
        // From the eye to the person's chest, in scene terms: north is minus z.
        toPerson.set(
          standingEast[person] - from.x,
          standingHeight[person] - from.y,
          -standingNorth[person] - from.z,
        );
        const along = toPerson.dot(direction);
        if (along <= 0 || along >= nearestAlong) {
          continue;
        }
        const miss = toPerson.addScaledVector(direction, -along).length();
        if (miss < AIM_RADIUS_METERS) {
          nearest = person;
          nearestAlong = along;
        }
      }
      return nearest;
    },
    update(seconds, east, north, time, player) {
      const isFar = (pose: MoverPose): boolean =>
        Math.hypot(pose.east - east, pose.north - north) > FORGET_BEYOND_METERS;
      centreEast = east;
      centreNorth = north;
      nearby.clear();
      for (let person = 0; person < PEOPLE; person += 1) {
        if (standing[person] === 1) {
          nearby.insert(person, standingEast[person], standingNorth[person]);
        }
      }
      const wanted = walkersWanted();
      /** Someone in a place the density no longer asks for leaves once out of the player's way. */
      const isSurplus = (slot: number, pose: MoverPose): boolean =>
        slot >= wanted &&
        Math.hypot(pose.east - east, pose.north - north) > SURPLUS_LEAVES_BEYOND_METERS;

      walkers.forEach((walker, slot) => {
        const brawler = brawlers[slot];
        if (brawler) {
          // Someone in a fight moves by the fight's rules until they are far behind.
          const result = stepBrawler(brawler, seconds, player);
          punchesOnPlayer += Number(result.punchedPlayer);
          if (result.calledPolice) {
            incidents.push("policeCalled");
          }
          // Far behind, no longer wanted, or knocked out long enough: their place is free again.
          if (
            isFar(brawler) ||
            isGone(brawler) ||
            (brawler.mood === "calm" && isSurplus(slot, brawler))
          ) {
            brawlers[slot] = null;
            walkers[slot] = null;
          } else {
            placePerson(
              slot,
              brawler,
              // Running bobs; lying down, the body's thickness keeps it above the ground.
              brawler.mood === "fleeing"
                ? Math.abs(Math.sin(time * 0.02 + slot)) * 0.1
                : brawler.fallen * 0.14,
              false,
              brawler.mood === "down" ? Math.max(0.001, brawler.fallen) : 0,
              brawler.mood === "calling",
              brawler.mood === "cowering",
            );
            return;
          }
        }
        if (walker) {
          // At the end of a path, walkers turn round; too far from the player, they go.
          if (!walk(walker, seconds, player, false)) {
            turnAround(walker, roads);
          }
          const pose = poseOf(walker, roads);
          if (isFar(pose) || isSurplus(slot, pose)) {
            walkers[slot] = null;
          }
        }
        if (!walkers[slot] && slot < wanted) {
          spawnWalkers(slot, east, north);
        }
        const mover = walkers[slot];
        if (!mover) {
          placePerson(slot, null, 0, false);
          return;
        }
        const pose = poseOf(mover, roads);
        const isFleeing = (mover.fleeFor ?? 0) > 0;
        // A bob with each step, and a hop as they jump out of a car's way.
        const bob =
          Math.abs(Math.sin(time * 0.006 * mover.speed * (isFleeing ? 2 : 1) + slot)) *
          (isFleeing ? 0.18 : 0.05);
        placePerson(slot, pose, bob, false);
      });

      riders.forEach((rider, index) => {
        let mover = rider;
        if (mover && (!walk(mover, seconds, player, true) || isFar(poseOf(mover, roads)))) {
          mover = null;
        }
        if (!mover && index < ridersWanted()) {
          mover = rideFinder.spawn(
            east,
            north,
            30,
            FURTHEST_SPAWN_METERS,
            4 + random() * 3,
            (road) => (road.kind === "path" ? 0.4 : road.width / 2 - 1),
            random,
          );
        }
        riders[index] = mover;
        const person = WALKERS + index;
        const isScooter = index % 3 === 0;
        if (!mover) {
          placePerson(person, null, 0, false);
          bikes.setMatrixAt(index, nowhere);
          scooters.setMatrixAt(index, nowhere);
          return;
        }
        const pose = poseOf(mover, roads);
        // On a bike the rider sits on the saddle; on a scooter they stand on the deck.
        placePerson(person, pose, isScooter ? 0.15 : 0, !isScooter);
        turn.setFromAxisAngle(STRAIGHT_UP, (-pose.heading * Math.PI) / 180);
        matrix.compose(spot.set(pose.east, 0, -pose.north), turn, size.set(1, 1, 1));
        (isScooter ? scooters : bikes).setMatrixAt(index, matrix);
        (isScooter ? bikes : scooters).setMatrixAt(index, nowhere);
      });

      if (
        !idlersPlacedAt ||
        Math.hypot(idlersPlacedAt[0] - east, idlersPlacedAt[1] - north) > IDLER_REFRESH_METERS
      ) {
        placeIdlers(east, north);
      }
      for (let index = 0; index < IDLERS; index += 1) {
        const idler = idlers[index];
        // Seated people sit down onto the bench: their legs are drawn for a seat 0.4 m higher.
        const isSeated = idler?.isSeated ?? false;
        placePerson(
          WALKERS + RIDERS + index,
          idler && !idler.isGone ? idler.spot : null,
          isSeated ? -SEATED_DROP_METERS : 0,
          isSeated,
        );
      }

      for (const mesh of [...parts, farBodies, bikes, scooters]) {
        mesh.instanceMatrix.needsUpdate = true;
      }
      footShadows.update();
    },
  };
}
