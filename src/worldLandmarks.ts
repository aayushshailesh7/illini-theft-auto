import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type Material,
} from "three";
import { ALMA_MATER, createAlmaMater, weatherBronze } from "./almaMater";
import type { LngLat } from "./geo";
import { CAMPUS_PLACES } from "./places";
import { createNamePlate } from "./signs";
import { isInsideRing } from "./worldBuildings";
import type { Building, World } from "./worldData";
import { createNightUniforms, floodlightAtNight } from "./worldNightLights";
import { surfaceMaterial, type Surfaces } from "./worldSurfaces";

const WHITE_STONE = "#eee8dc";
/** Old copper, gone grey-green with weather. */
const PATINA = "#8fa597";
const SLATE = "#4e5459";
/** Statuary bronze, brown where it is not green with age, and the grey-pink granite under it. */
const BRONZE = "#8f6c45";
const GRANITE = "#8c8886";
/** The dark inside of an opening in a wall. */
const OPENING = "#16181a";
/** The hands of every clock point to ten past four on a sunny afternoon. */
const CLOCK_TIME = { hours: 4, minutes: 10 };
/** Memorial Stadium: how high the seats rise, and the wall round the field. */
const STAND_HEIGHT_METERS = 24;
const FIELD_WALL_METERS = 1.5;
/** How deep one row of seats is, for the stripes of the rows. */
const SEAT_ROW_METERS = 0.9;
/** The stadium's colonnades: a column every this far along its east and west sides. */
const COLUMN_SPACING_METERS = 7;
/** How many points the stadium's rings are evened out to, for joining them with seats. */
const STADIUM_RING_POINTS = 180;
/** Carved names over the fronts of campus landmarks, in metres, and their floodlit glow. */
const NAME_PLATE_LONGEST_METERS = 16;
const NAME_PLATE_HEIGHT_METERS = 7;
const NAME_PLATE_NIGHT_GLOW = 0.5;
/** Clock faces glow a warm white at night, lit from behind as real tower clocks are. */
const CLOCK_LIGHT = "#fff1d6";
const CLOCK_NIGHT_GLOW = 1.3;

/** Shared materials, so the landmarks match each other and the buildings round them. */
interface Materials {
  whiteStone: MeshStandardMaterial;
  sandstone: MeshStandardMaterial;
  brick: MeshStandardMaterial;
  patina: MeshStandardMaterial;
  slate: MeshStandardMaterial;
  opening: MeshStandardMaterial;
  clockFace: MeshStandardMaterial;
}

/** A landmark that has been built, and what the rest of the game needs to know about it. */
export interface Landmarks {
  scenery: Group;
  /** Buildings, by their place in the world's list, that a landmark replaces entirely. */
  replaced: Set<number>;
  /** How high the top of a landmark at a place is, or 0 if there is none, for labels. */
  topAt(place: LngLat): number;
  /** Floodlights the carved names at night (1), or not by day (0). */
  setNight(amount: number): void;
}

/** The middle of a ring: the average of its points, leaving out the repeated last one. */
export function middleOf(ring: number[]): [number, number] {
  let east = 0;
  let north = 0;
  const points = ring.length / 2 - 1;
  for (let index = 0; index < points * 2; index += 2) {
    east += ring[index];
    north += ring[index + 1];
  }
  return [east / points, north / points];
}

/** The point of a ring that is furthest in a direction, given as [east, north]. */
export function cornerToward(ring: number[], direction: [number, number]): [number, number] {
  let best: [number, number] = [ring[0], ring[1]];
  let bestReach = -Infinity;
  for (let index = 0; index + 1 < ring.length; index += 2) {
    const reach = ring[index] * direction[0] + ring[index + 1] * direction[1];
    if (reach > bestReach) {
      bestReach = reach;
      best = [ring[index], ring[index + 1]];
    }
  }
  return best;
}

/**
 * Where a porch goes on the side of an outline that faces a direction, given as a unit
 * [east, north]: the middle of that side, how wide the building is across it, and the way
 * along it with the outside on the right.
 */
export function frontFacing(
  ring: number[],
  direction: [number, number],
): { middle: [number, number]; width: number; along: [number, number] } {
  const [middleEast, middleNorth] = middleOf(ring);
  const along: [number, number] = [-direction[1], direction[0]];
  let front = -Infinity;
  let [leftmost, rightmost] = [Infinity, -Infinity];
  for (let index = 0; index + 1 < ring.length; index += 2) {
    const [east, north] = [ring[index] - middleEast, ring[index + 1] - middleNorth];
    front = Math.max(front, east * direction[0] + north * direction[1]);
    const sideways = east * along[0] + north * along[1];
    [leftmost, rightmost] = [Math.min(leftmost, sideways), Math.max(rightmost, sideways)];
  }
  return {
    middle: [middleEast + direction[0] * front, middleNorth + direction[1] * front],
    width: rightmost - leftmost,
    along,
  };
}

/**
 * Where a ring is crossed by lines going out from a point inside it, at evenly spaced
 * angles anticlockwise from east, as flat [east, north, ...]. Two rings round the same point,
 * like the inside and outside of a stadium, can then be joined point by point, each pair on
 * the same line out from the middle.
 */
export function ringByAngle(ring: number[], middle: [number, number], count: number): number[] {
  const points: number[] = [];
  for (let sample = 0; sample < count; sample += 1) {
    const angle = (sample / count) * Math.PI * 2;
    const [rayEast, rayNorth] = [Math.cos(angle), Math.sin(angle)];
    // The nearest crossing of the line with any edge of the ring.
    let nearest = Infinity;
    for (let index = 0; index + 3 < ring.length; index += 2) {
      const [east0, north0, east1, north1] = ring.slice(index, index + 4);
      const edgeEast = east1 - east0;
      const edgeNorth = north1 - north0;
      const denominator = rayEast * edgeNorth - rayNorth * edgeEast;
      if (Math.abs(denominator) < 1e-9) {
        continue;
      }
      const toStartEast = east0 - middle[0];
      const toStartNorth = north0 - middle[1];
      const distance = (toStartEast * edgeNorth - toStartNorth * edgeEast) / denominator;
      const share = (toStartEast * rayNorth - toStartNorth * rayEast) / denominator;
      if (distance > 0 && share >= 0 && share <= 1 && distance < nearest) {
        nearest = distance;
      }
    }
    if (Number.isFinite(nearest)) {
      points.push(middle[0] + rayEast * nearest, middle[1] + rayNorth * nearest);
    }
  }
  return points;
}

/** A mesh that casts and catches shadows. */
function solid(geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A box whose faces have texture coordinates in metres, so stone shows at its real size. */
function boxInMeters(width: number, height: number, depth: number): BoxGeometry {
  const box = new BoxGeometry(width, height, depth);
  // The faces come in the order right, left, top, bottom, front, back, four corners each.
  const faceSizes = [
    [depth, height],
    [depth, height],
    [width, depth],
    [width, depth],
    [width, height],
    [width, height],
  ];
  const coordinates = box.getAttribute("uv");
  for (let vertex = 0; vertex < coordinates.count; vertex += 1) {
    const [across, up] = faceSizes[Math.floor(vertex / 4)];
    coordinates.setXY(vertex, coordinates.getX(vertex) * across, coordinates.getY(vertex) * up);
  }
  return box;
}

/** The outline of a round-topped opening, standing on the origin and facing +z. */
function archShape(width: number, height: number): Shape {
  const radius = width / 2;
  const shape = new Shape();
  shape.moveTo(-radius, 0);
  shape.lineTo(radius, 0);
  shape.lineTo(radius, height - radius);
  shape.absarc(0, height - radius, radius, 0, Math.PI, false);
  shape.lineTo(-radius, 0);
  return shape;
}

/** A clock face: pale with dark marks for the hours and hands at a fixed time. */
function createClockFace(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context) {
    const middle = size / 2;
    context.fillStyle = "#2b2b2b";
    context.fillRect(0, 0, size, size);
    context.fillStyle = "#f4f1e8";
    context.beginPath();
    context.arc(middle, middle, middle - 10, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#2b2b2b";
    context.lineCap = "round";
    // From twelve o'clock, clockwise, as a share of a full turn.
    const line = (turn: number, from: number, to: number, width: number): void => {
      const angle = turn * Math.PI * 2;
      context.lineWidth = width;
      context.beginPath();
      context.moveTo(middle + Math.sin(angle) * from, middle - Math.cos(angle) * from);
      context.lineTo(middle + Math.sin(angle) * to, middle - Math.cos(angle) * to);
      context.stroke();
    };
    for (let hour = 0; hour < 12; hour += 1) {
      line(hour / 12, middle - 34, middle - 18, hour % 3 === 0 ? 9 : 5);
    }
    const { hours, minutes } = CLOCK_TIME;
    line((hours + minutes / 60) / 12, 0, middle * 0.5, 10);
    line(minutes / 60, 0, middle * 0.75, 6);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Stripes for rows of seats, one light and one dark band per row. */
function createSeatRows(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    // Pale aluminium benches, and the dark gap below each one.
    context.fillStyle = "#c9c7c2";
    context.fillRect(0, 0, 4, 18);
    context.fillStyle = "#86837d";
    context.fillRect(0, 18, 4, 14);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  // Keeps the rows from shimmering into stripes when seen from far away at a low angle.
  texture.anisotropy = 8;
  return texture;
}

/** A clock on each of the four sides of a square, `halfWidth` from its middle. */
function addClockFaces(
  group: Group,
  materials: Materials,
  height: number,
  halfWidth: number,
  radius: number,
): void {
  for (let side = 0; side < 4; side += 1) {
    const angle = (side * Math.PI) / 2;
    const clock = new Mesh(new CircleGeometry(radius, 32), materials.clockFace);
    clock.position.set(
      Math.sin(angle) * (halfWidth + 0.05),
      height,
      Math.cos(angle) * (halfWidth + 0.05),
    );
    clock.rotation.y = angle;
    group.add(clock);
  }
}

/**
 * A Romanesque clock tower like Altgeld Hall's: a stone shaft, clocks, a belfry with arched
 * openings, and a steep slate roof with a pinnacle at each corner.
 */
function createClockTower(materials: Materials): Group {
  const tower = new Group();
  const width = 8.5;
  const shaft = 26;
  const belfry = 7;
  const cornice = 0.8;
  const shaftMesh = solid(boxInMeters(width, shaft, width), materials.sandstone);
  shaftMesh.position.y = shaft / 2;
  const lowerCornice = solid(
    new BoxGeometry(width + 0.8, cornice, width + 0.8),
    materials.whiteStone,
  );
  lowerCornice.position.y = shaft + cornice / 2;
  const belfryMesh = solid(boxInMeters(width, belfry, width), materials.sandstone);
  belfryMesh.position.y = shaft + cornice + belfry / 2;
  const top = shaft + cornice + belfry;
  const upperCornice = solid(
    new BoxGeometry(width + 0.8, cornice, width + 0.8),
    materials.whiteStone,
  );
  upperCornice.position.y = top + cornice / 2;
  tower.add(shaftMesh, lowerCornice, belfryMesh, upperCornice);

  // Two tall arched openings in each side of the belfry.
  const opening = new ShapeGeometry(archShape(1.7, 4.8));
  for (let side = 0; side < 4; side += 1) {
    const angle = (side * Math.PI) / 2;
    for (const offset of [-1.7, 1.7]) {
      const arch = new Mesh(opening, materials.opening);
      arch.position.set(
        Math.sin(angle) * (width / 2 + 0.03) + Math.cos(angle) * offset,
        shaft + cornice + 1.1,
        Math.cos(angle) * (width / 2 + 0.03) - Math.sin(angle) * offset,
      );
      arch.rotation.y = angle;
      tower.add(arch);
    }
  }
  addClockFaces(tower, materials, shaft - 3.5, width / 2, 2.4);

  const roofHeight = 12;
  const roofBase = top + cornice;
  // A four-sided cone, turned so its sides line up with the tower's.
  const roof = solid(
    new ConeGeometry(((width + 1) / 2) * Math.SQRT2, roofHeight, 4).rotateY(Math.PI / 4),
    materials.slate,
  );
  roof.position.y = roofBase + roofHeight / 2;
  tower.add(roof);
  for (const [east, south] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const pinnacle = solid(new ConeGeometry(0.6, 3.5, 6), materials.slate);
    pinnacle.position.set((east * width) / 2, roofBase + 1.75, (south * width) / 2);
    tower.add(pinnacle);
  }
  const finial = solid(new CylinderGeometry(0.08, 0.15, 3, 6), materials.slate);
  finial.position.y = roofBase + roofHeight + 1.2;
  tower.add(finial);
  return tower;
}

/** A dome on a round drum, crowned with a small lantern, like Foellinger Auditorium's. */
function createDome(radius: number, materials: Materials): Group {
  const dome = new Group();
  const drumHeight = 4.5;
  const drum = solid(new CylinderGeometry(radius, radius, drumHeight, 48), materials.whiteStone);
  drum.position.y = drumHeight / 2;
  const cornice = solid(
    new CylinderGeometry(radius + 0.5, radius + 0.5, 0.7, 48),
    materials.whiteStone,
  );
  cornice.position.y = drumHeight + 0.35;
  // The top half of a ball, a little flattened.
  const shell = solid(
    new SphereGeometry(radius, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    materials.patina,
  );
  shell.position.y = drumHeight + 0.7;
  shell.scale.y = 0.8;
  const shellTop = drumHeight + 0.7 + radius * 0.8;
  const lanternRadius = radius * 0.13;
  const lantern = solid(
    new CylinderGeometry(lanternRadius, lanternRadius * 1.1, 3, 16),
    materials.whiteStone,
  );
  lantern.position.y = shellTop + 1.2;
  const cap = solid(
    new SphereGeometry(lanternRadius * 1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    materials.patina,
  );
  cap.position.y = shellTop + 2.7;
  dome.add(drum, cornice, shell, lantern, cap);
  return dome;
}

/**
 * A white cupola with clocks, like the one on top of the Illini Union: a square base, an
 * eight-sided belfry, a small dome and a spire.
 */
function createCupola(materials: Materials): Group {
  const cupola = new Group();
  const base = solid(boxInMeters(7, 5, 7), materials.whiteStone);
  base.position.y = 2.5;
  const cornice = solid(new BoxGeometry(7.8, 0.5, 7.8), materials.whiteStone);
  cornice.position.y = 5.25;
  const belfry = solid(new CylinderGeometry(2.7, 2.9, 4, 8), materials.whiteStone);
  belfry.position.y = 7.5;
  const dome = solid(
    new SphereGeometry(2.9, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    materials.patina,
  );
  dome.position.y = 9.5;
  const spire = solid(new ConeGeometry(0.35, 4.5, 8), materials.patina);
  spire.position.y = 12.4 + 2.25;
  cupola.add(base, cornice, belfry, dome, spire);
  // Dark arched openings in four of the belfry's eight sides.
  const opening = new ShapeGeometry(archShape(1.3, 2.8));
  for (let side = 0; side < 4; side += 1) {
    const angle = (side * Math.PI) / 2;
    const arch = new Mesh(opening, materials.opening);
    arch.position.set(Math.sin(angle) * 2.66, 5.9, Math.cos(angle) * 2.66);
    arch.rotation.y = angle;
    cupola.add(arch);
  }
  addClockFaces(cupola, materials, 2.6, 3.5, 1.8);
  return cupola;
}

/**
 * A classical porch of white columns under a triangular pediment, its back against a wall.
 * Seen from outside, the wall runs left to right along local x and the porch stands out
 * towards +z.
 */
function createPortico(width: number, height: number, materials: Materials): Group {
  const portico = new Group();
  const depth = 4.5;
  const columns = Math.max(4, Math.round(width / 3.2));
  const columnGeometry = new CylinderGeometry(0.42, 0.5, height, 16);
  for (let column = 0; column < columns; column += 1) {
    const mesh = solid(columnGeometry, materials.whiteStone);
    mesh.position.set(
      -width / 2 + 0.8 + (column * (width - 1.6)) / (columns - 1),
      height / 2,
      depth - 0.8,
    );
    portico.add(mesh);
  }
  const beam = solid(boxInMeters(width, 1.3, depth), materials.whiteStone);
  beam.position.set(0, height + 0.65, depth / 2);
  const gable = new Shape();
  gable.moveTo(-width / 2, 0);
  gable.lineTo(width / 2, 0);
  gable.lineTo(0, width * 0.17);
  gable.lineTo(-width / 2, 0);
  const pediment = solid(
    new ExtrudeGeometry(gable, { depth, bevelEnabled: false }),
    materials.whiteStone,
  );
  pediment.position.y = height + 1.3;
  const steps = solid(boxInMeters(width + 2, 0.6, depth + 1.6), materials.whiteStone);
  steps.position.set(0, 0.3, (depth + 1.6) / 2);
  portico.add(beam, pediment, steps);
  return portico;
}

/**
 * A strip of wall following a closed line of points, from one height to another. `outward`
 * moves it that far to the right of the line, which for an anticlockwise ring is outside.
 */
function ringWall(points: number[], bottom: number, top: number, outward = 0): BufferGeometry {
  const count = points.length / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let travelled = 0;
  for (let index = 0; index <= count; index += 1) {
    const here = index % count;
    const before = (here + count - 1) % count;
    const after = (here + 1) % count;
    const alongEast = points[after * 2] - points[before * 2];
    const alongNorth = points[after * 2 + 1] - points[before * 2 + 1];
    const alongLength = Math.hypot(alongEast, alongNorth) || 1;
    const east = points[here * 2] + (alongNorth / alongLength) * outward;
    const north = points[here * 2 + 1] - (alongEast / alongLength) * outward;
    if (index > 0) {
      const previous = (index - 1) % count;
      travelled += Math.hypot(
        points[here * 2] - points[previous * 2],
        points[here * 2 + 1] - points[previous * 2 + 1],
      );
    }
    positions.push(east, bottom, -north, east, top, -north);
    uvs.push(travelled, bottom, travelled, top);
    if (index > 0) {
      const first = (index - 1) * 2;
      indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Memorial Stadium: seats rising from the wall round the field up to the outer wall, a
 * brick outer wall with a white band along its top, and colonnades along its east and west
 * sides. It is built between the outline and the courtyard of the stadium's mapped shape,
 * or not at all, returning null, if that shape cannot be built from.
 */
function createStadium(building: Building, materials: Materials): Group | null {
  const stadium = new Group();
  // Both rings are measured along the same lines out from the middle of the field.
  const field = middleOf(building.rings[1]);
  const outer = ringByAngle(building.rings[0], field, STADIUM_RING_POINTS);
  const inner = ringByAngle(building.rings[1], field, STADIUM_RING_POINTS);
  // A ring with a part that cannot be seen straight from the middle cannot be joined.
  if (outer.length !== STADIUM_RING_POINTS * 2 || inner.length !== STADIUM_RING_POINTS * 2) {
    return null;
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let travelled = 0;
  for (let index = 0; index <= STADIUM_RING_POINTS; index += 1) {
    const here = (index % STADIUM_RING_POINTS) * 2;
    const [innerEast, innerNorth] = [inner[here], inner[here + 1]];
    const [outerEast, outerNorth] = [outer[here], outer[here + 1]];
    if (index > 0) {
      const previous = ((index - 1) % STADIUM_RING_POINTS) * 2;
      travelled += Math.hypot(outerEast - outer[previous], outerNorth - outer[previous + 1]);
    }
    const slope = Math.hypot(
      Math.hypot(outerEast - innerEast, outerNorth - innerNorth),
      STAND_HEIGHT_METERS - FIELD_WALL_METERS,
    );
    positions.push(
      innerEast,
      FIELD_WALL_METERS,
      -innerNorth,
      outerEast,
      STAND_HEIGHT_METERS,
      -outerNorth,
    );
    uvs.push(travelled, 0, travelled, slope / SEAT_ROW_METERS);
    if (index > 0) {
      const first = (index - 1) * 2;
      indices.push(first, first + 2, first + 1, first + 1, first + 2, first + 3);
    }
  }
  const seats = new BufferGeometry();
  seats.setAttribute("position", new Float32BufferAttribute(positions, 3));
  seats.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  seats.setIndex(indices);
  seats.computeVertexNormals();
  stadium.add(
    solid(
      seats,
      new MeshStandardMaterial({ map: createSeatRows(), roughness: 0.6, side: DoubleSide }),
    ),
  );

  const doubleSided = (material: MeshStandardMaterial): MeshStandardMaterial => {
    const copy = material.clone();
    copy.side = DoubleSide;
    return copy;
  };
  const brick = doubleSided(materials.brick);
  const whiteStone = doubleSided(materials.whiteStone);
  const bandBottom = STAND_HEIGHT_METERS - 2.5;
  stadium.add(
    solid(ringWall(outer, 0, STAND_HEIGHT_METERS + 1.5), brick),
    solid(ringWall(outer, bandBottom, STAND_HEIGHT_METERS + 1.8, 0.4), whiteStone),
    solid(ringWall(inner, 0, FIELD_WALL_METERS), doubleSided(materials.slate)),
  );

  // Columns stand in front of the wall wherever it faces east or west.
  const spots: [number, number][] = [];
  let sinceLastColumn = COLUMN_SPACING_METERS;
  for (let index = 0; index < STADIUM_RING_POINTS; index += 1) {
    const here = index * 2;
    const after = ((index + 1) % STADIUM_RING_POINTS) * 2;
    const stepEast = outer[after] - outer[here];
    const stepNorth = outer[after + 1] - outer[here + 1];
    const step = Math.hypot(stepEast, stepNorth) || 1;
    sinceLastColumn += step;
    // Outside is to the right of the way round: (north, -east).
    const outwardEast = stepNorth / step;
    if (Math.abs(outwardEast) > 0.75 && sinceLastColumn >= COLUMN_SPACING_METERS) {
      spots.push([outer[here] + outwardEast * 1.6, outer[here + 1] - (stepEast / step) * 1.6]);
      sinceLastColumn = 0;
    }
  }
  const columns = new InstancedMesh(
    new CylinderGeometry(0.75, 0.85, 1, 16),
    materials.whiteStone,
    spots.length,
  );
  const placement = new Matrix4();
  spots.forEach(([east, north], index) => {
    placement.compose(
      new Vector3(east, bandBottom / 2, -north),
      new Quaternion(),
      new Vector3(1, bandBottom, 1),
    );
    columns.setMatrixAt(index, placement);
  });
  columns.castShadow = true;
  columns.receiveShadow = true;
  stadium.add(columns);
  return stadium;
}

/** Turns a group so its local x axis runs along a direction given as [east, north]. */
function turnAlong(group: Group, along: [number, number]): void {
  group.rotation.y = Math.atan2(along[1], along[0]);
}

/**
 * Builds the campus landmarks that make the place recognisable, on top of or in place of
 * their mapped buildings: Altgeld Hall's clock tower, Foellinger Auditorium's dome and porch,
 * the Illini Union's cupola and porch, Memorial Stadium's seats and colonnades, and the Alma
 * Mater statue in her plaza at Green and Wright.
 */
export function createLandmarks(world: World, surfaces: Surfaces): Landmarks {
  const materials: Materials = {
    whiteStone: surfaceMaterial(surfaces.stone, WHITE_STONE),
    sandstone: surfaceMaterial(surfaces.stone, "#e9c9ad"),
    brick: surfaceMaterial(surfaces.brick),
    patina: new MeshStandardMaterial({ color: PATINA, metalness: 0.5, roughness: 0.45 }),
    slate: new MeshStandardMaterial({ color: SLATE, roughness: 0.55 }),
    opening: new MeshStandardMaterial({ color: OPENING, roughness: 0.9 }),
    clockFace: new MeshStandardMaterial({
      map: createClockFace(),
      emissive: CLOCK_LIGHT,
      emissiveIntensity: 0,
      roughness: 0.5,
    }),
  };
  // At night the stone and brick are floodlit and the clock faces lit from behind.
  const nightUniforms = createNightUniforms();
  for (const material of [materials.whiteStone, materials.sandstone, materials.brick]) {
    floodlightAtNight(material, nightUniforms);
  }
  materials.clockFace.emissiveMap = materials.clockFace.map;
  const scenery = new Group();
  const replaced = new Set<number>();
  const tops: { building: Building; top: number }[] = [];

  /** The mapped building at a landmark, and its place in the world's list. */
  const buildingAt = (
    id: string,
  ): { building: Building; index: number; spot: [number, number] } | null => {
    const place = CAMPUS_PLACES.find((candidate) => candidate.id === id);
    if (!place) {
      return null;
    }
    const { east, north } = world.toLocal(place.location);
    const index = world.buildings.findIndex((building) =>
      isInsideRing(building.rings[0], east, north),
    );
    return index < 0 ? null : { building: world.buildings[index], index, spot: [east, north] };
  };
  const placeOnRoof = (group: Group, spot: [number, number], height: number): void => {
    group.position.set(spot[0], height, -spot[1]);
    scenery.add(group);
  };
  /** A porch in the middle of the side of a building that faces a direction. */
  const addPorch = (building: Building, facing: [number, number]): void => {
    const front = frontFacing(building.rings[0], facing);
    const height = Math.min(building.height - 2.6, 11);
    const portico = createPortico(Math.min(front.width * 0.45, 24), height, materials);
    turnAlong(portico, front.along);
    placeOnRoof(portico, front.middle, 0);
  };

  const altgeld = buildingAt("altgeld-hall");
  if (altgeld) {
    // The tower rises from the corner nearest the Quad and Green Street.
    const outline = altgeld.building.rings[0];
    const [middleEast, middleNorth] = middleOf(outline);
    const [cornerEast, cornerNorth] = cornerToward(outline, [Math.SQRT1_2, -Math.SQRT1_2]);
    const inward = Math.hypot(middleEast - cornerEast, middleNorth - cornerNorth) || 1;
    const tower = createClockTower(materials);
    placeOnRoof(
      tower,
      [
        cornerEast + ((middleEast - cornerEast) / inward) * 5,
        cornerNorth + ((middleNorth - cornerNorth) / inward) * 5,
      ],
      0,
    );
    tops.push({ building: altgeld.building, top: 48 });
  }

  const foellinger = buildingAt("foellinger-auditorium");
  if (foellinger) {
    const { building, spot } = foellinger;
    const radius = 14;
    placeOnRoof(createDome(radius, materials), spot, building.height);
    // Its porch faces north, up the Quad towards the Union.
    addPorch(building, [0, 1]);
    tops.push({ building, top: building.height + 5.2 + radius * 0.8 + 3 });
  }

  const union = buildingAt("illini-union");
  if (union) {
    const { building, spot } = union;
    placeOnRoof(createCupola(materials), spot, building.height);
    // Its porch faces south, down the Quad towards Foellinger.
    addPorch(building, [0, -1]);
    tops.push({ building, top: building.height + 17 });
  }

  // The Alma Mater in her plaza at Green and Wright, facing Green Street, floodlit at night.
  const bronze = new MeshStandardMaterial({ color: BRONZE, metalness: 0.6, roughness: 0.5 });
  floodlightAtNight(bronze, nightUniforms);
  weatherBronze(bronze);
  const granite = new MeshStandardMaterial({ color: GRANITE, roughness: 0.62, metalness: 0 });
  floodlightAtNight(granite, nightUniforms);
  const almaMater = createAlmaMater({ bronze, granite });
  const statueSpot = world.toLocal(ALMA_MATER.location);
  almaMater.position.set(statueSpot.east, 0, -statueSpot.north);
  // Facing north is facing -z, the way she is built; turned clockwise for any other heading.
  almaMater.rotation.y = (-ALMA_MATER.facingDegrees * Math.PI) / 180;
  scenery.add(almaMater);

  const stadium = buildingAt("memorial-stadium");
  const bowl =
    stadium && stadium.building.rings.length > 1
      ? createStadium(stadium.building, materials)
      : null;
  if (stadium && bowl) {
    scenery.add(bowl);
    replaced.add(stadium.index);
    tops.push({ building: stadium.building, top: STAND_HEIGHT_METERS + 2 });
  }

  // A carved name on every campus landmark, on the side that faces the street it is reached
  // from, as the real buildings have their names cut in stone over the door.
  const plateMaterials: MeshStandardMaterial[] = [];
  for (const place of CAMPUS_PLACES) {
    const found = buildingAt(place.id);
    if (!found || replaced.has(found.index)) {
      continue;
    }
    const { building } = found;
    const middle = middleOf(building.rings[0]);
    const street = world.toLocal(place.dropOff);
    const toStreet = Math.hypot(street.east - middle[0], street.north - middle[1]) || 1;
    const front = frontFacing(building.rings[0], [
      (street.east - middle[0]) / toStreet,
      (street.north - middle[1]) / toStreet,
    ]);
    const width = Math.min(front.width * 0.6, NAME_PLATE_LONGEST_METERS);
    const plateMaterial = new MeshStandardMaterial({
      map: createNamePlate(place.name),
      emissive: "#ffe9c4",
      emissiveMap: null,
      emissiveIntensity: 0,
      roughness: 0.8,
    });
    plateMaterials.push(plateMaterial);
    const plate = new Mesh(new PlaneGeometry(width, width / 8), plateMaterial);
    plate.position.set(0, Math.min(building.height - 2, NAME_PLATE_HEIGHT_METERS), 0.25);
    const holder = new Group();
    holder.add(plate);
    turnAlong(holder, front.along);
    placeOnRoof(holder, front.middle, 0);
  }

  return {
    scenery,
    replaced,
    topAt(place) {
      const { east, north } = world.toLocal(place);
      const fromStatue = [east - statueSpot.east, north - statueSpot.north];
      if (
        Math.abs(fromStatue[0]) <= ALMA_MATER.baseWidth / 2 &&
        Math.abs(fromStatue[1]) <= ALMA_MATER.baseDepth / 2
      ) {
        return ALMA_MATER.topMeters;
      }
      const landmark = tops.find(({ building }) => isInsideRing(building.rings[0], east, north));
      return landmark?.top ?? 0;
    },
    setNight(amount) {
      nightUniforms.night.value = amount;
      materials.clockFace.emissiveIntensity = amount * CLOCK_NIGHT_GLOW;
      for (const material of plateMaterials) {
        material.emissiveMap = material.map;
        material.emissiveIntensity = amount * NAME_PLATE_NIGHT_GLOW;
      }
    },
  };
}
