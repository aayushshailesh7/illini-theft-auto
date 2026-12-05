import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Sprite,
  SpriteMaterial,
  type Vector3,
} from "three";
import type { World } from "./worldData";
import { steadyRandom } from "./worldTrees";

/** Drips fall from roof edges this near the camera, this many at once. */
const DRIP_REACH_METERS = 45;
const DRIPS = 360;
const DRIP_SPACING_METERS = 2.2;
const DRIP_FALL_METERS_PER_SECOND = 9;
const DRIP_LENGTH_METERS = 0.35;
/** Where drips fall from is worked out again once the camera has moved this far. */
const DRIP_REFRESH_METERS = 12;
const BUILDING_CELL_METERS = 60;

/** Spray behind cars on wet roads: puffs, each living this long. */
const PUFFS = 90;
const PUFF_LIFE_SECONDS = 0.7;
/** A car going faster than this throws up spray, more the faster it goes. */
const SPRAY_FROM_METERS_PER_SECOND = 4;
const PUFFS_PER_METER = 0.35;

/** A car on the road, for spray: where it is, which way it faces, and how fast it goes. */
export interface MovingCar {
  east: number;
  north: number;
  heading: number;
  speed: number;
}

export interface RainExtras {
  scenery: Group;
  /**
   * Moves drips and spray on. `rain` is how hard it is raining and `wetness` how wet the
   * roads are, both from 0 to 1; `cars` are the moving cars near the camera.
   */
  update(seconds: number, camera: Vector3, rain: number, wetness: number, cars: MovingCar[]): void;
}

/** A soft round blot for each puff of spray. */
function puffTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    const glow = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.7)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, 32, 32);
  }
  return new CanvasTexture(canvas);
}

/**
 * The rest of a rainy day: water dripping off the edges of roofs near the camera, and
 * spray thrown up behind the wheels of moving cars on wet roads.
 */
export function createRainExtras(world: World): RainExtras {
  const scenery = new Group();

  // Buildings in squares of the map, so the roofs near the camera are quick to find.
  const cells = new Map<string, number[]>();
  world.buildings.forEach((building, index) => {
    const [east, north] = [building.rings[0][0], building.rings[0][1]];
    const key = `${Math.floor(east / BUILDING_CELL_METERS)},${Math.floor(north / BUILDING_CELL_METERS)}`;
    cells.set(key, [...(cells.get(key) ?? []), index]);
  });
  let edgeSpots: number[] = [];
  let spotsAround: [number, number] | null = null;

  /** Points along the roof edges near a spot, as flat [east, north, height, ...]. */
  function findEdges(east: number, north: number): void {
    edgeSpots = [];
    const [column, row] = [
      Math.floor(east / BUILDING_CELL_METERS),
      Math.floor(north / BUILDING_CELL_METERS),
    ];
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (const index of cells.get(`${column + dx},${row + dy}`) ?? []) {
          const { rings, height } = world.buildings[index];
          const ring = rings[0];
          for (let point = 0; point + 3 < ring.length; point += 2) {
            const [east0, north0, east1, north1] = ring.slice(point, point + 4);
            const length = Math.hypot(east1 - east0, north1 - north0);
            for (let along = 0.5; along < length; along += DRIP_SPACING_METERS) {
              const share = along / length;
              const spotEast = east0 + (east1 - east0) * share;
              const spotNorth = north0 + (north1 - north0) * share;
              if (Math.hypot(spotEast - east, spotNorth - north) < DRIP_REACH_METERS) {
                edgeSpots.push(spotEast, spotNorth, height + 0.6);
              }
            }
          }
        }
      }
    }
    spotsAround = [east, north];
  }

  // Drips: short streaks falling from roof edges, each from its own spot, over and over.
  const dripPositions = new Float32Array(DRIPS * 6);
  const dripGeometry = new BufferGeometry();
  dripGeometry.setAttribute("position", new Float32BufferAttribute(dripPositions, 3));
  const drips = new LineSegments(
    dripGeometry,
    new LineBasicMaterial({ color: "#c8d4e0", transparent: true, opacity: 0.55 }),
  );
  drips.frustumCulled = false;
  scenery.add(drips);
  const dripFallen = Array.from({ length: DRIPS }, (_, drip) => steadyRandom(drip, 1) * 30);

  // Spray: soft puffs behind the wheels of cars on wet roads.
  const texture = puffTexture();
  const puffs = Array.from({ length: PUFFS }, () => {
    const sprite = new Sprite(
      new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, color: "#d8dee6" }),
    );
    sprite.visible = false;
    scenery.add(sprite);
    return { sprite, age: Infinity, east: 0, north: 0, up: 0 };
  });
  let nextPuff = 0;
  const owed = new Map<number, number>();

  return {
    scenery,
    update(seconds, camera, rain, wetness, cars) {
      const east = camera.x;
      const north = -camera.z;
      drips.visible = rain > 0.1 && camera.y < 120;
      if (drips.visible) {
        if (
          !spotsAround ||
          Math.hypot(spotsAround[0] - east, spotsAround[1] - north) > DRIP_REFRESH_METERS
        ) {
          findEdges(east, north);
        }
        const spots = edgeSpots.length / 3;
        for (let drip = 0; drip < DRIPS; drip += 1) {
          const at = spots > 0 ? Math.floor(steadyRandom(drip, 2) * spots) * 3 : -1;
          dripFallen[drip] += DRIP_FALL_METERS_PER_SECOND * seconds;
          const top = at >= 0 ? edgeSpots[at + 2] : 0;
          if (dripFallen[drip] > top) {
            dripFallen[drip] = 0;
          }
          const height = top - dripFallen[drip];
          const [x, z] = at >= 0 ? [edgeSpots[at], -edgeSpots[at + 1]] : [0, 0];
          const y = at >= 0 && drip / DRIPS < rain ? height : -100;
          dripPositions.set([x, y, z, x, y + DRIP_LENGTH_METERS, z], drip * 6);
        }
        dripGeometry.getAttribute("position").needsUpdate = true;
      }

      // Spray from each wheel at the back of each car, the more the faster it goes.
      if (wetness > 0.3) {
        cars.forEach((car, index) => {
          const pace = Math.abs(car.speed);
          if (pace < SPRAY_FROM_METERS_PER_SECOND) {
            return;
          }
          let due = (owed.get(index) ?? 0) + pace * PUFFS_PER_METER * seconds * wetness;
          const radians = (car.heading * Math.PI) / 180;
          const [aheadEast, aheadNorth] = [Math.sin(radians), Math.cos(radians)];
          const back = car.speed > 0 ? -1 : 1;
          while (due >= 1) {
            due -= 1;
            const side = nextPuff % 2 === 0 ? 0.8 : -0.8;
            const puff = puffs[nextPuff];
            nextPuff = (nextPuff + 1) % PUFFS;
            puff.age = 0;
            puff.east = car.east + aheadEast * 2 * back + aheadNorth * side;
            puff.north = car.north + aheadNorth * 2 * back - aheadEast * side;
            puff.up = 0.25;
          }
          owed.set(index, due);
        });
      }
      for (const puff of puffs) {
        puff.age += seconds;
        const life = puff.age / PUFF_LIFE_SECONDS;
        puff.sprite.visible = life < 1;
        if (life >= 1) {
          continue;
        }
        puff.up += seconds * 0.6;
        puff.sprite.position.set(puff.east, puff.up, -puff.north);
        puff.sprite.scale.setScalar(0.4 + life * 1.6);
        puff.sprite.material.opacity = 0.4 * (1 - life);
      }
    },
  };
}
