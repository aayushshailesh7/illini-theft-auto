import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  DataTexture,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { addPanel, addQuad, emptyMeshData, toGeometry, type MeshData } from "./meshData";
import {
  createJunctionTest,
  type Furniture,
  type Junction,
  type Placement,
} from "./streetFurniture";
import { stripAlong } from "./worldStreets";
import type { Road } from "./worldData";
import { TUNABLES } from "./tunables";
import { steadyRandom } from "./worldTrees";

/** Furniture is drawn in squares of the map this wide, so squares out of view are skipped. */
const CHUNK_METERS = 500;
/** Squares further than this from the camera are not drawn at all; their props are tiny. */
const FARTHEST_DRAWN_METERS = 950;
const CURB_HEIGHT_METERS = 0.17;
const CURB_WIDTH_METERS = 0.25;
const LEAVES_PER_TREE = 7;
const LEAF_COLORS = ["#c8641e", "#d9a21b", "#9c3b1b", "#7a5a2b", "#b8862b", "#6f7f2a"];
/** Streetlights are dim by day and bright at night. */
const LAMP_LIGHT = { day: 0.5, night: 3.2 };
const STRAIGHT_UP = new Vector3(0, 1, 0);
/** How far from below its lamp a pool of lamplight reaches on the ground. */
const LAMP_POOL_METERS = 7;

/** A small picture for the pools of lamplight: bright in the middle, fading to nothing. */
function createPoolFade(): DataTexture {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const fromMiddle = Math.hypot(column - size / 2 + 0.5, row - size / 2 + 0.5) / (size / 2);
      const light = Math.max(0, 1 - fromMiddle) ** 2;
      pixels.fill(
        Math.round(light * 255),
        (row * size + column) * 4,
        (row * size + column) * 4 + 4,
      );
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.needsUpdate = true;
  return texture;
}

/**
 * A shape in one colour, ready to be merged with others into a many-coloured prop. Shapes
 * are unindexed (every triangle has its own corners), because some kinds come that way and
 * shapes can only be merged with others of the same kind.
 */
function part(shape: BufferGeometry, color: string): BufferGeometry {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  const paint = new Color(color);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let vertex = 0; vertex < count; vertex += 1) {
    colors.set([paint.r, paint.g, paint.b], vertex * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

const box = (
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  color: string,
) => part(new BoxGeometry(width, height, depth).translate(x, y, z), color);
const post = (
  radius: number,
  height: number,
  x: number,
  y: number,
  z: number,
  color: string,
  sides = 8,
) => part(new CylinderGeometry(radius, radius, height, sides).translate(x, y, z), color);

/**
 * The props, each facing minus z (the way it faces the road), made of coloured parts. From
 * photos of campus streets: black lamp posts, wood-and-steel benches, green bins, red
 * hydrants, MTD shelters with a blue sign, bike hoops full of bikes, and concrete planters.
 */
export const PROPS = {
  lampPost: () =>
    mergeGeometries([
      post(0.08, 6.2, 0, 3.1, 0, "#2f3338"),
      box(0.08, 0.08, 1.5, 0, 6.15, -0.7, "#2f3338"),
      box(0.5, 0.18, 0.32, 0, 6.05, -1.4, "#2f3338"),
    ]),
  bench: () =>
    mergeGeometries([
      box(1.8, 0.07, 0.45, 0, 0.46, 0, "#8a5a35"),
      box(1.8, 0.36, 0.05, 0, 0.78, 0.22, "#8a5a35"),
      box(0.06, 0.46, 0.45, -0.8, 0.23, 0, "#2b2e33"),
      box(0.06, 0.46, 0.45, 0.8, 0.23, 0, "#2b2e33"),
    ]),
  trashCan: () =>
    mergeGeometries([
      post(0.27, 0.9, 0, 0.45, 0, "#2f4a3a", 12),
      post(0.3, 0.06, 0, 0.93, 0, "#1d2a22", 12),
    ]),
  hydrant: () =>
    mergeGeometries([
      post(0.14, 0.6, 0, 0.3, 0, "#c7271f", 10),
      post(0.11, 0.12, 0, 0.66, 0, "#d8b31a", 10),
      box(0.34, 0.08, 0.08, 0, 0.42, 0, "#c7271f"),
    ]),
  manhole: () => mergeGeometries([post(0.36, 0.03, 0, 0.15, 0, "#2c2d2f", 16)]),
  busShelter: () =>
    mergeGeometries([
      box(0.08, 2.5, 0.08, -1.6, 1.25, 0.6, "#3a4048"),
      box(0.08, 2.5, 0.08, 1.6, 1.25, 0.6, "#3a4048"),
      box(3.6, 0.08, 1.6, 0, 2.52, 0.2, "#3a4048"),
      box(2.4, 0.07, 0.4, 0, 0.46, 0.5, "#6b6f75"),
      post(0.04, 3, 2.3, 1.5, -0.4, "#5b6168"),
      box(0.62, 0.42, 0.04, 2.3, 2.75, -0.4, "#1b5fa8"),
      box(0.62, 0.08, 0.05, 2.3, 2.62, -0.4, "#f2f2f2"),
    ]),
  shelterGlass: () => mergeGeometries([box(3.3, 1.9, 0.03, 0, 1.4, 0.78, "#9fc4d6")]),
  bikeRack: () => {
    const parts: BufferGeometry[] = [];
    const bikeColors = ["#b8202a", "#1f5fa8", "#1d8a7a", "#e2e2e2"];
    for (let slot = 0; slot < 4; slot += 1) {
      const x = -1.35 + slot * 0.9;
      parts.push(
        box(0.04, 0.8, 0.04, x - 0.25, 0.4, 0, "#b9bec4"),
        box(0.04, 0.8, 0.04, x + 0.25, 0.4, 0, "#b9bec4"),
        box(0.54, 0.04, 0.04, x, 0.8, 0, "#b9bec4"),
      );
      if (slot < 3) {
        // A bike parked in the hoop: two wheels, a frame, a saddle and handlebars.
        const color = bikeColors[slot];
        for (const z of [-0.5, 0.5]) {
          parts.push(
            part(
              new CylinderGeometry(0.33, 0.33, 0.04, 14)
                .rotateZ(Math.PI / 2)
                .translate(x + 0.08, 0.33, z),
              "#1a1a1a",
            ),
          );
        }
        parts.push(
          box(0.04, 0.04, 0.95, x + 0.08, 0.55, 0, color),
          box(0.04, 0.45, 0.04, x + 0.08, 0.6, 0.25, color),
        );
        parts.push(
          box(0.1, 0.04, 0.2, x + 0.08, 0.85, 0.28, "#1a1a1a"),
          box(0.5, 0.03, 0.03, x + 0.08, 0.95, -0.45, "#1a1a1a"),
        );
      }
    }
    return mergeGeometries(parts);
  },
  planter: () =>
    mergeGeometries([
      box(1.4, 0.6, 1.4, 0, 0.3, 0, "#9c9a94"),
      part(new IcosahedronGeometry(0.62, 1).scale(1, 0.75, 1).translate(0, 0.95, 0), "#3f6a32"),
    ]),
  streetSign: () =>
    mergeGeometries([
      post(0.04, 3.2, 0, 1.6, 0, "#5b6168"),
      box(1.0, 0.2, 0.03, 0, 3.05, 0, "#1f6b3a"),
      box(0.03, 0.2, 1.0, 0, 2.8, 0, "#1f6b3a"),
    ]),
};

/** Where one chunk of furniture is, for skipping it when it is far from the camera. */
interface Chunk {
  mesh: Mesh;
  east: number;
  north: number;
}

/** Light street furniture that a car knocks over rather than stopping at. */
export type KnockableKind = "benches" | "trashCans" | "streetSigns" | "bikeRacks";
export const KNOCKABLE_KINDS: KnockableKind[] = [
  "benches",
  "trashCans",
  "streetSigns",
  "bikeRacks",
];
/** A knocked-over prop takes this long to topple, and slides along a little as it goes. */
const TOPPLE_SECONDS = 0.5;
const MOST_SLIDE_METERS = 3;

/** One copy of a prop in a batch, where it stands, and how it is falling, if it is. */
interface Prop {
  mesh: InstancedMesh;
  instance: number;
  placement: Placement;
}
interface Toppling extends Prop {
  /** Which way it falls, as a unit [east, north], how far it slides, and how far over it is. */
  way: [number, number];
  slideMeters: number;
  progress: number;
}

export interface StreetFurniture {
  scenery: Group;
  /** Hides squares of the map far from the camera. */
  update(cameraEast: number, cameraNorth: number): void;
  /** Turns the streetlights up at night (1) or down by day (0). */
  setNight(amount: number): void;
  /** Knocks a light prop over, falling the way `heading` points, further the faster the hit. */
  knockOver(kind: KnockableKind, index: number, heading: number, speed: number): void;
}

/**
 * Builds the street furniture, curbs along the streets, and fallen leaves under the trees,
 * in batches by square of the map so the ones out of view or far away are not drawn.
 */
export function createStreetFurniture(
  furniture: Furniture,
  roads: Road[],
  junctions: Junction[],
  trees: number[],
): StreetFurniture {
  const scenery = new Group();
  const chunks: Chunk[] = [];
  const keyOf = (east: number, north: number): string =>
    `${Math.floor(east / CHUNK_METERS)},${Math.floor(north / CHUNK_METERS)}`;
  const middleOf = (key: string): [number, number] => {
    const [column, row] = key.split(",").map(Number);
    return [(column + 0.5) * CHUNK_METERS, (row + 0.5) * CHUNK_METERS];
  };

  const propMaterial = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.2,
  });
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const spot = new Vector3();
  const size = new Vector3(1, 1, 1);
  const color = new Color();

  /** Places copies of a shape, batched by square of the map. */
  function addCopies(
    geometry: BufferGeometry,
    material: Material,
    placements: Placement[],
    options: {
      castsShadow?: boolean;
      height?: number;
      colorOf?: (index: number) => string;
      scaleOf?: (index: number) => number;
      /** Told where each copy went, for props that can be knocked over later. */
      onPlaced?: (placementIndex: number, mesh: InstancedMesh, instance: number) => void;
    } = {},
  ): void {
    const byChunk = new Map<string, number[]>();
    placements.forEach((placement, index) => {
      const key = keyOf(placement.east, placement.north);
      const indices = byChunk.get(key) ?? [];
      indices.push(index);
      byChunk.set(key, indices);
    });
    for (const [key, indices] of byChunk) {
      const mesh = new InstancedMesh(geometry, material, indices.length);
      indices.forEach((placementIndex, instance) => {
        const { east, north, heading } = placements[placementIndex];
        // North is minus z, and turning clockwise on the compass is turning minus y.
        turn.setFromAxisAngle(STRAIGHT_UP, (-heading * Math.PI) / 180);
        size.setScalar(options.scaleOf?.(placementIndex) ?? 1);
        mesh.setMatrixAt(
          instance,
          matrix.compose(spot.set(east, options.height ?? 0, -north), turn, size),
        );
        if (options.colorOf) {
          mesh.setColorAt(instance, color.set(options.colorOf(placementIndex)));
        }
        options.onPlaced?.(placementIndex, mesh, instance);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = options.castsShadow ?? false;
      mesh.receiveShadow = true;
      const [east, north] = middleOf(key);
      chunks.push({ mesh, east, north });
      scenery.add(mesh);
    }
  }

  addCopies(PROPS.lampPost(), propMaterial, furniture.lampPosts, { castsShadow: true });
  const lampLight = new MeshBasicMaterial({ color: "#fff1cc" });
  lampLight.color.multiplyScalar(LAMP_LIGHT.day);
  addCopies(
    new BoxGeometry(0.4, 0.05, 0.24).translate(0, 5.95, -1.4),
    lampLight,
    furniture.lampPosts,
  );
  // At night each lamp throws a pool of warm light on the ground below its head: a soft disc,
  // brightest in the middle, added to whatever is under it. No real lights are used, which
  // would cost every surface in the scene for each lamp.
  const poolMaterial = new MeshBasicMaterial({
    color: "#ffd9a0",
    alphaMap: createPoolFade(),
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const poolsStart = scenery.children.length;
  addCopies(
    new PlaneGeometry(LAMP_POOL_METERS * 2, LAMP_POOL_METERS * 2)
      .rotateX(-Math.PI / 2)
      .translate(0, 0.06, -1.4),
    poolMaterial,
    furniture.lampPosts,
  );
  for (const pool of scenery.children.slice(poolsStart)) {
    // Shown only at night; see update().
    pool.userData.isLit = false;
  }
  const pools = scenery.children.slice(poolsStart);
  // Light props, which a car knocks over: where each copy is, by kind and placement.
  const props = new Map<string, Prop>();
  const remember =
    (kind: KnockableKind) =>
    (placementIndex: number, mesh: InstancedMesh, instance: number): void => {
      props.set(`${kind}:${placementIndex}`, {
        mesh,
        instance,
        placement: furniture[kind][placementIndex],
      });
    };
  const toppling: Toppling[] = [];
  let lastToppledAt = performance.now();
  addCopies(PROPS.bench(), propMaterial, furniture.benches, {
    castsShadow: true,
    onPlaced: remember("benches"),
  });
  addCopies(PROPS.trashCan(), propMaterial, furniture.trashCans, {
    castsShadow: true,
    onPlaced: remember("trashCans"),
  });
  addCopies(PROPS.hydrant(), propMaterial, furniture.hydrants);
  addCopies(PROPS.manhole(), propMaterial, furniture.manholes);
  addCopies(PROPS.busShelter(), propMaterial, furniture.busStops, { castsShadow: true });
  addCopies(
    PROPS.shelterGlass(),
    new MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.35,
      roughness: 0.05,
    }),
    furniture.busStops,
  );
  addCopies(PROPS.bikeRack(), propMaterial, furniture.bikeRacks, {
    castsShadow: true,
    onPlaced: remember("bikeRacks"),
  });
  addCopies(PROPS.planter(), propMaterial, furniture.planters, { castsShadow: true });
  addCopies(PROPS.streetSign(), propMaterial, furniture.streetSigns, {
    castsShadow: true,
    onPlaced: remember("streetSigns"),
  });

  // Fallen leaves scattered round each tree, lying flat in autumn colours.
  const leaves: Placement[] = [];
  for (let tree = 0; tree < trees.length / 2; tree += 1) {
    for (let leaf = 0; leaf < LEAVES_PER_TREE; leaf += 1) {
      const angle = steadyRandom(tree, 60 + leaf) * Math.PI * 2;
      const distance = 1 + steadyRandom(tree, 80 + leaf) * 4;
      leaves.push({
        east: trees[tree * 2] + Math.cos(angle) * distance,
        north: trees[tree * 2 + 1] + Math.sin(angle) * distance,
        heading: steadyRandom(tree, 100 + leaf) * 360,
      });
    }
  }
  addCopies(
    new PlaneGeometry(0.16, 0.1).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ roughness: 0.9 }),
    leaves,
    {
      height: 0.16,
      colorOf: (index) => LEAF_COLORS[Math.floor(steadyRandom(index, 7) * LEAF_COLORS.length)],
      scaleOf: (index) => 0.8 + steadyRandom(index, 9) * 0.8,
    },
  );

  // Curbs: a low concrete edge along both sides of every street, stopping short of junctions
  // so they do not cut across the road that crosses there.
  const isNearJunction = createJunctionTest(junctions);
  const curbsByChunk = new Map<string, MeshData>();
  for (const road of roads) {
    if (road.kind !== "major" && road.kind !== "street") {
      continue;
    }
    for (const side of [-1, 1]) {
      const edges = stripAlong(
        road.points,
        CURB_WIDTH_METERS,
        side * (road.width / 2 + CURB_WIDTH_METERS / 2),
      );
      for (let pair = 0; pair + 1 < edges.length / 4; pair += 1) {
        const [left0East, left0North, right0East, right0North] = edges.slice(
          pair * 4,
          pair * 4 + 4,
        );
        const [left1East, left1North, right1East, right1North] = edges.slice(
          pair * 4 + 4,
          pair * 4 + 8,
        );
        const middleEast = (left0East + right1East) / 2;
        const middleNorth = (left0North + right1North) / 2;
        if (isNearJunction(left0East, left0North) || isNearJunction(left1East, left1North)) {
          continue;
        }
        const key = keyOf(middleEast, middleNorth);
        const curb = curbsByChunk.get(key) ?? emptyMeshData();
        curbsByChunk.set(key, curb);
        addQuad(
          curb,
          [
            [left0East, CURB_HEIGHT_METERS, left0North],
            [right0East, CURB_HEIGHT_METERS, right0North],
            [right1East, CURB_HEIGHT_METERS, right1North],
            [left1East, CURB_HEIGHT_METERS, left1North],
          ],
          [0, 1, 0],
        );
        // The face towards the road: the left edge on the right side, the right edge on the left.
        const [faceFrom, faceTo]: [number, number][] =
          side > 0
            ? [
                [left0East, left0North],
                [left1East, left1North],
              ]
            : [
                [right0East, right0North],
                [right1East, right1North],
              ];
        const towardsRoad: [number, number] = [middleEast - faceFrom[0], middleNorth - faceFrom[1]];
        const length = Math.hypot(towardsRoad[0], towardsRoad[1]) || 1;
        addPanel(curb, faceFrom, faceTo, 0, CURB_HEIGHT_METERS, [
          -towardsRoad[0] / length,
          -towardsRoad[1] / length,
        ]);
      }
    }
  }
  const curbMaterial = new MeshStandardMaterial({ color: "#b9b6ae", roughness: 0.85 });
  for (const [key, curb] of curbsByChunk) {
    const mesh = new Mesh(toGeometry(curb), curbMaterial);
    mesh.receiveShadow = true;
    const [east, north] = middleOf(key);
    chunks.push({ mesh, east, north });
    scenery.add(mesh);
  }

  const tipAxis = new Vector3();
  const tip = new Quaternion();

  /** Tips each falling prop further over, pivoting on its base, until it lies flat. */
  function topple(seconds: number): void {
    for (let index = toppling.length - 1; index >= 0; index -= 1) {
      const prop = toppling[index];
      prop.progress = Math.min(1, prop.progress + seconds / TOPPLE_SECONDS);
      const [wayEast, wayNorth] = prop.way;
      // Falling the way it was hit: the top swings over towards that way, about a level axis.
      tipAxis.set(-wayNorth, 0, -wayEast).normalize();
      tip.setFromAxisAngle(tipAxis, (prop.progress * Math.PI) / 2);
      const { east, north, heading } = prop.placement;
      turn.setFromAxisAngle(STRAIGHT_UP, (-heading * Math.PI) / 180).premultiply(tip);
      // Sliding quickly at first, then coming to rest.
      const slide = prop.slideMeters * (1 - (1 - prop.progress) ** 2);
      spot.set(east + wayEast * slide, 0, -(north + wayNorth * slide));
      prop.mesh.setMatrixAt(prop.instance, matrix.compose(spot, turn, size.setScalar(1)));
      prop.mesh.instanceMatrix.needsUpdate = true;
      if (prop.progress === 1) {
        toppling.splice(index, 1);
      }
    }
  }

  return {
    scenery,
    update(cameraEast, cameraNorth) {
      for (const chunk of chunks) {
        chunk.mesh.visible =
          chunk.mesh.userData.isLit !== false &&
          Math.hypot(chunk.east - cameraEast, chunk.north - cameraNorth) < FARTHEST_DRAWN_METERS;
      }
      const now = performance.now();
      topple(Math.min(0.1, (now - lastToppledAt) / 1000));
      lastToppledAt = now;
    },
    knockOver(kind, index, heading, speed) {
      const prop = props.get(`${kind}:${index}`);
      if (!prop) {
        return;
      }
      props.delete(`${kind}:${index}`);
      const radians = (heading * Math.PI) / 180;
      toppling.push({
        ...prop,
        way: [Math.sin(radians), Math.cos(radians)],
        slideMeters: Math.min(MOST_SLIDE_METERS, Math.abs(speed) * 0.15),
        progress: 0,
      });
    },
    setNight(amount) {
      lampLight.color
        .set("#fff1cc")
        .multiplyScalar(LAMP_LIGHT.day + (LAMP_LIGHT.night - LAMP_LIGHT.day) * amount);
      poolMaterial.opacity = TUNABLES.night.lampPools * amount;
      for (const pool of pools) {
        pool.userData.isLit = amount > 0.02;
      }
    },
  };
}
