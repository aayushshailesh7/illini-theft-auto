import {
  CanvasTexture,
  ConeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import type { World } from "./worldData";
import { steadyRandom } from "./worldTrees";

/** Icicles hang from roof edges this near the camera, this far apart, at most this many. */
const ICICLE_REACH_METERS = 70;
const ICICLE_SPACING_METERS = 0.45;
const MOST_ICICLES = 2500;
/** Not every stretch of roof edge has icicles: this share of them do. */
const ICICLE_STRETCH_SHARE = 0.55;
const ICICLE_REFRESH_METERS = 15;
const BUILDING_CELL_METERS = 60;
/** Breath: a puff every few seconds from each of the people nearest the camera. */
const BREATH_PUFFS = 48;
const BREATH_LIFE_SECONDS = 1.4;
const BREATH_EVERY_SECONDS = 3.2;

export interface Winter {
  scenery: Group;
  /**
   * Keeps icicles on the roofs near the camera and people's breath showing. `cold` is how
   * wintry it is, from 0 to 1; `heads` are where the nearest people's heads are, as
   * [east, north, height] in metres, and which way they face, in degrees.
   */
  update(
    seconds: number,
    camera: Vector3,
    cold: number,
    heads: [number, number, number, number][],
  ): void;
}

function puffTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    const glow = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.8)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, 32, 32);
  }
  return new CanvasTexture(canvas);
}

/**
 * Winter's details: icicles hanging along the edges of the roofs near the camera, of all
 * lengths, and people's breath showing as little clouds in the cold air.
 */
export function createWinter(world: World): Winter {
  const scenery = new Group();
  const cells = new Map<string, number[]>();
  world.buildings.forEach((building, index) => {
    const [east, north] = [building.rings[0][0], building.rings[0][1]];
    const key = `${Math.floor(east / BUILDING_CELL_METERS)},${Math.floor(north / BUILDING_CELL_METERS)}`;
    cells.set(key, [...(cells.get(key) ?? []), index]);
  });

  // Icicles: thin cones pointing down, clear blue-white ice.
  const icicles = new InstancedMesh(
    new ConeGeometry(0.05, 1, 5).rotateX(Math.PI).translate(0, -0.5, 0),
    new MeshStandardMaterial({
      color: "#dfeefa",
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.85,
    }),
    MOST_ICICLES,
  );
  icicles.count = 0;
  icicles.frustumCulled = false;
  scenery.add(icicles);
  let iciclesAround: [number, number] | null = null;
  const matrix = new Matrix4();
  const spot = new Vector3();
  const size = new Vector3();
  const noTurn = new Quaternion();

  /** Hangs icicles along the roof edges near a spot. */
  function hangIcicles(east: number, north: number): void {
    let placed = 0;
    const [column, row] = [
      Math.floor(east / BUILDING_CELL_METERS),
      Math.floor(north / BUILDING_CELL_METERS),
    ];
    for (let dx = -1; dx <= 1 && placed < MOST_ICICLES; dx += 1) {
      for (let dy = -1; dy <= 1 && placed < MOST_ICICLES; dy += 1) {
        for (const index of cells.get(`${column + dx},${row + dy}`) ?? []) {
          const { rings, height } = world.buildings[index];
          const ring = rings[0];
          for (let point = 0; point + 3 < ring.length && placed < MOST_ICICLES; point += 2) {
            // Some stretches of roof edge have icicles and some do not.
            if (steadyRandom(index * 31 + point, 11) > ICICLE_STRETCH_SHARE) {
              continue;
            }
            const [east0, north0, east1, north1] = ring.slice(point, point + 4);
            const length = Math.hypot(east1 - east0, north1 - north0);
            for (
              let along = 0.3;
              along < length && placed < MOST_ICICLES;
              along += ICICLE_SPACING_METERS
            ) {
              const share = along / length;
              const icicleEast = east0 + (east1 - east0) * share;
              const icicleNorth = north0 + (north1 - north0) * share;
              if (Math.hypot(icicleEast - east, icicleNorth - north) > ICICLE_REACH_METERS) {
                continue;
              }
              const roll = steadyRandom(index * 977 + point * 13 + Math.round(along * 10), 12);
              // Mostly short, now and then a long one.
              const icicleLength = 0.12 + roll ** 3 * 0.9;
              spot.set(icicleEast, height + 0.05, -icicleNorth);
              size.set(1, icicleLength, 1);
              icicles.setMatrixAt(placed, matrix.compose(spot, noTurn, size));
              placed += 1;
            }
          }
        }
      }
    }
    icicles.count = placed;
    icicles.instanceMatrix.needsUpdate = true;
    iciclesAround = [east, north];
  }

  // Breath: little clouds in front of people's faces, each fading as it rises.
  const texture = puffTexture();
  const puffs = Array.from({ length: BREATH_PUFFS }, () => {
    const sprite = new Sprite(
      new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, color: "#f4f8fc" }),
    );
    sprite.visible = false;
    scenery.add(sprite);
    return { sprite, age: Infinity };
  });
  let nextPuff = 0;
  let clock = 0;

  return {
    scenery,
    update(seconds, camera, cold, heads) {
      const east = camera.x;
      const north = -camera.z;
      const isCold = cold > 0.5;
      icicles.visible = isCold && camera.y < 150;
      if (
        icicles.visible &&
        (!iciclesAround ||
          Math.hypot(iciclesAround[0] - east, iciclesAround[1] - north) > ICICLE_REFRESH_METERS)
      ) {
        hangIcicles(east, north);
      }
      const before = clock;
      clock += seconds;
      if (isCold) {
        heads.forEach(([headEast, headNorth, height, heading], person) => {
          // Each person breathes out on their own beat.
          const phase = (person * 0.73) % 1;
          const beat = (time: number): number => Math.floor(time / BREATH_EVERY_SECONDS + phase);
          if (beat(clock) === beat(before)) {
            return;
          }
          const puff = puffs[nextPuff];
          nextPuff = (nextPuff + 1) % BREATH_PUFFS;
          const radians = (heading * Math.PI) / 180;
          puff.age = 0;
          puff.sprite.position.set(
            headEast + Math.sin(radians) * 0.25,
            height,
            -(headNorth + Math.cos(radians) * 0.25),
          );
        });
      }
      for (const puff of puffs) {
        puff.age += seconds;
        const life = puff.age / BREATH_LIFE_SECONDS;
        puff.sprite.visible = life < 1;
        if (life < 1) {
          puff.sprite.position.y += seconds * 0.12;
          puff.sprite.scale.setScalar(0.15 + life * 0.4);
          puff.sprite.material.opacity = 0.5 * (1 - life);
        }
      }
    },
  };
}
