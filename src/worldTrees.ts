import {
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { World } from "./worldData";
import { surfaceMaterial, type Surfaces } from "./worldSurfaces";

const SHORTEST_TREE_METERS = 6;
const TALLEST_TREE_METERS = 14;
/** The share of a tree's height that is bare trunk below the leaves. */
const TRUNK_SHARE = 0.35;
/** How many times the bark photo wraps round a trunk and repeats up it, at its real size. */
const BARK_TIMES_ROUND = 1.5;
const BARK_TIMES_UP = 4;
/**
 * A crown is a cloud of flat cards, each printed with a cluster of leaves on a see-through
 * background, which gives it a ragged, leafy outline with gaps the sky shows through.
 */
const CARDS_PER_CROWN = 18;
/** Of those, how many lie nearly flat across the top, so the crown looks full from above. */
const TOP_CARDS = 5;
/** A card's width, and how far its middle can be from the middle of the crown, as shares of the crown's radius. */
const CARD_SIZE = 1.15;
const CARD_SPREAD = 0.55;
/** A few differently shuffled crowns, so neighbouring trees do not look alike. */
const CROWN_SHAPES = 3;
/** Shades over the leaf picture, so trees differ a little in colour. */
const LEAF_TINTS = ["#ffffff", "#eef5dc", "#f6ffe6", "#e2ebd2", "#fff8e8", "#e8f2e0"];
const LEAF_PICTURE_PIXELS = 512;
const LEAVES_IN_PICTURE = 1100;
const STRAIGHT_UP = new Vector3(0, 1, 0);
/** This share of trees are evergreens, which keep their needles, and hold snow, in winter. */
const EVERGREEN_SHARE = 0.15;
const EVERGREEN_COLORS = ["#1f4a2a", "#24542f", "#1b4026"];
/**
 * Bare trees in winter: branches drawn in full for the trees nearest the camera, at most
 * this many, within this distance, worked out again once the camera has moved this far.
 */
const BRANCH_SHAPES = 3;
const NEAR_BRANCH_TREES = 900;
const NEAR_BRANCH_METERS = 180;
const BRANCH_REFRESH_METERS = 20;

/**
 * A number from 0 up to 1 that is always the same for the same tree, so that every tree
 * keeps its size and colour from one visit to the next.
 */
export function steadyRandom(index: number, salt: number): number {
  const mixed = Math.imul(index + 1, 2654435761) ^ Math.imul(salt + 1, 1597334677);
  return ((Math.imul(mixed ^ (mixed >>> 15), 2246822519) >>> 0) % 100000) / 100000;
}

/** Scales a shape's texture coordinates, so its photo repeats instead of stretching. */
function repeatTexture(geometry: BufferGeometry, across: number, up: number): BufferGeometry {
  const coordinates = geometry.getAttribute("uv");
  for (let vertex = 0; vertex < coordinates.count; vertex += 1) {
    coordinates.setXY(vertex, coordinates.getX(vertex) * across, coordinates.getY(vertex) * up);
  }
  return geometry;
}

/**
 * A picture of a cluster of leaves on a see-through background: about a thousand small leaves
 * in shades of summer green, thickest in the middle and thinning out to a ragged edge.
 */
function createLeafPicture(): CanvasTexture {
  const size = LEAF_PICTURE_PIXELS;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    // The same leaves every time, so trees do not change between visits.
    let draws = 0;
    const random = (): number => steadyRandom(LEAVES_IN_PICTURE, (draws += 1));
    for (let leaf = 0; leaf < LEAVES_IN_PICTURE; leaf += 1) {
      const angle = random() * Math.PI * 2;
      const distance = Math.sqrt(random()) * size * 0.46;
      // Leaves drawn later lie on top; making them lighter gives the cluster some depth.
      const depth = leaf / LEAVES_IN_PICTURE;
      const hue = 78 + random() * 30;
      const lightness = 16 + depth * 18 + random() * 10;
      context.fillStyle = `hsl(${hue} ${42 + random() * 18}% ${lightness}%)`;
      context.beginPath();
      context.ellipse(
        size / 2 + Math.cos(angle) * distance,
        size / 2 + Math.sin(angle) * distance,
        7 + random() * 8,
        3 + random() * 3,
        random() * Math.PI,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * One crown of leaf cards, a ball of radius 1 to be stretched to each tree's size. Every card
 * is drawn on both sides, and its corners are lit as if they were on the surface of the ball,
 * so the crown is shaded as one rounded mass: bright on the sunny side, dark on the other.
 */
function createCrownShape(shape: number): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const middle = new Vector3();
  const facing = new Vector3();
  const across = new Vector3();
  const up = new Vector3();
  const corner = new Vector3();
  const salt = 100 + shape * CARDS_PER_CROWN * 8;
  for (let card = 0; card < CARDS_PER_CROWN; card += 1) {
    const random = (offset: number): number => steadyRandom(card, salt + offset);
    // A random point in the ball, and a card through it facing roughly outward.
    middle
      .set(random(1) * 2 - 1, random(2) * 2 - 1, random(3) * 2 - 1)
      .normalize()
      .multiplyScalar(CARD_SPREAD * Math.cbrt(random(4)));
    facing
      .set(random(5) * 2 - 1, random(6) * 2 - 1, random(7) * 2 - 1)
      .multiplyScalar(0.8)
      .add(middle)
      .normalize();
    if (card < TOP_CARDS) {
      middle.y = Math.abs(middle.y) + 0.15;
      facing.set(facing.x * 0.3, 1, facing.z * 0.3).normalize();
    }
    across.crossVectors(facing, STRAIGHT_UP);
    if (across.lengthSq() < 1e-4) {
      across.set(1, 0, 0);
    }
    across.normalize().multiplyScalar(CARD_SIZE / 2);
    up.crossVectors(across, facing)
      .normalize()
      .multiplyScalar(CARD_SIZE / 2);
    const firstVertex = positions.length / 3;
    for (const [sideways, upward] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      corner.copy(middle).addScaledVector(across, sideways).addScaledVector(up, upward);
      positions.push(corner.x, corner.y, corner.z);
      const outward = corner.clone().normalize();
      normals.push(outward.x, outward.y, outward.z);
      uvs.push((sideways + 1) / 2, (upward + 1) / 2);
    }
    // Front and back, both lit with the same rounded shading.
    indices.push(
      firstVertex,
      firstVertex + 1,
      firstVertex + 2,
      firstVertex,
      firstVertex + 2,
      firstVertex + 3,
    );
    indices.push(
      firstVertex,
      firstVertex + 2,
      firstVertex + 1,
      firstVertex,
      firstVertex + 3,
      firstVertex + 2,
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Plants a tree at every spot where OpenStreetMap has one mapped, and at `extraTrees`: a
 * bark-covered trunk and a leafy crown. All of them are drawn in a few batches, which keeps
 * thousands cheap.
 */
export interface Trees {
  scenery: Group;
  /** Strips the trees to bare branches for winter (above a half), or puts their leaves back. */
  setBare(amount: number): void;
  /** Keeps the full branches of bare trees on the trees near the camera. */
  update(cameraEast: number, cameraNorth: number): void;
}

/**
 * A bare tree's branches, for a tree 1 m tall (scaled to each tree's height): limbs forking
 * from the top of the trunk, each into smaller branches and those into twigs, tapering as
 * they go, and reaching up and out. Snow settles along their upper sides.
 */
export function createBranchShape(shape: number): BufferGeometry {
  let draws = 0;
  const random = (): number => steadyRandom(9000 + shape, (draws += 1));
  const pieces: BufferGeometry[] = [];
  const turn = new Quaternion();
  const branch = (
    start: Vector3,
    way: Vector3,
    length: number,
    radius: number,
    depth: number,
  ): void => {
    const end = start.clone().addScaledVector(way, length);
    const piece = new CylinderGeometry(radius * 0.65, radius, length, 5, 1, true).translate(
      0,
      length / 2,
      0,
    );
    piece.applyQuaternion(turn.setFromUnitVectors(STRAIGHT_UP, way));
    piece.translate(start.x, start.y, start.z);
    pieces.push(piece);
    if (depth === 0) {
      return;
    }
    const forks = depth === 3 ? 4 : 3;
    for (let fork = 0; fork < forks; fork += 1) {
      // Each fork leans further out than the branch it grows from, and a little upwards.
      const around = (fork / forks) * Math.PI * 2 + random() * 1.2;
      const lean = 0.5 + random() * 0.45;
      const side = new Vector3(Math.cos(around), 0, Math.sin(around));
      const next = way.clone().multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean));
      next.y = Math.max(next.y, 0.15);
      next.normalize();
      const from = start.clone().lerp(end, 0.55 + random() * 0.45);
      branch(from, next, length * (0.55 + random() * 0.2), radius * 0.62, depth - 1);
    }
  };
  // The leader carries on from the trunk; the limbs start below its top.
  branch(new Vector3(0, TRUNK_SHARE, 0), new Vector3(0, 1, 0), 0.42, 0.018, 3);
  return mergeGeometries(pieces);
}

/** An evergreen's crown, for a tree 1 m tall: tiers of boughs, narrowing to a point. */
function createEvergreenShape(): BufferGeometry {
  const tiers = [0, 1, 2, 3].map((tier) =>
    new ConeGeometry(0.34 - tier * 0.07, 0.32, 9).translate(0, 0.28 + tier * 0.17, 0),
  );
  return mergeGeometries(tiers);
}

/**
 * A picture of bare branches on a see-through background, for trees in winter: twigs
 * forking outward from the middle, in the same cards the leaves are drawn on.
 */
function createBranchPicture(): CanvasTexture {
  const size = LEAF_PICTURE_PIXELS;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    let draws = 0;
    const random = (): number => steadyRandom(LEAVES_IN_PICTURE + 1, (draws += 1));
    context.lineCap = "round";
    const branch = (x: number, y: number, angle: number, length: number, width: number): void => {
      if (width < 0.8 || length < 8) {
        return;
      }
      const endX = x + Math.cos(angle) * length;
      const endY = y + Math.sin(angle) * length;
      // The twig, then a line of snow lying along its top (the picture's top is up).
      context.strokeStyle = "#5e4c3c";
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(endX, endY);
      context.stroke();
      context.strokeStyle = "#f2f5fa";
      context.lineWidth = Math.max(0.8, width * 0.45);
      context.beginPath();
      context.moveTo(x, y - width * 0.45);
      context.lineTo(endX, endY - width * 0.45);
      context.stroke();
      for (let fork = 0; fork < 2; fork += 1) {
        branch(
          endX,
          endY,
          angle + (random() - 0.5) * 1.2,
          length * (0.6 + random() * 0.2),
          width * 0.62,
        );
      }
    };
    for (let limb = 0; limb < 9; limb += 1) {
      branch(size / 2, size / 2, (limb / 9) * Math.PI * 2 + random() * 0.4, size * 0.16, 7);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createTrees(world: World, surfaces: Surfaces, extraTrees: number[] = []): Trees {
  const allTrees = [...world.trees, ...extraTrees];
  const count = allTrees.length / 2;
  // The bark repeats once per metre; the trunk shape is about a metre round.
  const trunks = new InstancedMesh(
    repeatTexture(new CylinderGeometry(0.22, 0.32, 1, 8), BARK_TIMES_ROUND, BARK_TIMES_UP),
    surfaceMaterial(surfaces.bark),
    count,
  );
  const leafMaterial = new MeshStandardMaterial({
    map: createLeafPicture(),
    // Only the leaves are drawn; the background between them is left out. Blending the
    // edges with the screen's smoothing keeps them from looking jagged.
    alphaTest: 0.5,
    alphaToCoverage: true,
    roughness: 0.8,
  });
  const treesOfShape = Array.from({ length: CROWN_SHAPES }, () => 0);
  const shapeOf = (index: number): number => Math.floor(steadyRandom(index, 5) * CROWN_SHAPES);
  const isEvergreen = (index: number): boolean => steadyRandom(index, 9) < EVERGREEN_SHARE;
  let evergreenCount = 0;
  for (let index = 0; index < count; index += 1) {
    if (isEvergreen(index)) {
      evergreenCount += 1;
    } else {
      treesOfShape[shapeOf(index)] += 1;
    }
  }
  const evergreens = new InstancedMesh(
    createEvergreenShape(),
    new MeshStandardMaterial({ roughness: 0.9 }),
    Math.max(1, evergreenCount),
  );
  let evergreensPlaced = 0;
  /** Each tree's spot and height, and its turn, for placing branches near the camera. */
  const treeHeights = new Float32Array(count);
  const crowns = treesOfShape.map(
    (trees, shape) => new InstancedMesh(createCrownShape(shape), leafMaterial, trees),
  );
  const placed = Array.from({ length: CROWN_SHAPES }, () => 0);

  const placement = new Matrix4();
  const upright = new Quaternion();
  const turned = new Quaternion();
  const spot = new Vector3();
  const size = new Vector3();
  const color = new Color();
  for (let index = 0; index < count; index += 1) {
    const east = allTrees[index * 2];
    const north = allTrees[index * 2 + 1];
    const height =
      SHORTEST_TREE_METERS + steadyRandom(index, 1) * (TALLEST_TREE_METERS - SHORTEST_TREE_METERS);
    const trunkHeight = height * TRUNK_SHARE;
    const crownHeight = height - trunkHeight;
    const crownWidth = crownHeight * (0.8 + steadyRandom(index, 2) * 0.35);

    // The scene's x axis points east and its z axis points south, so north is minus z.
    // The trunk runs up into the middle of the crown.
    spot.set(east, (trunkHeight + crownHeight * 0.3) / 2, -north);
    size.set(1 + crownWidth * 0.06, trunkHeight + crownHeight * 0.3, 1 + crownWidth * 0.06);
    trunks.setMatrixAt(index, placement.compose(spot, upright, size));

    treeHeights[index] = height;
    if (isEvergreen(index)) {
      // An evergreen: tiers of boughs from low on the trunk to a point at the top.
      turned.setFromAxisAngle(STRAIGHT_UP, steadyRandom(index, 3) * Math.PI * 2);
      spot.set(east, 0, -north);
      size.set(height * 1.1, height, height * 1.1);
      evergreens.setMatrixAt(evergreensPlaced, placement.compose(spot, turned, size));
      evergreens.setColorAt(
        evergreensPlaced,
        color.set(EVERGREEN_COLORS[Math.floor(steadyRandom(index, 4) * EVERGREEN_COLORS.length)]),
      );
      evergreensPlaced += 1;
      continue;
    }
    const shape = shapeOf(index);
    spot.set(east, trunkHeight + crownHeight / 2, -north);
    size.set(crownWidth / 2, crownHeight / 2, crownWidth / 2);
    // Each crown is turned a different way, so trees of the same shape still differ.
    turned.setFromAxisAngle(STRAIGHT_UP, steadyRandom(index, 3) * Math.PI * 2);
    crowns[shape].setMatrixAt(placed[shape], placement.compose(spot, turned, size));
    const tint = LEAF_TINTS[Math.floor(steadyRandom(index, 4) * LEAF_TINTS.length)];
    crowns[shape].setColorAt(placed[shape], color.set(tint));
    placed[shape] += 1;
  }
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  evergreens.count = evergreensPlaced;
  evergreens.castShadow = true;
  evergreens.receiveShadow = true;
  const trees = new Group();
  trees.add(trunks, evergreens);
  // Bare branches, in full, for the trees near the camera in winter.
  const branches = Array.from({ length: BRANCH_SHAPES }, (_, shape) => {
    const mesh = new InstancedMesh(createBranchShape(shape), trunks.material, NEAR_BRANCH_TREES);
    mesh.count = 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = false;
    trees.add(mesh);
    return mesh;
  });
  let isBare = false;
  let branchesAround: [number, number] | null = null;
  /** Puts full branches on the bare trees nearest a spot. */
  const placeBranches = (east: number, north: number): void => {
    const near: { index: number; meters: number }[] = [];
    for (let index = 0; index < count; index += 1) {
      const meters = Math.hypot(allTrees[index * 2] - east, allTrees[index * 2 + 1] - north);
      if (meters < NEAR_BRANCH_METERS && !isEvergreen(index)) {
        near.push({ index, meters });
      }
    }
    near.sort((a, b) => a.meters - b.meters);
    const used = branches.map(() => 0);
    for (const { index } of near.slice(0, NEAR_BRANCH_TREES)) {
      const shape = index % BRANCH_SHAPES;
      const height = treeHeights[index];
      turned.setFromAxisAngle(STRAIGHT_UP, steadyRandom(index, 3) * Math.PI * 2);
      spot.set(allTrees[index * 2], 0, -allTrees[index * 2 + 1]);
      size.setScalar(height);
      branches[shape].setMatrixAt(used[shape], placement.compose(spot, turned, size));
      used[shape] += 1;
    }
    branches.forEach((mesh, shape) => {
      mesh.count = used[shape];
      mesh.instanceMatrix.needsUpdate = true;
    });
    branchesAround = [east, north];
  };
  for (const crown of crowns) {
    crown.castShadow = true;
    crown.receiveShadow = true;
    trees.add(crown);
  }
  const leafPicture = leafMaterial.map;
  const branchPicture = createBranchPicture();
  return {
    scenery: trees,
    setBare(amount) {
      isBare = amount > 0.5;
      const picture = isBare ? branchPicture : leafPicture;
      if (leafMaterial.map !== picture) {
        leafMaterial.map = picture;
        leafMaterial.needsUpdate = true;
      }
      for (const mesh of branches) {
        mesh.visible = isBare;
      }
    },
    update(cameraEast, cameraNorth) {
      const hasMoved =
        !branchesAround ||
        Math.hypot(branchesAround[0] - cameraEast, branchesAround[1] - cameraNorth) >
          BRANCH_REFRESH_METERS;
      if (isBare && hasMoved) {
        placeBranches(cameraEast, cameraNorth);
      }
    },
  };
}
