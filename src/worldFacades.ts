import { ShapeUtils, Vector2 } from "three";
import {
  addBlock,
  addLedge,
  addPanel,
  addQuad,
  addTriangle,
  showPictureOnPanel,
  type MeshData,
} from "./meshData";
import { pushUpwardTriangle } from "./meshWinding";
import type { PitchedShape } from "./roofPlan";
import { BLADE_COLUMNS, BLADE_ROWS, BLADE_WORDS, SHOP_NAMES, signArea } from "./signs";
import type { Building, Road } from "./worldData";

/**
 * The details that make buildings look like the real ones. From photos and descriptions of
 * the campus (2026-10-19): the historic campus buildings are Georgian Revival, massive red
 * brick with horizontal limestone trim, steep roofs and chimneys; Green Street mixes boxy
 * modern towers with low-rise shops whose fronts line the pavement.
 */

/** How a building's walls are dressed. */
export type FacadeStyle = "plain" | "georgian" | "tower" | "modern";

/** Buildings this tall or taller, if not campus buildings, are modern towers. */
export const TOWER_HEIGHT_METERS = 30;
/** Campus buildings up to this height get a steep slate roof, as the old ones have. */
const TALLEST_PITCHED_METERS = 26;
/** How steep a pitched roof is: rise for every metre in from the eaves. */
const ROOF_PITCH = 0.85;
const DEEPEST_ROOF_METERS = 7;
const SHALLOWEST_ROOF_METERS = 2.5;
/** Houses up to this height get a pitched shingle roof; their roofs can be smaller. */
const TALLEST_PITCHED_HOUSE_METERS = 13;
const SHALLOWEST_HOUSE_ROOF_METERS = 1.4;
/** A tower's stepped top: how far in from its walls, and how tall; and its antenna. */
const CROWN_INSET_METERS = 4;
const CROWN_HEIGHT_METERS = 5;
const ANTENNA_HEIGHT_METERS = 14;
/** A neon strip: how tall, and how far it stands out from the wall. */
const NEON_STRIP_METERS = 0.28;
/** Upright signs sticking out from shopfronts over the awnings, on this share of shops. */
const BLADE_SHARE = 0.45;
const BLADE = { bottom: 3.6, top: 6.8, from: 0.12, to: 1.0 };
/** A shop door's frame: how wide, how tall, how thick its bars, and how far out from the wall. */
const SHOP_DOOR = { width: 1.2, height: 2.3, bar: 0.09, out: 0.14 };
/** A tower's crown of lights: two bands round its top, this tall. */
const CROWN_LIGHT_METERS = 0.35;
/** Light strips up a building's corners stand this far out and are this wide. */
const CORNER_STRIP = { out: 0.12, width: 0.16 };
/** Limestone bands on Georgian walls: at the foot, above the ground floor, and at the top. */
const BASE_COURSE_METERS = 0.9;
const BELT_COURSE_METERS = 0.35;
const CORNICE_METERS = 0.7;
const CORNICE_DEPTH_METERS = 0.3;
/** Shopfronts: the awning's top and bottom edges, how far it reaches, and the sign above. */
const AWNING_TOP_METERS = 3.15;
const AWNING_BOTTOM_METERS = 2.55;
const AWNING_REACH_METERS = 1.3;
const SIGN_BOTTOM_METERS = 3.25;
const SIGN_TOP_METERS = 3.95;
/** Shopfronts are split into shops about this wide, each with its own sign. */
const SHOP_UNIT_METERS = 8;
/** A sign board's width: its picture is four times as wide as it is tall. */
const SIGN_BOARD_WIDTH_METERS = 3.6;
/** A wall counts as facing a main street if one is within this distance in front of it. */
const MAIN_STREET_REACH_METERS = 22;
const MAIN_STREET_GRID_METERS = 40;

/**
 * Campus buildings this far north of the map's middle are on the engineering campus, round
 * Grainger and Siebel, where most are modern glass, steel and brick rather than Georgian.
 */
export const ENGINEERING_CAMPUS_NORTH_METERS = 500;

export function facadeStyleOf(building: Building, north = 0): FacadeStyle {
  if (building.kind === "campus") {
    return north > ENGINEERING_CAMPUS_NORTH_METERS ? "modern" : "georgian";
  }
  return building.height >= TOWER_HEIGHT_METERS ? "tower" : "plain";
}

/**
 * The outline of a ring moved inward by a distance, keeping every edge parallel to its
 * original. Null if that cannot be done cleanly, as when a narrow wing would fold over.
 */
export function insetRing(ring: number[], distance: number): number[] | null {
  const points: [number, number][] = [];
  for (let index = 0; index + 3 < ring.length; index += 2) {
    points.push([ring[index], ring[index + 1]]);
  }
  const count = points.length;
  if (count < 3) {
    return null;
  }
  let signedArea = 0;
  points.forEach(([east, north], index) => {
    const [nextEast, nextNorth] = points[(index + 1) % count];
    signedArea += east * nextNorth - nextEast * north;
  });
  // Inward is to the left of travel round an anticlockwise ring, and to the right otherwise.
  const side = signedArea > 0 ? 1 : -1;
  const inwardOf = (from: [number, number], to: [number, number]): [number, number] => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [(-side * (to[1] - from[1])) / length, (side * (to[0] - from[0])) / length];
  };
  const inset: [number, number][] = [];
  for (let index = 0; index < count; index += 1) {
    const before = points[(index + count - 1) % count];
    const here = points[index];
    const after = points[(index + 1) % count];
    const inwardBefore = inwardOf(before, here);
    const inwardAfter = inwardOf(here, after);
    let [mitreEast, mitreNorth] = [
      inwardBefore[0] + inwardAfter[0],
      inwardBefore[1] + inwardAfter[1],
    ];
    const mitreLength = Math.hypot(mitreEast, mitreNorth);
    if (mitreLength < 1e-6) {
      return null;
    }
    [mitreEast, mitreNorth] = [mitreEast / mitreLength, mitreNorth / mitreLength];
    const reach = distance / (mitreEast * inwardAfter[0] + mitreNorth * inwardAfter[1]);
    if (!Number.isFinite(reach) || reach > distance * 3 || reach < 0) {
      return null;
    }
    inset.push([here[0] + mitreEast * reach, here[1] + mitreNorth * reach]);
  }
  // Every edge must still point the way it did, or the outline has folded over itself.
  for (let index = 0; index < count; index += 1) {
    const [east0, north0] = points[index];
    const [east1, north1] = points[(index + 1) % count];
    const [insetEast0, insetNorth0] = inset[index];
    const [insetEast1, insetNorth1] = inset[(index + 1) % count];
    const sameWay =
      (east1 - east0) * (insetEast1 - insetEast0) + (north1 - north0) * (insetNorth1 - insetNorth0);
    if (sameWay <= 0) {
      return null;
    }
  }
  const flat = inset.flat();
  return [...flat, flat[0], flat[1]];
}

/**
 * A steep roof sloping up on every side from the top of the walls, with a flat ridge where
 * the slopes meet, and two brick chimneys. Returns its shape, for its gutters, caps and
 * dormers (roofPlan.ts), or null, adding nothing, if the outline is too awkward for one, in
 * which case the building keeps its flat roof.
 */
export function addPitchedRoof(
  roof: MeshData,
  chimneys: MeshData,
  building: Building,
): PitchedShape | null {
  const { height, rings, kind } = building;
  const isHouse = kind === "home";
  const tallest = isHouse ? TALLEST_PITCHED_HOUSE_METERS : TALLEST_PITCHED_METERS;
  if ((kind !== "campus" && !isHouse) || height > tallest || rings.length > 1) {
    return null;
  }
  const outline = rings[0];
  let twiceArea = 0;
  for (let index = 0; index + 3 < outline.length; index += 2) {
    twiceArea += outline[index] * outline[index + 3] - outline[index + 2] * outline[index + 1];
  }
  // A house's roof reaches further in for its size, almost to a point, as real ones do.
  const size = Math.sqrt(Math.abs(twiceArea) / 2);
  const depth = Math.min(DEEPEST_ROOF_METERS, isHouse ? size / 2.4 : size / 4);
  const shallowest = isHouse ? SHALLOWEST_HOUSE_ROOF_METERS : SHALLOWEST_ROOF_METERS;
  let ridge: number[] | null = null;
  let usedDepth = depth;
  for (const tryDepth of [depth, depth * 0.8, depth * 0.6]) {
    if (tryDepth >= shallowest) {
      ridge = insetRing(outline, tryDepth);
      usedDepth = tryDepth;
      if (ridge) {
        break;
      }
    }
  }
  if (!ridge) {
    return null;
  }
  const top = height + usedDepth * ROOF_PITCH;
  for (let index = 0; index + 3 < outline.length; index += 2) {
    const [east0, north0, east1, north1] = outline.slice(index, index + 4);
    const [ridgeEast0, ridgeNorth0, ridgeEast1, ridgeNorth1] = ridge.slice(index, index + 4);
    addQuad(
      roof,
      [
        [east0, height, north0],
        [east1, height, north1],
        [ridgeEast1, top, ridgeNorth1],
        [ridgeEast0, top, ridgeNorth0],
      ],
      [0, 1, 0],
    );
  }
  const ridgePoints: Vector2[] = [];
  for (let index = 0; index + 3 < ridge.length; index += 2) {
    ridgePoints.push(new Vector2(ridge[index], ridge[index + 1]));
  }
  const firstVertex = roof.positions.length / 3;
  for (const point of ridgePoints) {
    roof.positions.push(point.x, top, -point.y);
    roof.normals.push(0, 1, 0);
    roof.uvs.push(point.x, point.y);
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(ridgePoints, [])) {
    pushUpwardTriangle(
      roof.positions,
      roof.indices,
      firstVertex + a,
      firstVertex + b,
      firstVertex + c,
    );
  }
  // Chimneys standing on the ridge: two on a campus building, one on a house.
  const corners = building.kind === "home" ? [0] : [0, Math.floor(ridgePoints.length / 2)];
  for (const corner of corners) {
    const { x, y } = ridgePoints[corner];
    addChimney(chimneys, x, y, top - 1, top + 1.8);
  }
  return { outline, ridge, eave: height, top };
}

function addChimney(
  data: MeshData,
  east: number,
  north: number,
  bottom: number,
  top: number,
  half = 0.6,
): void {
  const corners: [number, number][] = [
    [east - half, north - half],
    [east + half, north - half],
    [east + half, north + half],
    [east - half, north + half],
  ];
  const outwards: [number, number][] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  corners.forEach((from, side) => {
    addPanel(data, from, corners[(side + 1) % 4], bottom, top, outwards[side]);
  });
  addQuad(
    data,
    corners.map(([cornerEast, cornerNorth]) => [cornerEast, top, cornerNorth]),
    [0, 1, 0],
  );
}

/**
 * A tower's stepped top: a smaller storey set back from the walls, its roof, and an antenna
 * on top, as the tall towers on Green Street have plant rooms and masts. Returns the top's
 * outline and height, for what stands on it, or null if the tower's outline is too awkward
 * to step in.
 */
export function addTowerCrown(
  walls: MeshData,
  roof: MeshData,
  antenna: MeshData,
  building: Building,
  crownLights?: MeshData,
): { ring: number[]; top: number } | null {
  const outline = building.rings[0];
  const crown = insetRing(outline, CROWN_INSET_METERS);
  if (!crown) {
    return null;
  }
  const bottom = building.height;
  const top = bottom + CROWN_HEIGHT_METERS;
  const isAnticlockwiseRing = signedTwiceArea(crown) > 0;
  const points: Vector2[] = [];
  for (let index = 0; index + 3 < crown.length; index += 2) {
    const [east0, north0, east1, north1] = crown.slice(index, index + 4);
    const length = Math.hypot(east1 - east0, north1 - north0) || 1;
    const sign = isAnticlockwiseRing ? 1 : -1;
    const outward: [number, number] = [
      (sign * (north1 - north0)) / length,
      (-sign * (east1 - east0)) / length,
    ];
    addPanel(walls, [east0, north0], [east1, north1], bottom, top, outward);
    if (crownLights) {
      // Bands of lights round the crown, which glow and change colour at night.
      for (const height of [top - 0.25, bottom + 0.9]) {
        addBand(
          crownLights,
          [east0, north0],
          [east1, north1],
          outward,
          height - CROWN_LIGHT_METERS,
          height,
          0.08,
        );
      }
    }
    points.push(new Vector2(east0, north0));
  }
  const firstVertex = roof.positions.length / 3;
  for (const point of points) {
    roof.positions.push(point.x, top, -point.y);
    roof.normals.push(0, 1, 0);
    roof.uvs.push(point.x, point.y);
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(points, [])) {
    pushUpwardTriangle(
      roof.positions,
      roof.indices,
      firstVertex + a,
      firstVertex + b,
      firstVertex + c,
    );
  }
  const middle = points
    .reduce((sum, point) => sum.add(point), new Vector2())
    .divideScalar(points.length);
  addChimney(antenna, middle.x, middle.y, top, top + ANTENNA_HEIGHT_METERS, 0.18);
  return { ring: crown, top };
}

function signedTwiceArea(ring: number[]): number {
  let twiceArea = 0;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    twiceArea += ring[index] * ring[index + 3] - ring[index + 2] * ring[index + 1];
  }
  return twiceArea;
}

/**
 * Light strips up every corner of a building's outline, from `bottom` to `top`, standing a
 * little out from the corner so they can be seen from either side.
 */
export function addCornerStrips(
  strips: MeshData,
  ring: number[],
  bottom: number,
  top: number,
): void {
  const corners = ring.length / 2 - 1;
  const sign = signedTwiceArea(ring) > 0 ? 1 : -1;
  for (let corner = 0; corner < corners; corner += 1) {
    const before = ((corner - 1 + corners) % corners) * 2;
    const here = corner * 2;
    const after = ((corner + 1) % corners) * 2;
    // The way out from the corner: between the two walls' outward directions.
    const out = (
      east0: number,
      north0: number,
      east1: number,
      north1: number,
    ): [number, number] => {
      const length = Math.hypot(east1 - east0, north1 - north0) || 1;
      return [(sign * (north1 - north0)) / length, (-sign * (east1 - east0)) / length];
    };
    const outBefore = out(ring[before], ring[before + 1], ring[here], ring[here + 1]);
    const outAfter = out(ring[here], ring[here + 1], ring[after], ring[after + 1]);
    const middle = [outBefore[0] + outAfter[0], outBefore[1] + outAfter[1]];
    const length = Math.hypot(middle[0], middle[1]);
    if (length < 0.5) {
      // Nearly straight on: not a corner anyone would light.
      continue;
    }
    const outward: [number, number] = [middle[0] / length, middle[1] / length];
    const across: [number, number] = [-outward[1], outward[0]];
    const centre = [
      ring[here] + outward[0] * CORNER_STRIP.out,
      ring[here + 1] + outward[1] * CORNER_STRIP.out,
    ];
    const half = CORNER_STRIP.width / 2;
    addPanel(
      strips,
      [centre[0] - across[0] * half, centre[1] - across[1] * half],
      [centre[0] + across[0] * half, centre[1] + across[1] * half],
      bottom,
      top,
      outward,
    );
  }
}

/** A neon strip along the top of a wall, which glows at night. */
export function addNeonStrip(
  strips: MeshData,
  from: [number, number],
  to: [number, number],
  outward: [number, number],
  height: number,
): void {
  addBand(strips, from, to, outward, height - NEON_STRIP_METERS, height, 0.1);
}

/** A band of a wall standing slightly proud of it, a little longer to close the corners. */
function addBand(
  data: MeshData,
  from: [number, number],
  to: [number, number],
  outward: [number, number],
  bottom: number,
  top: number,
  standOut: number,
): void {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const along = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const shift = (point: [number, number], sign: number): [number, number] => [
    point[0] + outward[0] * standOut + along[0] * standOut * sign,
    point[1] + outward[1] * standOut + along[1] * standOut * sign,
  ];
  const start = shift(from, -1);
  const end = shift(to, 1);
  addPanel(data, start, end, bottom, top, outward);
  // The band's top, back to the wall, so it does not look paper-thin from above.
  addQuad(
    data,
    [
      [start[0], top, start[1]],
      [end[0], top, end[1]],
      [to[0], top, to[1]],
      [from[0], top, from[1]],
    ],
    [0, 1, 0],
  );
}

/**
 * Limestone trim on a Georgian wall: a base course at the foot, a belt course above the
 * ground floor, and a cornice along the top. A tower gets a pale floor band at every storey.
 */
export function addTrim(
  trim: MeshData,
  from: [number, number],
  to: [number, number],
  outward: [number, number],
  building: Building,
  style: FacadeStyle,
  floorHeight: number,
  hasCornice = false,
): void {
  const { height } = building;
  if (style === "georgian") {
    addBand(trim, from, to, outward, 0, BASE_COURSE_METERS, 0.06);
    if (height > floorHeight * 2) {
      addBand(
        trim,
        from,
        to,
        outward,
        floorHeight - 0.2,
        floorHeight - 0.2 + BELT_COURSE_METERS,
        0.07,
      );
    }
    addBand(trim, from, to, outward, height - CORNICE_METERS, height, CORNICE_DEPTH_METERS);
  } else if (style === "tower") {
    for (let floor = floorHeight; floor < height - 1; floor += floorHeight) {
      addBand(trim, from, to, outward, floor - 0.25, floor + 0.15, 0.08);
    }
  } else if (style === "plain" && hasCornice) {
    addBand(trim, from, to, outward, height - 0.45, height, 0.18);
  }
}

/** Dark steel bands between the floors of a modern building's glass walls. */
export function addSteelBands(
  steel: MeshData,
  from: [number, number],
  to: [number, number],
  outward: [number, number],
  height: number,
  floorHeight: number,
): void {
  for (let floor = floorHeight; floor < height - 0.5; floor += floorHeight) {
    addBand(steel, from, to, outward, floor - 0.45, floor + 0.2, 0.06);
  }
  addBand(steel, from, to, outward, height - 0.6, height, 0.12);
}

/** A rectangle on the ground plan in front of a wall: how far along it, how wide, how deep. */
function frontRectangle(
  wall: { from: [number, number]; along: [number, number]; outward: [number, number] },
  middle: number,
  width: number,
  nearOut: number,
  farOut: number,
): [number, number][] {
  const at = (distance: number, out: number): [number, number] => [
    wall.from[0] + wall.along[0] * distance + wall.outward[0] * out,
    wall.from[1] + wall.along[1] * distance + wall.outward[1] * out,
  ];
  return [
    at(middle - width / 2, nearOut),
    at(middle + width / 2, nearOut),
    at(middle + width / 2, farOut),
    at(middle - width / 2, farOut),
  ];
}

/** Where a building's entrance goes and what it is like. */
export interface EntranceParts {
  doors: MeshData;
  trim: MeshData;
  steps: MeshData;
  steel: MeshData;
  columns: MeshData;
  /** A lamp over each door, lit at night. */
  lamps: MeshData;
}

/** A door the player can go in by: its middle on the ground and the way out of it. */
export interface DoorSpot {
  east: number;
  north: number;
  outward: [number, number];
}

/** A shop's door: where it is, and which of the made-up shop names the shop has. */
export interface ShopDoor extends DoorSpot {
  name: number;
}

/** A major hall is a Georgian campus building this big on the ground, and gets a porch of columns. */
const MAJOR_HALL_SQUARE_METERS = 1800;

/**
 * A building's front entrance, in the middle of a wall: a door, its surround, steps up to it,
 * and by style, a steel canopy (modern buildings and towers), a stone surround (Georgian), or
 * on a major Georgian hall, a porch of limestone columns.
 */
export function addEntrance(
  parts: EntranceParts,
  wall: { from: [number, number]; to: [number, number]; outward: [number, number] },
  style: FacadeStyle,
  building: Building,
): DoorSpot | null {
  const length = Math.hypot(wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]);
  if (length < 4) {
    return null;
  }
  const along: [number, number] = [
    (wall.to[0] - wall.from[0]) / length,
    (wall.to[1] - wall.from[1]) / length,
  ];
  const placed = { from: wall.from, along, outward: wall.outward };
  const middle = length / 2;
  const isGrand = style === "georgian" || style === "modern";
  const doorWidth = isGrand ? 2.6 : building.kind === "home" ? 1.0 : 1.8;
  const doorHeight = isGrand ? 2.9 : 2.3;
  const steps = building.kind === "home" ? 1 : isGrand ? 3 : 2;
  const stepHeight = 0.15;
  const floor = steps * stepHeight;
  const door = frontRectangle(placed, middle, doorWidth, 0.06, 0.06);
  addPanel(parts.doors, door[0], door[1], floor, floor + doorHeight, wall.outward);
  // The surround: stone round a Georgian door, a plain frame round the others.
  const surround = frontRectangle(placed, middle, doorWidth + (isGrand ? 0.9 : 0.3), 0.04, 0.04);
  addPanel(
    parts.trim,
    surround[0],
    surround[1],
    floor - 0.05,
    floor + doorHeight + (isGrand ? 0.6 : 0.15),
    wall.outward,
  );
  // A lamp over the door, so it can be found at night.
  const lamp = frontRectangle(placed, middle, 0.5, 0.06, 0.24);
  addBlock(parts.lamps, lamp, floor + doorHeight + 0.12, floor + doorHeight + 0.26);
  for (let step = 0; step < steps; step += 1) {
    const depth = 0.4 * (steps - step);
    addBlock(
      parts.steps,
      frontRectangle(placed, middle, doorWidth + 1.4, 0, depth),
      step * stepHeight,
      (step + 1) * stepHeight,
    );
  }
  if (style === "modern" || style === "tower" || building.kind === "apartments") {
    addBlock(
      parts.steel,
      frontRectangle(placed, middle, doorWidth + 2, 0, 1.8),
      floor + doorHeight + 0.3,
      floor + doorHeight + 0.45,
    );
  }
  if (
    style === "georgian" &&
    Math.abs(signedTwiceArea(building.rings[0])) / 2 > MAJOR_HALL_SQUARE_METERS
  ) {
    // Four columns carrying a stone beam, standing out in front of the door.
    const columnHeight = Math.min(building.height - 1.5, 7.5);
    for (const offset of [-3, -1.1, 1.1, 3]) {
      const base = frontRectangle(placed, middle + offset, 0.55, 2.4, 2.95);
      addBlock(parts.columns, base, floor, floor + columnHeight);
    }
    addBlock(
      parts.columns,
      frontRectangle(placed, middle, 7.4, 0, 3.2),
      floor + columnHeight,
      floor + columnHeight + 0.8,
    );
    addBlock(parts.steps, frontRectangle(placed, middle, 7.6, 0, 3.4), 0, floor);
  }
  const [doorEast, doorNorth] = [
    wall.from[0] + along[0] * middle,
    wall.from[1] + along[1] * middle,
  ];
  return { east: doorEast, north: doorNorth, outward: wall.outward };
}

/** A window air-conditioning unit, sticking out under a window of a flat. */
export function addWindowUnit(
  units: MeshData,
  pointAlong: (distance: number, offset: number) => [number, number],
  middle: number,
  sill: number,
): void {
  const [start, end] = [middle - 0.32, middle + 0.32];
  addBlock(
    units,
    [pointAlong(start, 0), pointAlong(end, 0), pointAlong(end, 0.5), pointAlong(start, 0.5)],
    sill - 0.42,
    sill - 0.04,
  );
}

/**
 * A gable roof on a building whose outline is a plain rectangle: two slopes meeting at a
 * ridge along its length, with triangular walls closing the ends. Returns false, adding
 * nothing, if the outline is not a rectangle.
 */
export function addGableRoof(roof: MeshData, walls: MeshData, building: Building): boolean {
  const ring = building.rings[0];
  if (building.rings.length > 1 || ring.length !== 10) {
    return false;
  }
  const corners: [number, number][] = [0, 2, 4, 6].map((index) => [ring[index], ring[index + 1]]);
  const edge = (index: number): number => {
    const [a, b] = [corners[index], corners[(index + 1) % 4]];
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  };
  // Nearly square corners only: the two diagonals of a rectangle are the same length.
  const diagonal1 = Math.hypot(corners[2][0] - corners[0][0], corners[2][1] - corners[0][1]);
  const diagonal2 = Math.hypot(corners[3][0] - corners[1][0], corners[3][1] - corners[1][1]);
  if (Math.abs(diagonal1 - diagonal2) > 0.08 * diagonal1) {
    return false;
  }
  // Turn the corners so the first edge is a long one.
  const start = edge(0) >= edge(1) ? 0 : 1;
  const [p0, p1, p2, p3] = [0, 1, 2, 3].map((offset) => corners[(start + offset) % 4]);
  const shortSide = Math.min(edge(0), edge(1));
  const { height } = building;
  const top = height + shortSide * 0.38;
  const ridge0: [number, number] = [(p0[0] + p3[0]) / 2, (p0[1] + p3[1]) / 2];
  const ridge1: [number, number] = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
  const lift = (point: [number, number], at: number): [number, number, number] => [
    point[0],
    at,
    point[1],
  ];
  addQuad(
    roof,
    [lift(p0, height), lift(p1, height), lift(ridge1, top), lift(ridge0, top)],
    [0, 1, 0],
  );
  addQuad(
    roof,
    [lift(p2, height), lift(p3, height), lift(ridge0, top), lift(ridge1, top)],
    [0, 1, 0],
  );
  const outwardOf = (a: [number, number], b: [number, number]): [number, number, number] => {
    const middle = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
    const towards = [(a[0] + b[0]) / 2 - middle[0], (a[1] + b[1]) / 2 - middle[1]];
    return [towards[0], 0, towards[1]];
  };
  addTriangle(walls, [lift(p1, height), lift(p2, height), lift(ridge1, top)], outwardOf(p1, p2));
  addTriangle(walls, [lift(p3, height), lift(p0, height), lift(ridge0, top)], outwardOf(p3, p0));
  return true;
}

/**
 * The extras round a Georgian window: a stone sill below, a stone lintel above, and white
 * glazing bars dividing the glass into small panes, as on old sash windows.
 */
export function addGeorgianWindow(
  frames: MeshData,
  trim: MeshData,
  pointAlong: (distance: number, offset: number) => [number, number],
  outward: [number, number],
  middle: number,
  width: number,
  sill: number,
  height: number,
): void {
  // Solid stone standing out of the wall, so the sun casts their shadows down it.
  addLedge(
    trim,
    pointAlong,
    outward,
    middle - width / 2 - 0.18,
    middle + width / 2 + 0.18,
    sill - 0.16,
    sill - 0.04,
    0.16,
  );
  addLedge(
    trim,
    pointAlong,
    outward,
    middle - width / 2 - 0.22,
    middle + width / 2 + 0.22,
    sill + height + 0.08,
    sill + height + 0.42,
    0.1,
    { top: false },
  );
  const bar = 0.035;
  const offset = 0.05;
  addPanel(
    frames,
    pointAlong(middle - bar, offset),
    pointAlong(middle + bar, offset),
    sill,
    sill + height,
    outward,
  );
  for (const share of [1 / 3, 2 / 3]) {
    const level = sill + height * share;
    addPanel(
      frames,
      pointAlong(middle - width / 2, offset),
      pointAlong(middle + width / 2, offset),
      level - bar,
      level + bar,
      outward,
    );
  }
}

/** A named sign over a shop: where it hangs, for lighting it at night, and which sign it is. */
export interface ShopSign {
  east: number;
  north: number;
  height: number;
  /** Which of the made-up shop names, counting from 0. */
  name: number;
}

/**
 * Shopfronts along a wall: a dark fascia along the top of the shop windows and, for every
 * shop unit of about eight metres, an awning sloping out over the pavement and a named sign
 * board. The awnings are two-sided so they can be seen from underneath. Returns the signs.
 */
export function addStorefront(
  awning: MeshData,
  fascia: MeshData,
  namedSigns: MeshData,
  blades: MeshData,
  doors: ShopDoor[],
  from: [number, number],
  to: [number, number],
  outward: [number, number],
  firstName: number,
): ShopSign[] {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (length < 3) {
    return [];
  }
  const along = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const at = (distance: number, out: number): [number, number] => [
    from[0] + along[0] * distance + outward[0] * out,
    from[1] + along[1] * distance + outward[1] * out,
  ];
  addPanel(
    fascia,
    at(0.4, 0.08),
    at(length - 0.4, 0.08),
    SIGN_BOTTOM_METERS,
    SIGN_TOP_METERS,
    outward,
  );
  const units = Math.max(1, Math.round(length / SHOP_UNIT_METERS));
  const unitLength = length / units;
  const signs: ShopSign[] = [];
  for (let unit = 0; unit < units; unit += 1) {
    const [start, end] = [unit * unitLength + 0.4, (unit + 1) * unitLength - 0.4];
    const [wall0, wall1] = [at(start, 0.05), at(end, 0.05)];
    const [edge0, edge1] = [at(start, AWNING_REACH_METERS), at(end, AWNING_REACH_METERS)];
    addQuad(
      awning,
      [
        [wall0[0], AWNING_TOP_METERS, wall0[1]],
        [wall1[0], AWNING_TOP_METERS, wall1[1]],
        [edge1[0], AWNING_BOTTOM_METERS, edge1[1]],
        [edge0[0], AWNING_BOTTOM_METERS, edge0[1]],
      ],
      [outward[0], 1, outward[1]],
    );
    // The hanging front edge of the awning.
    addPanel(awning, edge0, edge1, AWNING_BOTTOM_METERS - 0.3, AWNING_BOTTOM_METERS, outward);

    // The sign board, as wide as its name needs, in the middle of the shop's fascia.
    const name = (firstName + unit) % SHOP_NAMES.length;
    const middle = (start + end) / 2;
    const signWidth = Math.min(end - start, SIGN_BOARD_WIDTH_METERS);
    addPanel(
      namedSigns,
      at(middle - signWidth / 2, 0.14),
      at(middle + signWidth / 2, 0.14),
      SIGN_BOTTOM_METERS - 0.05,
      SIGN_TOP_METERS + 0.1,
      outward,
    );
    // Point the board's corners at its picture on the big picture of signs.
    showPictureOnPanel(namedSigns, signArea(name), along, outward);
    const [signEast, signNorth] = at(middle, 1.2);
    signs.push({ east: signEast, north: signNorth, height: SIGN_TOP_METERS, name });

    // The shop's door, in the middle of its window: a dark frame with a handle.
    const doorHalf = SHOP_DOOR.width / 2;
    for (const [left, right, bottom, top] of [
      [middle - doorHalf, middle - doorHalf + SHOP_DOOR.bar, 0, SHOP_DOOR.height],
      [middle + doorHalf - SHOP_DOOR.bar, middle + doorHalf, 0, SHOP_DOOR.height],
      [middle - doorHalf, middle + doorHalf, SHOP_DOOR.height - SHOP_DOOR.bar, SHOP_DOOR.height],
      [middle + doorHalf - 0.3, middle + doorHalf - 0.18, 0.95, 1.1],
    ]) {
      addPanel(fascia, at(left, SHOP_DOOR.out), at(right, SHOP_DOOR.out), bottom, top, outward);
    }
    const [doorEast, doorNorth] = at(middle, 0);
    doors.push({ east: doorEast, north: doorNorth, outward, name });

    // Now and then an upright sign, sticking out over the awning, readable along the street.
    if (((firstName * 7 + unit * 13) % 100) / 100 < BLADE_SHARE) {
      const word = (firstName * 3 + unit * 5) % BLADE_WORDS.length;
      const area = signArea(word, BLADE_COLUMNS, BLADE_ROWS);
      const [near, far] = [at(start + 0.3, BLADE.from), at(start + 0.3, BLADE.to)];
      const outwardOf = (side: number): [number, number] => [along[0] * side, along[1] * side];
      // One face looking each way along the street.
      addPanel(blades, far, near, BLADE.bottom, BLADE.top, outwardOf(-1));
      showPictureOnPanel(blades, area, [near[0] - far[0], near[1] - far[1]], outwardOf(-1));
      addPanel(blades, near, far, BLADE.bottom, BLADE.top, outwardOf(1));
      showPictureOnPanel(blades, area, [far[0] - near[0], far[1] - near[1]], outwardOf(1));
      const [bladeEast, bladeNorth] = at(start + 0.3, (BLADE.from + BLADE.to) / 2);
      // The word's own colour stands in for a shop name's, for lighting the street round it.
      signs.push({
        east: bladeEast,
        north: bladeNorth,
        height: (BLADE.bottom + BLADE.top) / 2,
        name: word,
      });
    }
  }
  return signs;
}

/**
 * Finds the nearest point on a street to a spot, within a reach, for turning a building's
 * front door towards the street. Null if no street is that close.
 */
export function createNearestStreet(
  roads: Road[],
): (east: number, north: number) => [number, number] | null {
  const reach = 60;
  const grid = new Map<string, number[]>();
  const keyOf = (east: number, north: number): string =>
    `${Math.floor(east / reach)},${Math.floor(north / reach)}`;
  for (const road of roads) {
    if (road.kind === "path") {
      continue;
    }
    for (let index = 0; index + 3 < road.points.length; index += 2) {
      const [east0, north0, east1, north1] = road.points.slice(index, index + 4);
      const steps = Math.max(1, Math.ceil(Math.hypot(east1 - east0, north1 - north0) / 6));
      for (let step = 0; step <= steps; step += 1) {
        const east = east0 + ((east1 - east0) * step) / steps;
        const north = north0 + ((north1 - north0) * step) / steps;
        const cell = grid.get(keyOf(east, north)) ?? [];
        cell.push(east, north);
        grid.set(keyOf(east, north), cell);
      }
    }
  }
  return (east, north) => {
    let nearest: [number, number] | null = null;
    let nearestDistance = reach;
    const [cellEast, cellNorth] = [Math.floor(east / reach), Math.floor(north / reach)];
    for (let dEast = -1; dEast <= 1; dEast += 1) {
      for (let dNorth = -1; dNorth <= 1; dNorth += 1) {
        const cell = grid.get(`${cellEast + dEast},${cellNorth + dNorth}`) ?? [];
        for (let index = 0; index + 1 < cell.length; index += 2) {
          const distance = Math.hypot(cell[index] - east, cell[index + 1] - north);
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearest = [cell[index], cell[index + 1]];
          }
        }
      }
    }
    return nearest;
  };
}

/**
 * Answers whether a wall faces a main street close in front of it, where buildings have
 * shopfronts at street level, as along Green Street.
 */
export function createMainStreetFinder(
  roads: Road[],
): (from: [number, number], to: [number, number], outward: [number, number]) => boolean {
  const grid = new Map<string, number[]>();
  const keyOf = (east: number, north: number): string =>
    `${Math.floor(east / MAIN_STREET_GRID_METERS)},${Math.floor(north / MAIN_STREET_GRID_METERS)}`;
  for (const road of roads) {
    if (road.kind !== "major") {
      continue;
    }
    for (let index = 0; index + 3 < road.points.length; index += 2) {
      const [east0, north0, east1, north1] = road.points.slice(index, index + 4);
      const steps = Math.max(1, Math.ceil(Math.hypot(east1 - east0, north1 - north0) / 8));
      for (let step = 0; step <= steps; step += 1) {
        const east = east0 + ((east1 - east0) * step) / steps;
        const north = north0 + ((north1 - north0) * step) / steps;
        const key = keyOf(east, north);
        const cell = grid.get(key) ?? [];
        cell.push(east, north);
        grid.set(key, cell);
      }
    }
  }
  return (from, to, outward) => {
    const middleEast = (from[0] + to[0]) / 2;
    const middleNorth = (from[1] + to[1]) / 2;
    const cellEast = Math.floor(middleEast / MAIN_STREET_GRID_METERS);
    const cellNorth = Math.floor(middleNorth / MAIN_STREET_GRID_METERS);
    for (let dEast = -1; dEast <= 1; dEast += 1) {
      for (let dNorth = -1; dNorth <= 1; dNorth += 1) {
        const cell = grid.get(`${cellEast + dEast},${cellNorth + dNorth}`) ?? [];
        for (let index = 0; index + 1 < cell.length; index += 2) {
          const toEast = cell[index] - middleEast;
          const toNorth = cell[index + 1] - middleNorth;
          const distance = Math.hypot(toEast, toNorth);
          const ahead = (toEast * outward[0] + toNorth * outward[1]) / (distance || 1);
          if (distance < MAIN_STREET_REACH_METERS && ahead > 0.7) {
            return true;
          }
        }
      }
    }
    return false;
  };
}
