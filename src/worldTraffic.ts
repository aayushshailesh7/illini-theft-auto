import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { VEHICLE_SIZES, type CarBox } from "./carCollisions";
import {
  CAR_COLORS,
  createRoadFinder,
  poseOf,
  trafficLaneOffset,
  type Mover,
  type MoverPose,
  type ParkedSpot,
} from "./traffic";
import {
  createTrafficFlow,
  createVehicle,
  shoveVehicle,
  type Bump,
  type Vehicle,
  type WaitReason,
} from "./trafficFlow";
import type { Road, World } from "./worldData";
import type { MovingCar } from "./worldRainExtras";
import { steadyRandom } from "./worldTrees";

const TRAFFIC_CARS = 150;
/** Champaign-Urbana's MTD buses: mostly white, as the newer ones are. */
const BUSES = 14;
const BUS_COLOR = "#f4f4f2";
/** Movers are kept within this distance of the player, and appear at least the first. */
const NEAREST_SPAWN_METERS = 90;
const FURTHEST_SPAWN_METERS = 380;
const FORGET_BEYOND_METERS = 480;
/** A new vehicle appears only where the road is clear this far round it, and this far from the player. */
const CLEAR_TO_APPEAR_METERS = 12;
const APPEAR_FROM_PLAYER_METERS = 40;
/** A vehicle stuck in a jam this long, this far from the player, is taken away to start again elsewhere. */
const STUCK_SECONDS = 10;
const STUCK_FAR_METERS = 70;
const STRAIGHT_UP = new Vector3(0, 1, 0);
/** Headlights and tail lights, brighter than white so they glow at night. */
const HEADLIGHT = [6, 5.6, 4.6];
const TAIL_LIGHT = [5, 0.2, 0.15];
/** How bright the lights look by day and at night, as a share of the above. */
const LIGHTS_SHOWING = { day: 0.12, night: 1 };

/** Four small lamps, white at the front (towards minus z) and red at the back. */
function lampGeometry(
  halfWidth: number,
  frontZ: number,
  backZ: number,
  height: number,
): BufferGeometry {
  const lamps = [-1, 1].flatMap((side) => [
    new BoxGeometry(0.34, 0.16, 0.06).translate(side * halfWidth, height, frontZ),
    new BoxGeometry(0.34, 0.14, 0.06).translate(side * halfWidth, height, backZ),
  ]);
  const geometry = mergeGeometries(lamps);
  const colors: number[] = [];
  // Each lamp box has 24 corners; front and back lamps alternate in the list above.
  lamps.forEach((_, lamp) => {
    for (let corner = 0; corner < 24; corner += 1) {
      colors.push(...(lamp % 2 === 0 ? HEADLIGHT : TAIL_LIGHT));
    }
  });
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

const LAMPS = new MeshBasicMaterial({ vertexColors: true });
LAMPS.color.setScalar(LIGHTS_SHOWING.day);

/** A city bus, nose pointing north: a white body, and a dark band of windows and the wheels. */
function busGeometries(): {
  body: BufferGeometry;
  darkParts: BufferGeometry;
  lamps: BufferGeometry;
} {
  const body = new BoxGeometry(2.55, 2.75, 12).translate(0, 1.75, 0);
  const windows = new BoxGeometry(2.6, 0.95, 10.6).translate(0, 2.25, 0.4);
  const wheels = [-1, 1].flatMap((side) =>
    [-3.8, 3.6].map((along) =>
      new CylinderGeometry(0.5, 0.5, 0.3, 10)
        .rotateZ(Math.PI / 2)
        .translate(side * 1.2, 0.5, along),
    ),
  );
  return {
    body,
    darkParts: mergeGeometries([windows, ...wheels]),
    lamps: lampGeometry(1.0, -6.03, 6.03, 0.9),
  };
}

/** A simple car, nose pointing north (towards minus z): a painted body, and its dark parts. */
export function carGeometries(): {
  body: BufferGeometry;
  darkParts: BufferGeometry;
  lamps: BufferGeometry;
} {
  const body = new BoxGeometry(1.8, 0.72, 4.4).translate(0, 0.62, 0);
  const cabin = new BoxGeometry(1.62, 0.6, 2.3).translate(0, 1.27, 0.25);
  const wheels = [-1, 1].flatMap((side) =>
    [-1.35, 1.35].map((along) =>
      new CylinderGeometry(0.34, 0.34, 0.26, 8)
        .rotateZ(Math.PI / 2)
        .translate(side * 0.84, 0.34, along),
    ),
  );
  return {
    body,
    darkParts: mergeGeometries([cabin, ...wheels]),
    lamps: lampGeometry(0.62, -2.22, 2.22, 0.72),
  };
}

const DARK_PARTS = new MeshStandardMaterial({ color: "#15191d", metalness: 0.6, roughness: 0.25 });

/** Many simple cars drawn in two batches, each car with its own place and paint. */
function createFleet(
  count: number,
  castsShadow: boolean,
  shape = carGeometries(),
  showsLamps = false,
): {
  group: Group;
  place(index: number, pose: MoverPose | null, color?: string): void;
  /** Draws only the first so many cars. */
  setCount(shown: number): void;
  finish(): void;
  dispose(): void;
} {
  const { body, darkParts } = shape;
  const bodies = new InstancedMesh(
    body,
    new MeshStandardMaterial({ metalness: 0.5, roughness: 0.35 }),
    count,
  );
  const darks = new InstancedMesh(darkParts, DARK_PARTS, count);
  const lamps = new InstancedMesh(shape.lamps, LAMPS, count);
  lamps.visible = showsLamps;
  const group = new Group();
  for (const mesh of [bodies, darks, lamps]) {
    mesh.castShadow = castsShadow && mesh !== lamps;
    mesh.receiveShadow = true;
    // The cars move all over the map, so the batch must never be skipped as out of view.
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const spot = new Vector3();
  const hidden = new Vector3(0, 0, 0);
  const one = new Vector3(1, 1, 1);
  const paint = new Color();
  return {
    group,
    place(index, pose, color) {
      if (pose) {
        // North is minus z, and turning clockwise on the compass is turning minus y.
        turn.setFromAxisAngle(STRAIGHT_UP, (-pose.heading * Math.PI) / 180);
        matrix.compose(spot.set(pose.east, 0, -pose.north), turn, one);
      } else {
        matrix.compose(spot.set(0, -100, 0), turn.identity(), hidden);
      }
      bodies.setMatrixAt(index, matrix);
      darks.setMatrixAt(index, matrix);
      lamps.setMatrixAt(index, matrix);
      if (color) {
        bodies.setColorAt(index, paint.set(color));
      }
    },
    setCount(shown) {
      bodies.count = shown;
      darks.count = shown;
      lamps.count = shown;
    },
    finish() {
      bodies.instanceMatrix.needsUpdate = true;
      darks.instanceMatrix.needsUpdate = true;
      lamps.instanceMatrix.needsUpdate = true;
      if (bodies.instanceColor) {
        bodies.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      body.dispose();
      darkParts.dispose();
      shape.lamps.dispose();
      bodies.dispose();
      darks.dispose();
      lamps.dispose();
    },
  };
}

/** A vehicle in traffic, as the player's car meets it. */
export interface TrafficBody {
  id: number;
  box: CarBox;
  speed: number;
  mass: number;
}

/**
 * A new vehicle on a one-way road goes the way the road does (the way its points run, as
 * OpenStreetMap draws one-way streets), or not at all if it would start at the road's end.
 */
export function keepToOneWay(mover: Mover | null, roads: Road[]): Mover | null {
  if (!mover || mover.direction === 1 || !roads[mover.road].isOneWay) {
    return mover;
  }
  const lastPoint = roads[mover.road].points.length / 2 - 1;
  return mover.segment >= lastPoint ? null : { ...mover, direction: 1 };
}

export interface Traffic {
  scenery: Group;
  /**
   * Moves the traffic on for one frame, around where the player is. `others` are what else is
   * in the road for traffic to stop for: the player's car, or the player on foot.
   */
  update(seconds: number, east: number, north: number, others: CarBox[]): void;
  /** Every car standing parked, the player's own included, for traffic to keep out of. */
  setParkedBoxes(boxes: CarBox[]): void;
  /** The vehicles in traffic within a distance of a spot, for the player to run into. */
  bodiesNear(east: number, north: number, meters: number): TrafficBody[];
  /** A crash changes a vehicle's velocity by so much east and north, in metres a second. */
  shove(id: number, east: number, north: number): void;
  /** The vehicles that ran into one of the `others` since this was last asked. */
  takeBumps(): Bump[];
  /** How many vehicles are moving, and how many are standing still waiting for each thing. */
  waiting(): Partial<Record<WaitReason | "moving", number>>;
  /** Draws the parked cars, each one that the player could get into. */
  showParked(cars: ParkedSpot[]): void;
  /** A car of the same kind for the player to drive, painted a colour. */
  drivenCar: Group;
  paintDrivenCar(color: string): void;
  /** Turns the lamps of moving cars and buses up for the night (1), or down for the day (0). */
  setNight(amount: number): void;
  /** The moving cars nearest a spot, at most so many: where, which way and how fast. */
  movingNear(east: number, north: number, count: number): MovingCar[];
}

/**
 * Traffic on the streets, including MTD buses, and cars parked along the streets. Moving
 * traffic is only kept near the player, where it can be seen. People are in worldCrowd.ts.
 */
export function createTraffic(world: World): Traffic {
  const scenery = new Group();
  const { roads } = world;
  let draws = 0;
  const random = (): number => steadyRandom(7, (draws += 1));

  const carFinder = createRoadFinder(roads, ["major", "street"]);
  const busFinder = createRoadFinder(roads, ["major"]);
  // Cars first, then buses, in one list, so each looks out for the others.
  const vehicles: (Vehicle | null)[] = Array.from({ length: TRAFFIC_CARS + BUSES }, () => null);
  const flow = createTrafficFlow();
  const bumps: Bump[] = [];
  const traffic = createFleet(TRAFFIC_CARS, true, carGeometries(), true);
  for (let index = 0; index < TRAFFIC_CARS; index += 1) {
    traffic.place(index, null, CAR_COLORS[index % CAR_COLORS.length]);
  }
  traffic.finish();
  scenery.add(traffic.group);
  const busFleet = createFleet(BUSES, true, busGeometries(), true);
  for (let index = 0; index < BUSES; index += 1) {
    busFleet.place(index, null, BUS_COLOR);
  }
  busFleet.finish();
  scenery.add(busFleet.group);

  let parkedCapacity = 1;
  // Thousands of parked cars: their shadows would cost more than they add.
  let parkedFleet = createFleet(parkedCapacity, false);
  parkedFleet.setCount(0);
  scenery.add(parkedFleet.group);

  const drivenParts = carGeometries();
  const drivenPaint = new MeshStandardMaterial({ metalness: 0.5, roughness: 0.35 });
  const drivenCar = new Group();
  // The player's car model points its nose along plus z; this one points north, minus z.
  const drivenBody = new Group();
  drivenBody.rotation.y = Math.PI;
  for (const mesh of [
    new Mesh(drivenParts.body, drivenPaint),
    new Mesh(drivenParts.darkParts, DARK_PARTS),
  ]) {
    mesh.castShadow = true;
    drivenBody.add(mesh);
  }
  drivenCar.add(drivenBody);

  return {
    scenery,
    drivenCar,
    paintDrivenCar(color) {
      drivenPaint.color.set(color);
    },
    setNight(amount) {
      LAMPS.color.setScalar(
        LIGHTS_SHOWING.day + (LIGHTS_SHOWING.night - LIGHTS_SHOWING.day) * amount,
      );
    },
    setParkedBoxes: (boxes) => flow.setParked(boxes),
    shove(id, east, north) {
      const vehicle = vehicles[id];
      if (vehicle) {
        shoveVehicle(vehicle, east, north);
      }
    },
    takeBumps: () => bumps.splice(0, bumps.length),

    waiting() {
      const counts: Partial<Record<WaitReason | "moving", number>> = {};
      for (const vehicle of vehicles) {
        if (vehicle) {
          const reason = vehicle.mover.speed < 0.3 ? vehicle.waitingFor : "moving";
          counts[reason] = (counts[reason] ?? 0) + 1;
        }
      }
      return counts;
    },

    bodiesNear(east, north, meters) {
      const near: TrafficBody[] = [];
      vehicles.forEach((vehicle, id) => {
        if (
          vehicle &&
          Math.hypot(vehicle.box.east - east, vehicle.box.north - north) <
            meters + vehicle.box.halfLength
        ) {
          near.push({
            id,
            box: vehicle.box,
            speed: vehicle.mover.speed,
            mass: VEHICLE_SIZES[vehicle.kind].mass,
          });
        }
      });
      return near;
    },

    update(seconds, east, north, others) {
      const step = flow.step(vehicles, roads, seconds, others);
      for (const index of step.ended) {
        vehicles[index] = null;
      }
      bumps.push(...step.bumps);
      // Where vehicles have appeared this frame, so two do not appear on one spot.
      const appeared: MoverPose[] = [];
      vehicles.forEach((vehicle, index) => {
        const isBus = index >= TRAFFIC_CARS;
        let kept = vehicle;
        if (kept) {
          const meters = Math.hypot(kept.box.east - east, kept.box.north - north);
          const isStuck = kept.stoppedFor > STUCK_SECONDS && meters > STUCK_FAR_METERS;
          if (meters > FORGET_BEYOND_METERS || isStuck) {
            kept = null;
          }
        }
        if (!kept) {
          const mover = keepToOneWay(
            (isBus ? busFinder : carFinder).spawn(
              east,
              north,
              NEAREST_SPAWN_METERS,
              FURTHEST_SPAWN_METERS,
              isBus ? 7 + random() * 2 : 9 + random() * 6,
              trafficLaneOffset,
              random,
            ),
            roads,
          );
          const pose = mover ? poseOf(mover, roads) : null;
          const isRoom =
            pose !== null &&
            flow.isClear(vehicles, pose.east, pose.north, CLEAR_TO_APPEAR_METERS) &&
            [...appeared, ...others].every(
              (taken) =>
                Math.hypot(taken.east - pose.east, taken.north - pose.north) >
                (appeared.includes(taken) ? CLEAR_TO_APPEAR_METERS * 2 : APPEAR_FROM_PLAYER_METERS),
            );
          if (mover && pose && isRoom) {
            kept = createVehicle(isBus ? "bus" : "car", mover, roads);
            appeared.push(pose);
          }
        }
        vehicles[index] = kept;
        (isBus ? busFleet : traffic).place(
          isBus ? index - TRAFFIC_CARS : index,
          kept ? kept.box : null,
        );
      });
      traffic.finish();
      busFleet.finish();
    },

    movingNear(east, north, count) {
      return vehicles
        .slice(0, TRAFFIC_CARS)
        .flatMap((vehicle) => {
          if (!vehicle) {
            return [];
          }
          const { box } = vehicle;
          return [
            {
              east: box.east,
              north: box.north,
              heading: box.heading,
              speed: vehicle.mover.speed,
              meters: Math.hypot(box.east - east, box.north - north),
            },
          ];
        })
        .sort((a, b) => a.meters - b.meters)
        .slice(0, count);
    },

    showParked(spots) {
      // Room for a few more than needed, so getting in and out does not rebuild the batch.
      if (spots.length > parkedCapacity) {
        scenery.remove(parkedFleet.group);
        parkedFleet.dispose();
        parkedCapacity = spots.length + 16;
        parkedFleet = createFleet(parkedCapacity, false);
        scenery.add(parkedFleet.group);
      }
      spots.forEach((parkedCar, index) => parkedFleet.place(index, parkedCar, parkedCar.color));
      parkedFleet.setCount(spots.length);
      parkedFleet.finish();
    },
  };
}
