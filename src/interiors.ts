/**
 * The insides of buildings, laid out from a building's kind and a number of its own, so the
 * same door always leads to the same rooms and no two halls of a kind are quite alike.
 *
 * Layouts are plans in metres from the entrance: `x` to the right as you walk in, `z` on
 * into the building, and `y` up. The entrance door is at the origin, in the front wall.
 * This module only plans; worldInteriors.ts builds what it plans.
 */

export type InteriorKind =
  | "academic"
  | "library"
  | "union"
  | "engineering"
  | "theater"
  | "dorm"
  | "cafe"
  | "pizza"
  | "bar"
  | "convenience"
  | "bookstore"
  | "phones";

export type PropKind =
  | "desk"
  | "chair"
  | "table"
  | "roundTable"
  | "stool"
  | "sofa"
  | "armchair"
  | "coffeeTable"
  | "rug"
  | "bookshelf"
  | "lockers"
  | "noticeboard"
  | "seatRow"
  | "screen"
  | "podium"
  | "whiteboard"
  | "counter"
  | "menuBoard"
  | "shelf"
  | "fridge"
  | "computer"
  | "lamp"
  | "bed"
  | "wardrobe"
  | "clutter"
  | "plant"
  | "workbench"
  | "equipment"
  | "stage"
  | "curtain"
  | "oven"
  | "register"
  | "espresso"
  | "pastryCase"
  | "booth"
  | "bottles"
  | "neonSign"
  | "tv"
  | "vending"
  | "poster"
  | "door"
  | "glassWall"
  | "displayTable"
  | "bench"
  | "bigScreen";

/** A rectangle on the plan: its middle and its size across (x) and deep (z), in metres. */
export interface Box {
  x: number;
  z: number;
  width: number;
  depth: number;
}

/** A piece of furniture or fitting. */
export interface Prop {
  kind: PropKind;
  x: number;
  z: number;
  /** How high its base is, for things on a table or the wall. */
  y: number;
  /** The way its front faces, in radians: 0 is on into the building (+z), PI/2 is to the right. */
  facing: number;
  /** Width, depth and height, in metres. */
  size: [number, number, number];
  color: string;
  /** Whether the player bumps into it. */
  isSolid: boolean;
}

export interface InteriorLight {
  x: number;
  y: number;
  z: number;
  color: string;
  /** How bright, as a share of a full ceiling light. */
  strength: number;
}

/** Someone inside: where, which way they face (radians, as for props), and what they are doing. */
export interface Occupant {
  x: number;
  z: number;
  /** How high the floor they are on is, as on a tier of seats. */
  y: number;
  facing: number;
  pose: "standing" | "sitting";
  shirt: string;
}

/** A room's floor and ceiling. Rooms may touch; their walls are listed separately. */
export interface Room {
  box: Box;
  height: number;
  floor: string;
  wall: string;
  ceiling: string;
}

/** A window in an outside wall, showing the weather and the time of day. */
export interface InteriorWindow {
  x: number;
  z: number;
  /** Along the wall, and how it faces: 0 faces on in (+z), PI/2 faces right (+x). */
  facing: number;
  width: number;
  bottom: number;
  top: number;
}

export interface Interior {
  kind: InteriorKind;
  name: string;
  rooms: Room[];
  /**
   * Walls: boxes on the plan, standing from `bottom` (the floor, or above a doorway for the
   * lintel over it) up to `height`.
   */
  walls: (Box & { bottom: number; height: number; color: string })[];
  windows: InteriorWindow[];
  props: Prop[];
  lights: InteriorLight[];
  occupants: Occupant[];
  /** Where the player stands on coming in, facing on into the building. */
  start: { x: number; z: number };
  /** The lowest ceiling, which the player's view cannot rise through. */
  ceiling: number;
}

/** How near the exit door, in metres, the player can leave from. */
export const EXIT_REACH_METERS = 2.2;
const WALL_THICKNESS = 0.2;
const DOOR_WIDTH = 1.8;
/** Doorways inside are this tall, with wall above them. */
const DOORWAY_HEIGHT = 2.6;

const SHIRTS = [
  "#2f5d8a",
  "#8a2f3c",
  "#e0a33a",
  "#3c7a4e",
  "#f4f4f4",
  "#222831",
  "#7b4fa0",
  "#e86f51",
  "#13294b",
  "#e84a27",
];

/** Random numbers from a seed, the same series every time for the same seed. */
export function seededRandom(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds up a layout: rooms, walls with doorways, furniture, lights and people. */
function createPlanner(kind: InteriorKind, name: string, seed: number) {
  const random = seededRandom(seed);
  const interior: Interior = {
    kind,
    name,
    rooms: [],
    walls: [],
    windows: [],
    props: [],
    lights: [],
    occupants: [],
    start: { x: 0, z: 1.6 },
    ceiling: 99,
  };
  const between = (low: number, high: number): number => low + random() * (high - low);
  const pick = <T>(choices: readonly T[]): T => choices[Math.floor(random() * choices.length)];
  const chance = (share: number): boolean => random() < share;

  /** A wall along x at a depth, from x1 to x2, leaving gaps for doorways at the given x. */
  const wallAcross = (
    z: number,
    x1: number,
    x2: number,
    height: number,
    color: string,
    gaps: number[] = [],
    gapWidth = DOOR_WIDTH,
  ): void => {
    const edges = [
      x1,
      ...gaps.sort((a, b) => a - b).flatMap((gap) => [gap - gapWidth / 2, gap + gapWidth / 2]),
      x2,
    ];
    for (let index = 0; index + 1 < edges.length; index += 2) {
      const [from, to] = [edges[index], edges[index + 1]];
      if (to - from > 0.05) {
        interior.walls.push({
          x: (from + to) / 2,
          z,
          width: to - from,
          depth: WALL_THICKNESS,
          bottom: 0,
          height,
          color,
        });
      }
    }
    for (const gap of gaps) {
      interior.walls.push({
        x: gap,
        z,
        width: gapWidth,
        depth: WALL_THICKNESS,
        bottom: DOORWAY_HEIGHT,
        height,
        color,
      });
    }
  };
  /** A wall along z at a side position, from z1 to z2, leaving gaps for doorways at the given z. */
  const wallAlong = (
    x: number,
    z1: number,
    z2: number,
    height: number,
    color: string,
    gaps: number[] = [],
    gapWidth = DOOR_WIDTH,
  ): void => {
    const edges = [
      z1,
      ...gaps.sort((a, b) => a - b).flatMap((gap) => [gap - gapWidth / 2, gap + gapWidth / 2]),
      z2,
    ];
    for (let index = 0; index + 1 < edges.length; index += 2) {
      const [from, to] = [edges[index], edges[index + 1]];
      if (to - from > 0.05) {
        interior.walls.push({
          x,
          z: (from + to) / 2,
          width: WALL_THICKNESS,
          depth: to - from,
          bottom: 0,
          height,
          color,
        });
      }
    }
    for (const gap of gaps) {
      interior.walls.push({
        x,
        z: gap,
        width: WALL_THICKNESS,
        depth: gapWidth,
        bottom: DOORWAY_HEIGHT,
        height,
        color,
      });
    }
  };
  /** A room with its floor and ceiling. Outside walls are added by `shell`. */
  const room = (
    box: Box,
    height: number,
    floor: string,
    wall: string,
    ceiling = "#f1efe9",
  ): void => {
    interior.rooms.push({ box, height, floor, wall, ceiling });
    interior.ceiling = Math.min(interior.ceiling, height);
  };
  /**
   * The outside walls round a rectangle, with the entrance doorway in the front wall at the
   * origin (and its door, shut behind the player, as the way out), and windows along the
   * sides if `windows` is set.
   */
  const shell = (
    box: Box,
    height: number,
    color: string,
    windows: boolean,
    frontGaps: number[] = [],
  ): void => {
    const [west, east] = [box.x - box.width / 2, box.x + box.width / 2];
    const [front, back] = [box.z - box.depth / 2, box.z + box.depth / 2];
    wallAcross(front, west, east, height, color, frontGaps);
    wallAcross(back, west, east, height, color);
    wallAlong(west, front, back, height, color);
    wallAlong(east, front, back, height, color);
    if (windows) {
      for (let z = front + 2.5; z < back - 1.5; z += 4) {
        for (const [x, facing] of [
          [west + 0.12, Math.PI / 2],
          [east - 0.12, -Math.PI / 2],
        ] as const) {
          interior.windows.push({
            x,
            z,
            facing,
            width: 2.2,
            bottom: 1.0,
            top: Math.min(height - 0.5, 2.8),
          });
        }
      }
    }
  };
  const prop = (
    kind: PropKind,
    x: number,
    z: number,
    facing: number,
    size: [number, number, number],
    color: string,
    isSolid = true,
    y = 0,
  ): Prop => {
    const placed = { kind, x, z, y, facing, size, color, isSolid };
    interior.props.push(placed);
    return placed;
  };
  const light = (x: number, z: number, y: number, color = "#fff4e2", strength = 1): void => {
    interior.lights.push({ x, y, z, color, strength });
  };
  const person = (
    x: number,
    z: number,
    facing: number,
    pose: Occupant["pose"] = "standing",
    y = 0,
  ): void => {
    interior.occupants.push({ x, z, y, facing, pose, shirt: pick(SHIRTS) });
  };
  /** The entrance door, shut behind the player: the way out. */
  const exitDoor = (wallColor: string): void => {
    prop("door", 0, 0.08, 0, [DOOR_WIDTH, 0.08, 2.4], wallColor, true);
  };
  /** A chair and someone in it now and then, facing a way. */
  const seat = (x: number, z: number, facing: number, color: string, occupied: number): void => {
    prop("chair", x, z, facing, [0.5, 0.5, 0.9], color, false);
    if (chance(occupied)) {
      person(x, z, facing, "sitting");
    }
  };
  const clutterOn = (x: number, z: number, height: number, width: number, depth: number): void => {
    const pieces = Math.floor(between(1, 4));
    for (let piece = 0; piece < pieces; piece += 1) {
      prop(
        "clutter",
        x + between(-width / 2.5, width / 2.5),
        z + between(-depth / 3, depth / 3),
        between(0, Math.PI * 2),
        [between(0.15, 0.35), between(0.15, 0.3), between(0.04, 0.2)],
        pick(["#c44536", "#2a6f97", "#f2cc8f", "#3d405b", "#81b29a", "#f4f1de"]),
        false,
        height,
      );
    }
  };
  return {
    interior,
    random,
    between,
    pick,
    chance,
    wallAcross,
    wallAlong,
    room,
    shell,
    prop,
    light,
    person,
    exitDoor,
    seat,
    clutterOn,
  };
}

type Planner = ReturnType<typeof createPlanner>;

/** An academic hall: a corridor with lockers, a tiered lecture hall, and classrooms. */
function planAcademic(plan: Planner): void {
  const { between, pick, chance, wallAlong, room, shell, prop, light, person, exitDoor, seat } =
    plan;
  const length = between(26, 34);
  const hall = { width: between(16, 20), depth: between(14, 18) };
  const classDepth = between(8.5, 10);
  const classWidth = between(8, 10);
  const wall = pick(["#e7e1d4", "#d9e2e4", "#efe6d2"]);
  const floor = pick(["#9a8f7e", "#7e8a8f", "#a39a86"]);
  const height = 3.4;
  const outer = {
    x: (hall.width - classWidth) / 2,
    z: length / 2,
    width: hall.width + classWidth + 4,
    depth: length,
  };
  shell(outer, height + 1.6, wall, true, [0]);
  exitDoor(wall);
  // The corridor, from the door on in.
  room({ x: 0, z: length / 2, width: 4, depth: length }, height, floor, wall);
  const hallZ = 6 + hall.depth / 2;
  const hallDoor = 7.5;
  // As tall as the lecture hall beside it, so there is no gap over the corridor's ceiling.
  wallAlong(2, 0, length, height + 1.6, wall, [hallDoor]);
  plan.wallAcross(6, 2, 2 + hall.width, height + 1.6, wall);
  plan.wallAcross(6 + hall.depth, 2, 2 + hall.width, height + 1.6, wall);
  const classDoors = [4.5, 4.5 + classDepth + 0.2];
  wallAlong(
    -2,
    0,
    length,
    height,
    wall,
    classDoors.map((z) => z + 1.5),
  );
  for (let z = 1.5; z < length - 1; z += 0.9) {
    // Lockers down both sides, where there is no doorway.
    for (const side of [-1, 1]) {
      const x = side * 1.7;
      const isDoorway =
        side > 0
          ? Math.abs(z - hallDoor) < 1.4
          : classDoors.some((door) => Math.abs(z - (door + 1.5)) < 1.4);
      if (!isDoorway) {
        prop(
          "lockers",
          x,
          z,
          side > 0 ? -Math.PI / 2 : Math.PI / 2,
          [0.85, 0.45, 1.9],
          pick(["#2f5d8a", "#8a2f3c", "#4d6b53", "#7c7f86"]),
        );
      }
    }
  }
  for (let z = 3; z < length - 2; z += between(5, 8)) {
    // Above the lockers, on one side or the other.
    const side = chance(0.5) ? -1 : 1;
    prop(
      "noticeboard",
      side * 1.88,
      z,
      -side * (Math.PI / 2),
      [1.4, 0.05, 0.6],
      "#b08a5a",
      false,
      2.05,
    );
  }
  for (let z = 3; z < length; z += 4) {
    light(0, z, height - 0.1, "#f4f8ff", 0.7);
  }
  person(between(-1, 1), between(6, length - 4), chance(0.5) ? 0 : Math.PI);
  person(-1.2, between(10, 20), Math.PI / 2);

  // The lecture hall, to the right: tiers of seats rising towards the corridor, facing a
  // screen and a podium on the far wall.
  const hallX = 2 + hall.width / 2;
  room(
    { x: hallX, z: hallZ, width: hall.width, depth: hall.depth },
    height + 1.6,
    pick(["#5b4b49", "#3f4a5a"]),
    wall,
  );
  const far = 2 + hall.width;
  const rows = Math.floor((hall.width - 6) / 1.15);
  const seatColor = pick(["#8a2f3c", "#2f4f7a", "#3c3c3c"]);
  for (let row = 0; row < rows; row += 1) {
    const x = 3.3 + row * 1.15;
    const rise = (rows - 1 - row) * 0.22;
    prop(
      "seatRow",
      x,
      hallZ + 0.6,
      Math.PI / 2,
      [hall.depth - 4.5, 0.95, 0.85 + rise],
      seatColor,
      true,
    );
    for (let z = hallZ - hall.depth / 2 + 3; z < hallZ + hall.depth / 2 - 2; z += 0.6) {
      if (chance(0.3)) {
        // On the step of their row.
        plan.person(x, z, Math.PI / 2, "sitting", rise);
      }
    }
  }
  prop(
    "screen",
    far - 0.15,
    hallZ,
    -Math.PI / 2,
    [Math.min(hall.depth - 4, 9), 0.05, 3.6],
    "#f6f8ff",
    false,
    1.6,
  );
  prop("podium", far - 2.6, hallZ - hall.depth / 4, -Math.PI / 2, [0.7, 0.6, 1.15], "#6b4a2f");
  person(far - 3.2, hallZ - hall.depth / 4 + 0.8, -Math.PI / 2);
  light(hallX - 2, hallZ, height + 1.3, "#fff1dc", 1);
  light(far - 3, hallZ, height + 1.3, "#e8f0ff", 0.8);

  // Classrooms to the left: desks in rows facing a whiteboard.
  for (const [index, doorZ] of classDoors.entries()) {
    const z0 = doorZ - 0.6 + index * 0.2;
    const middle = { x: -2 - classWidth / 2, z: z0 + classDepth / 2 };
    room(
      { x: middle.x, z: middle.z, width: classWidth, depth: classDepth },
      height,
      pick(["#8f7f6a", "#6f7c74"]),
      pick(["#efe9dc", "#e4ecef"]),
    );
    plan.wallAcross(z0, -2 - classWidth, -2, height, wall);
    plan.wallAcross(z0 + classDepth, -2 - classWidth, -2, height, wall);
    prop(
      "whiteboard",
      -1.98 - classWidth + 0.1,
      middle.z,
      Math.PI / 2,
      [3.2, 0.05, 1.2],
      "#fbfbfb",
      false,
      1.0,
    );
    const deskColor = pick(["#b08a5a", "#c9b38f", "#8f9aa3"]);
    for (let column = 0; column < 3; column += 1) {
      for (let row = 0; row < 4; row += 1) {
        const x = middle.x - classWidth / 2 + 2.6 + column * 1.6;
        const z = middle.z - classDepth / 2 + 1.6 + row * 1.7;
        if (z < middle.z + classDepth / 2 - 0.8) {
          prop("desk", x, z, -Math.PI / 2, [0.7, 1.1, 0.75], deskColor);
          seat(x + 0.6, z, -Math.PI / 2, "#3c4650", 0.4);
        }
      }
    }
    prop("desk", -2 - classWidth + 1.4, middle.z + 1.5, Math.PI / 2, [0.8, 1.6, 0.78], "#6b4a2f");
    light(middle.x, middle.z, height - 0.1, "#fff6e8", 0.8);
  }
}

/** A library: rows of shelves, study tables with lamps, computers and quiet study rooms. */
function planLibrary(plan: Planner): void {
  const { between, pick, chance, room, shell, prop, light, person, exitDoor, seat, clutterOn } =
    plan;
  const width = between(26, 32);
  const depth = between(22, 28);
  const height = 4.6;
  const wall = pick(["#e8e2d6", "#dfe4e2"]);
  const box = { x: 0, z: depth / 2, width, depth };
  shell(box, height, wall, true, [0]);
  exitDoor(wall);
  room(box, height, pick(["#5f6d7a", "#7a5f52", "#56685a"]), wall);
  prop("rug", 0, 4, 0, [6, 4, 0.02], "#3f4f6b", false);
  // The circulation desk by the door.
  prop("counter", -3.5, 4, Math.PI / 2, [4, 1, 1.05], "#6b4a2f");
  prop("computer", -3.6, 3.4, -Math.PI / 2, [0.5, 0.2, 0.4], "#202428", false, 1.05);
  person(-4.4, 4, Math.PI / 2);
  // Shelves in rows across the left half.
  const shelfColor = pick(["#6b4a2f", "#8a6a48", "#4a4e57"]);
  for (let x = -width / 2 + 2; x < -2; x += 2.4) {
    for (let z = 8; z < depth - 2; z += 5.2) {
      prop("bookshelf", x, z + 2, 0, [0.6, 4.6, 2.3], shelfColor);
    }
    if (chance(0.25)) {
      person(x + 1.2, between(9, depth - 3), chance(0.5) ? 0 : Math.PI);
    }
  }
  // Study tables with lamps on the right.
  for (let x = 3; x < width / 2 - 4; x += 4) {
    for (let z = 8; z < depth - 7; z += 4) {
      prop("table", x, z, 0, [2.2, 1.1, 0.76], pick(["#b08a5a", "#9b7a52"]));
      prop("lamp", x - 0.6, z, 0, [0.2, 0.2, 0.45], "#2f6d4a", false, 0.76);
      prop("lamp", x + 0.6, z, 0, [0.2, 0.2, 0.45], "#2f6d4a", false, 0.76);
      clutterOn(x, z, 0.76, 2, 1);
      for (const side of [-1, 1]) {
        seat(x - 0.55, z + side * 0.85, side > 0 ? Math.PI : 0, "#5a3b2a", 0.45);
        seat(x + 0.55, z + side * 0.85, side > 0 ? Math.PI : 0, "#5a3b2a", 0.45);
      }
    }
  }
  // Computers along the right wall.
  for (let z = 7; z < depth - 8; z += 1.6) {
    prop("desk", width / 2 - 0.6, z, -Math.PI / 2, [0.8, 1.4, 0.75], "#d6d9dc");
    prop("computer", width / 2 - 0.65, z, -Math.PI / 2, [0.55, 0.2, 0.42], "#1c1f24", false, 0.75);
    seat(width / 2 - 1.5, z, Math.PI / 2, "#30343a", 0.5);
  }
  // Quiet study rooms behind glass at the back right.
  for (const [index, x] of [width / 2 - 9, width / 2 - 4].entries()) {
    const z = depth - 3;
    prop("glassWall", x, depth - 6, 0, [4.4, 0.08, height - 0.4], "#bcd6e6", true);
    prop("table", x, z, 0, [1.8, 1, 0.76], "#c9b38f");
    seat(x - 0.5, z - 0.8, 0, "#3c4650", index === 0 ? 0.8 : 0.3);
    seat(x + 0.5, z + 0.8, Math.PI, "#3c4650", 0.3);
    light(x, z, height - 0.2, "#fff2dc", 0.4);
  }
  for (let x = -width / 3; x <= width / 3; x += width / 3) {
    light(x, depth / 2, height - 0.2, "#fff4e2", 0.9);
  }
  prop("plant", -width / 2 + 1, 2, 0, [0.7, 0.7, 1.6], "#3f7d3a", true);
  prop("plant", width / 2 - 1, 2, 0, [0.7, 0.7, 1.6], "#3f7d3a", true);
  person(0, between(10, depth - 4), between(0, Math.PI * 2));
}

/** The Illini Union: a big lobby with lounge seating, and a food court behind. */
function planUnion(plan: Planner): void {
  const { between, pick, chance, room, shell, prop, light, person, exitDoor, seat, wallAcross } =
    plan;
  const width = between(28, 34);
  const lobbyDepth = between(16, 20);
  const courtDepth = between(14, 18);
  const depth = lobbyDepth + courtDepth;
  const height = 6;
  const wall = pick(["#efe6d2", "#e8dfcf"]);
  shell({ x: 0, z: depth / 2, width, depth }, height, wall, true, [0]);
  exitDoor(wall);
  room({ x: 0, z: lobbyDepth / 2, width, depth: lobbyDepth }, height, "#8c6a4f", wall, "#f4efe3");
  room(
    { x: 0, z: lobbyDepth + courtDepth / 2, width, depth: courtDepth },
    height - 1.5,
    "#b9b2a5",
    wall,
  );
  wallAcross(lobbyDepth, -width / 2, width / 2, height, wall, [-width / 4, width / 4], 4);
  // Lounge seating in groups round coffee tables, on rugs.
  const fabric = pick(["#7a2f3a", "#2f4a6b", "#4d6b53", "#8a6a48"]);
  for (const [x, z] of [
    [-width / 3, lobbyDepth / 2],
    [width / 3, lobbyDepth / 2],
    [-width / 3, lobbyDepth - 4],
    [width / 3, lobbyDepth - 4],
  ]) {
    prop("rug", x, z, 0, [5, 4, 0.02], pick(["#5b3a52", "#3a4f5b", "#6b5a3a"]), false);
    prop("coffeeTable", x, z, 0, [1.4, 0.8, 0.42], "#4a3424");
    prop("sofa", x, z - 1.6, 0, [2.2, 0.9, 0.85], fabric);
    prop("sofa", x, z + 1.6, Math.PI, [2.2, 0.9, 0.85], fabric);
    prop("armchair", x - 1.9, z, Math.PI / 2, [0.9, 0.9, 0.85], fabric);
    if (chance(0.7)) person(x - 0.5, z - 1.6, 0, "sitting");
    if (chance(0.5)) person(x + 0.6, z + 1.6, Math.PI, "sitting");
    if (chance(0.4)) person(x - 1.9, z, Math.PI / 2, "sitting");
  }
  prop("plant", -width / 2 + 1.2, 1.5, 0, [0.8, 0.8, 1.8], "#3f7d3a");
  prop("plant", width / 2 - 1.2, 1.5, 0, [0.8, 0.8, 1.8], "#3f7d3a");
  prop("bigScreen", 0, lobbyDepth - 0.2, Math.PI, [4, 0.1, 2.2], "#101826", false, 2.6);
  light(-width / 4, lobbyDepth / 2, height - 0.3, "#fff1dc", 1);
  light(width / 4, lobbyDepth / 2, height - 0.3, "#fff1dc", 1);
  for (let index = 0; index < 4; index += 1) {
    person(
      between(-width / 2 + 3, width / 2 - 3),
      between(3, lobbyDepth - 2),
      between(0, Math.PI * 2),
    );
  }
  // The food court: counters along the back wall, each with its own menu and colour.
  const counters = 4;
  const counterWidth = (width - 4) / counters;
  const themes = ["#c0392b", "#e67e22", "#16a085", "#8e44ad", "#2980b9", "#d35400"];
  for (let index = 0; index < counters; index += 1) {
    const x = -width / 2 + 2 + counterWidth * (index + 0.5);
    const theme = themes[(index + Math.floor(between(0, themes.length))) % themes.length];
    prop("counter", x, depth - 2.2, Math.PI, [counterWidth - 1, 1, 1.1], theme);
    prop("menuBoard", x, depth - 0.15, Math.PI, [counterWidth - 1.5, 0.05, 1.1], theme, false, 2.4);
    person(x + between(-1, 1), depth - 1.2, Math.PI);
    if (chance(0.7)) person(x + between(-0.6, 0.6), depth - 3.4, 0);
  }
  for (let x = -width / 2 + 3.5; x < width / 2 - 3; x += 3.6) {
    for (let z = lobbyDepth + 3; z < depth - 5; z += 3.4) {
      prop("table", x, z, 0, [1.4, 0.9, 0.75], "#d8d2c6");
      seat(x - 0.45, z - 0.75, 0, "#c0392b", 0.45);
      seat(x + 0.45, z + 0.75, Math.PI, "#c0392b", 0.45);
      plan.clutterOn(x, z, 0.75, 1.2, 0.8);
    }
  }
  light(0, lobbyDepth + courtDepth / 2, height - 1.7, "#fff6e8", 1);
}

/** An engineering building: a glass atrium with a modern lounge, labs and a study lounge. */
function planEngineering(plan: Planner): void {
  const { between, pick, chance, room, shell, prop, light, person, exitDoor, seat, wallAlong } =
    plan;
  const atrium = { width: between(18, 22), depth: between(16, 20) };
  const labWidth = between(12, 15);
  const height = 9;
  const wall = pick(["#e6e9ec", "#dfe3e6"]);
  const total = atrium.width + labWidth * 2;
  shell({ x: 0, z: atrium.depth / 2, width: total, depth: atrium.depth }, height, wall, true, [0]);
  exitDoor(wall);
  room(
    { x: 0, z: atrium.depth / 2, width: atrium.width, depth: atrium.depth },
    height,
    "#b8bcc0",
    wall,
    "#e9eef2",
  );
  // Modern lounge seating and a big screen in the atrium.
  for (let index = 0; index < 5; index += 1) {
    const x = between(-atrium.width / 2 + 3, atrium.width / 2 - 3);
    const z = between(5, atrium.depth - 4);
    prop(
      "bench",
      x,
      z,
      chance(0.5) ? 0 : Math.PI / 2,
      [2.4, 0.6, 0.45],
      pick(["#e84a27", "#13294b", "#f2f2f2"]),
    );
    if (chance(0.6)) person(x, z, between(0, Math.PI * 2), "sitting");
  }
  prop("bigScreen", 0, atrium.depth - 0.2, Math.PI, [6, 0.1, 3.4], "#0d1a2b", false, 3);
  prop("plant", -3, atrium.depth - 2, 0, [1, 1, 2.4], "#3f7d3a");
  prop("plant", 3, atrium.depth - 2, 0, [1, 1, 2.4], "#3f7d3a");
  light(0, atrium.depth / 2, height - 0.5, "#eef4ff", 1.2);
  // Labs to the right, behind a glass wall: workbenches and equipment.
  const labX = atrium.width / 2 + labWidth / 2;
  room(
    { x: labX, z: atrium.depth / 2, width: labWidth, depth: atrium.depth },
    3.6,
    "#9aa3a8",
    "#eef1f3",
  );
  wallAlong(atrium.width / 2, 0, atrium.depth, height, wall, [atrium.depth / 2], 2.4);
  for (let z = 4; z < atrium.depth - 2; z += 3.2) {
    for (const x of [labX - labWidth / 4, labX + labWidth / 4]) {
      prop("workbench", x, z, 0, [3, 1.2, 0.92], "#d6d9dc");
      prop(
        "equipment",
        x - 0.8,
        z,
        0,
        [0.5, 0.4, 0.45],
        pick(["#2b2f36", "#4a5560", "#c9ccd0"]),
        false,
        0.92,
      );
      prop(
        "equipment",
        x + 0.7,
        z + 0.1,
        0,
        [0.4, 0.35, 0.3],
        pick(["#2b2f36", "#e0a33a"]),
        false,
        0.92,
      );
      if (chance(0.55)) person(x + between(-1, 1), z - 1, 0);
    }
  }
  light(labX, atrium.depth / 3, 3.4, "#f4f8ff", 0.8);
  light(labX, (2 * atrium.depth) / 3, 3.4, "#f4f8ff", 0.8);
  // A study lounge to the left.
  const loungeX = -atrium.width / 2 - labWidth / 2;
  room(
    { x: loungeX, z: atrium.depth / 2, width: labWidth, depth: atrium.depth },
    3.6,
    "#6f5a4a",
    "#efe9dc",
  );
  wallAlong(-atrium.width / 2, 0, atrium.depth, height, wall, [atrium.depth / 2], 2.4);
  for (let z = 4; z < atrium.depth - 2; z += 3.5) {
    prop("roundTable", loungeX, z, 0, [1.2, 1.2, 0.75], "#f2f2f2");
    seat(loungeX - 0.9, z, Math.PI / 2, "#e84a27", 0.5);
    seat(loungeX + 0.9, z, -Math.PI / 2, "#13294b", 0.5);
    prop("armchair", loungeX - labWidth / 2 + 1, z, Math.PI / 2, [0.9, 0.9, 0.85], "#4a5560");
  }
  light(loungeX, atrium.depth / 2, 3.4, "#fff1dc", 0.8);
}

/** Krannert Center: a lobby with a ticket counter, then a theatre with a stage. */
function planTheater(plan: Planner): void {
  const { between, pick, chance, room, shell, prop, light, person, exitDoor, wallAcross } = plan;
  const width = between(26, 30);
  const lobbyDepth = between(11, 14);
  const hallDepth = between(24, 28);
  const depth = lobbyDepth + hallDepth;
  const wall = pick(["#3a2c2a", "#2c2f3a"]);
  shell({ x: 0, z: depth / 2, width, depth }, 10, wall, false, [0]);
  exitDoor(wall);
  room({ x: 0, z: lobbyDepth / 2, width, depth: lobbyDepth }, 5, "#6e5a4a", "#e8dccb", "#efe6d6");
  room(
    { x: 0, z: lobbyDepth + hallDepth / 2, width, depth: hallDepth },
    10,
    "#4a2a2a",
    wall,
    "#1a1515",
  );
  wallAcross(lobbyDepth, -width / 2, width / 2, 10, wall, [-width / 4, width / 4], 2.4);
  prop("counter", width / 4, lobbyDepth - 3, Math.PI, [5, 1, 1.1], "#6b4a2f");
  person(width / 4, lobbyDepth - 2.1, Math.PI);
  for (let x = -width / 2 + 3; x < width / 2 - 2; x += 4.5) {
    prop(
      "poster",
      x,
      0.15,
      0,
      [1.4, 0.04, 2],
      pick(["#c0392b", "#8e44ad", "#16a085", "#e67e22"]),
      false,
      1.2,
    );
  }
  prop("bench", -width / 4, lobbyDepth / 2, 0, [3, 0.6, 0.45], "#6b4a2f");
  prop("bench", -width / 4, lobbyDepth / 2 + 2, Math.PI, [3, 0.6, 0.45], "#6b4a2f");
  person(-width / 4, lobbyDepth / 2, 0, "sitting");
  person(between(-4, 4), between(3, lobbyDepth - 2), between(0, Math.PI * 2));
  light(0, lobbyDepth / 2, 4.7, "#fff1dc", 1);
  // The stage at the far end, with curtains, and rows of red seats facing it.
  prop("stage", 0, depth - 3.5, Math.PI, [width - 6, 6, 1.1], "#3a2a20");
  prop("curtain", -width / 2 + 4.5, depth - 1, Math.PI, [3, 0.3, 8], "#8b1e2b", false);
  prop("curtain", width / 2 - 4.5, depth - 1, Math.PI, [3, 0.3, 8], "#8b1e2b", false);
  person(-2, depth - 3.5, Math.PI);
  person(1.5, depth - 4, Math.PI);
  for (let row = 0; row < Math.floor((hallDepth - 10) / 1.1); row += 1) {
    const z = lobbyDepth + 3 + row * 1.1;
    for (const side of [-1, 1]) {
      const x = side * (width / 4 + 0.6);
      // Facing the stage, each row a step higher than the one in front.
      prop("seatRow", x, z, 0, [width / 2 - 4, 0.9, 0.9 + row * 0.12], "#8b1e2b", true);
      for (let seatX = x - width / 4 + 2; seatX < x + width / 4 - 2; seatX += 0.6) {
        if (chance(0.45)) {
          plan.person(seatX, z, 0, "sitting", 0.05 + row * 0.12);
        }
      }
    }
  }
  light(0, depth - 4, 7, "#ffe2b8", 1.4);
  light(0, lobbyDepth + hallDepth / 3, 9, "#ffd9b0", 0.25);
}

/** A dorm: a corridor of doors, a sample room with its door open, and a lounge at the end. */
function planDorm(plan: Planner): void {
  const {
    between,
    pick,
    chance,
    room,
    shell,
    prop,
    light,
    person,
    exitDoor,
    seat,
    wallAlong,
    wallAcross,
    clutterOn,
  } = plan;
  const length = between(24, 30);
  const height = 2.9;
  const wall = pick(["#d9cfbd", "#cbd3cc", "#d8cbd0"]);
  const loungeDepth = between(9, 11);
  shell(
    { x: 0, z: (length + loungeDepth) / 2, width: 18, depth: length + loungeDepth },
    height,
    wall,
    true,
    [0],
  );
  exitDoor(wall);
  room(
    { x: 0, z: length / 2, width: 3, depth: length },
    height,
    pick(["#8a7a6a", "#6f6a62"]),
    wall,
  );
  const openRoom = 2 + Math.floor(between(0, 3)) * 3.5 + 3.5;
  wallAlong(1.5, 0, length, height, wall, [openRoom], 1);
  wallAlong(-1.5, 0, length, height, wall);
  for (let z = 3.5; z < length - 1; z += 3.5) {
    for (const side of [-1, 1]) {
      if (side > 0 && Math.abs(z - openRoom) < 0.5) continue;
      // In front of the corridor wall, so the door shows.
      prop(
        "door",
        side * 1.36,
        z,
        side > 0 ? -Math.PI / 2 : Math.PI / 2,
        [1, 0.06, 2.1],
        pick(["#6b4a2f", "#2f4a6b", "#8a8f95"]),
        false,
      );
    }
    light(0, z, height - 0.05, "#fff2dc", 0.3);
  }
  person(between(-0.6, 0.6), between(4, length - 4), chance(0.5) ? 0 : Math.PI);
  // The open room: bed, desk, wardrobe, rug and clutter.
  const roomBox = { x: 1.5 + 2.4, z: openRoom, width: 4.8, depth: 3.4 };
  room(roomBox, height, "#9a8268", pick(["#e8dccd", "#dfe8e1", "#e6dbe8"]));
  wallAcross(openRoom - 1.7, 1.5, 6.3, height, wall);
  wallAcross(openRoom + 1.7, 1.5, 6.3, height, wall);
  wallAlong(6.3, openRoom - 1.7, openRoom + 1.7, height, wall);
  plan.interior.windows.push({
    x: 6.18,
    z: openRoom,
    facing: -Math.PI / 2,
    width: 1.4,
    bottom: 1,
    top: 2.2,
  });
  prop(
    "bed",
    5.2,
    openRoom + 0.9,
    -Math.PI / 2,
    [1, 2, 0.55],
    pick(["#3a5a8a", "#8a3a5a", "#5a8a3a"]),
  );
  prop("desk", 5.7, openRoom - 1.1, -Math.PI / 2, [0.6, 1.2, 0.75], "#b08a5a");
  prop("lamp", 5.8, openRoom - 1.5, 0, [0.18, 0.18, 0.4], "#e0a33a", false, 0.75);
  clutterOn(5.7, openRoom - 1.1, 0.75, 0.5, 1);
  seat(5, openRoom - 1.1, Math.PI / 2, "#30343a", 0.6);
  prop("wardrobe", 2.2, openRoom + 1.3, Math.PI, [1, 0.6, 2], "#8a6a48");
  prop("rug", 4, openRoom, 0, [2, 1.4, 0.02], pick(["#c44536", "#2a6f97", "#81b29a"]), false);
  prop(
    "poster",
    3.5,
    openRoom + 1.62,
    Math.PI,
    [0.7, 0.03, 1],
    pick(["#e84a27", "#13294b", "#7b4fa0"]),
    false,
    1.3,
  );
  clutterOn(3.5, openRoom - 0.5, 0, 1.5, 1);
  light(4, openRoom, height - 0.05, "#ffe6c4", 0.6);
  // The lounge at the end of the corridor.
  const loungeZ = length + loungeDepth / 2;
  room({ x: 0, z: loungeZ, width: 18, depth: loungeDepth }, height, "#6f5a4a", wall);
  wallAcross(length, -9, 9, height, wall, [0], 3);
  prop("tv", 0, length + loungeDepth - 0.15, Math.PI, [2, 0.1, 1.1], "#101418", false, 1.2);
  prop(
    "sofa",
    0,
    length + loungeDepth - 4,
    Math.PI,
    [2.6, 0.9, 0.85],
    pick(["#4d6b53", "#7a2f3a", "#2f4a6b"]),
  );
  prop("sofa", -3.2, loungeZ, Math.PI / 2, [2.2, 0.9, 0.85], "#5a5f66");
  prop("coffeeTable", 0, length + loungeDepth - 2.6, 0, [1.4, 0.7, 0.42], "#4a3424");
  prop("vending", 8.3, length + 1.5, -Math.PI / 2, [1, 0.8, 1.9], "#c0392b");
  prop("table", 5, loungeZ + 1, 0, [1.6, 1, 0.75], "#d8d2c6");
  seat(4.3, loungeZ + 0.1, 0, "#3c4650", 0.5);
  seat(5.7, loungeZ + 1.9, Math.PI, "#3c4650", 0.4);
  person(0.4, length + loungeDepth - 4, Math.PI, "sitting");
  if (chance(0.6)) person(-0.6, length + loungeDepth - 4, Math.PI, "sitting");
  light(0, loungeZ, height - 0.05, "#fff1dc", 0.9);
}

/** A shop on Green Street, by kind: a single room with a counter and its own fittings. */
function planShop(plan: Planner, kind: InteriorKind): void {
  const { between, pick, chance, room, shell, prop, light, person, exitDoor, seat, clutterOn } =
    plan;
  const width = between(9, 12);
  const depth = between(12, 16);
  const height = 3.4;
  const looks: Record<string, { wall: string[]; floor: string[]; light: string }> = {
    cafe: { wall: ["#e9dcc6", "#d8c3a5"], floor: ["#7a5a3e", "#9a7a5a"], light: "#ffe2b8" },
    pizza: { wall: ["#f2e6d0", "#e8d5b7"], floor: ["#8a2f2f", "#5a3a2a"], light: "#ffe8c8" },
    bar: { wall: ["#4a3036", "#33303f"], floor: ["#5a3f2c", "#3f3a3a"], light: "#ffb878" },
    convenience: { wall: ["#f4f6f6", "#eef2f0"], floor: ["#c9ccc8", "#d8d8d2"], light: "#f4fbff" },
    bookstore: { wall: ["#e6dccb", "#d9cdb8"], floor: ["#6f5a44", "#5a4a3a"], light: "#ffe8c8" },
    phones: { wall: ["#f2f4f6", "#e9edf1"], floor: ["#d8dde2", "#b8bec5"], light: "#f1f7ff" },
  };
  const look = looks[kind] ?? looks.cafe;
  const wall = pick(look.wall);
  const box = { x: 0, z: depth / 2, width, depth };
  shell(box, height, wall, false, [0]);
  exitDoor(wall);
  room(box, height, pick(look.floor), wall, kind === "bar" ? "#1a1416" : "#efeae0");
  for (let x = -width / 4; x <= width / 4; x += width / 2) {
    for (let z = depth / 4; z < depth; z += depth / 2) {
      light(x, z, height - 0.1, look.light, kind === "bar" ? 0.65 : 0.75);
    }
  }
  const back = depth - 1.6;
  if (kind === "cafe") {
    prop("counter", 0, back, Math.PI, [width - 3, 0.9, 1.05], pick(["#6b4a2f", "#2f3b2f"]));
    prop("espresso", -1.2, back, Math.PI, [0.6, 0.45, 0.45], "#c9ccd0", false, 1.05);
    prop("pastryCase", 1.4, back - 0.1, Math.PI, [1.4, 0.6, 0.5], "#f6efe2", false, 1.05);
    prop("menuBoard", 0, depth - 0.12, Math.PI, [width - 4, 0.05, 1.2], "#1f2a24", false, 2.0);
    person(between(-1.5, 1.5), depth - 0.8, Math.PI);
    for (let index = 0; index < 5; index += 1) {
      const x = between(-width / 2 + 1.5, width / 2 - 1.5);
      const z = between(2.5, back - 2.5);
      prop("roundTable", x, z, 0, [0.8, 0.8, 0.75], "#d8c3a5");
      seat(x - 0.6, z, Math.PI / 2, "#3c2f26", 0.5);
      seat(x + 0.6, z, -Math.PI / 2, "#3c2f26", 0.3);
      clutterOn(x, z, 0.75, 0.6, 0.6);
    }
    prop("sofa", -width / 2 + 0.6, back - 3, Math.PI / 2, [2, 0.9, 0.85], "#7a2f3a");
    if (chance(0.6)) person(-width / 2 + 0.6, back - 3, Math.PI / 2, "sitting");
    prop("plant", width / 2 - 0.7, 1.2, 0, [0.6, 0.6, 1.4], "#3f7d3a");
  } else if (kind === "pizza") {
    prop("counter", 0, back, Math.PI, [width - 3, 0.9, 1.05], "#c0392b");
    prop("oven", width / 2 - 1.5, depth - 0.8, Math.PI, [1.6, 1.2, 1.8], "#8a7a6a");
    prop("menuBoard", -1, depth - 0.12, Math.PI, [width - 5, 0.05, 1.1], "#1c1c1c", false, 2.1);
    person(between(-1, 1), depth - 0.8, Math.PI);
    for (let z = 2.5; z < back - 2; z += 2.2) {
      prop("booth", -width / 2 + 1.1, z, Math.PI / 2, [1.6, 2, 1.1], "#a83232");
      prop("table", -width / 2 + 1.6, z, 0, [0.9, 1.2, 0.75], "#f2efe6");
      if (chance(0.5)) person(-width / 2 + 0.9, z - 0.4, Math.PI / 2, "sitting");
      prop("table", 1.5, z, 0, [1, 0.9, 0.75], "#f2efe6");
      seat(1.5, z - 0.7, 0, "#2b2b2b", 0.4);
      seat(1.5, z + 0.7, Math.PI, "#2b2b2b", 0.4);
      clutterOn(1.5, z, 0.75, 0.8, 0.6);
    }
  } else if (kind === "bar") {
    // A long bar down one side with stools, bottles glowing behind it, booths opposite.
    prop("counter", width / 2 - 2.2, depth / 2 + 1, 0, [0.9, depth - 5, 1.1], "#4a2a1a");
    prop(
      "bottles",
      width / 2 - 0.3,
      depth / 2 + 1,
      -Math.PI / 2,
      [depth - 5, 0.3, 1.4],
      "#e0a33a",
      false,
      1.2,
    );
    person(width / 2 - 1.2, depth / 2 + between(-2, 2), -Math.PI / 2);
    for (let z = 4; z < depth - 2; z += 1.1) {
      prop("stool", width / 2 - 3.2, z, -Math.PI / 2, [0.4, 0.4, 0.75], "#2b2b2b", false);
      if (chance(0.45)) person(width / 2 - 3.2, z, -Math.PI / 2, "sitting");
    }
    for (let z = 3; z < depth - 2; z += 2.4) {
      prop("booth", -width / 2 + 1.1, z, Math.PI / 2, [1.6, 2.2, 1.2], "#5a1f2a");
      prop("table", -width / 2 + 1.7, z, 0, [0.8, 1.2, 0.75], "#2a1a12");
      if (chance(0.6)) person(-width / 2 + 0.9, z, Math.PI / 2, "sitting");
    }
    prop(
      "neonSign",
      -width / 2 + 0.12,
      depth - 3,
      Math.PI / 2,
      [2.4, 0.04, 0.7],
      pick(["#ff2a6d", "#05d9e8", "#f9f871"]),
      false,
      2.1,
    );
    prop(
      "neonSign",
      0,
      depth - 0.12,
      Math.PI,
      [2, 0.04, 0.6],
      pick(["#b388ff", "#ff9f1c"]),
      false,
      2.2,
    );
    light(width / 2 - 2.2, depth / 2, height - 0.3, "#ff8a3d", 0.6);
  } else if (kind === "convenience") {
    prop("counter", -width / 2 + 2, 2.8, Math.PI / 2, [1, 2.4, 1.0], "#d0d4d8");
    prop("register", -width / 2 + 2, 2.4, Math.PI / 2, [0.4, 0.4, 0.3], "#2b2f36", false, 1.0);
    person(-width / 2 + 1.1, 2.8, Math.PI / 2);
    for (let x = -width / 2 + 4; x < width / 2 - 2; x += 2.2) {
      prop("shelf", x, depth / 2 + 0.5, 0, [0.9, depth - 7, 1.7], "#e9edf1");
    }
    for (let x = -width / 2 + 1; x < width / 2 - 0.5; x += 1.1) {
      prop("fridge", x, depth - 0.5, Math.PI, [1, 0.8, 2], "#cfd8dc");
    }
    person(between(-1, 2), between(5, depth - 3), between(0, Math.PI * 2));
  } else if (kind === "bookstore") {
    prop("counter", width / 2 - 2, 2.6, -Math.PI / 2, [1, 2.4, 1.0], "#6b4a2f");
    prop("register", width / 2 - 2, 2.2, -Math.PI / 2, [0.4, 0.4, 0.3], "#2b2f36", false, 1.0);
    person(width / 2 - 1.1, 2.6, -Math.PI / 2);
    for (let z = 2; z < depth - 1; z += 1.2) {
      prop("bookshelf", -width / 2 + 0.35, z + 0.6, Math.PI / 2, [0.5, 1.2, 2.4], "#6b4a2f");
    }
    for (let x = -width / 2 + 1; x < width / 2 - 1; x += 1.2) {
      prop("bookshelf", x + 0.6, depth - 0.35, Math.PI, [1.2, 0.5, 2.4], "#6b4a2f");
    }
    for (let index = 0; index < 3; index += 1) {
      const x = between(-1, width / 2 - 3);
      const z = 5 + index * 3;
      prop("displayTable", x, z, 0, [1.6, 1, 0.8], "#8a6a48");
      clutterOn(x, z, 0.8, 1.4, 0.8);
    }
    prop("armchair", width / 2 - 1.2, depth - 3, -Math.PI / 2, [0.9, 0.9, 0.85], "#7a2f3a");
    if (chance(0.6)) person(width / 2 - 1.2, depth - 3, -Math.PI / 2, "sitting");
    person(-width / 2 + 1.6, between(4, depth - 3), -Math.PI / 2);
  } else {
    // A phone shop: display tables of glowing phones, a wall of screens, a repair counter.
    prop("counter", 0, back, Math.PI, [width - 4, 0.9, 1.0], "#f2f4f6");
    prop("menuBoard", 0, depth - 0.12, Math.PI, [width - 3, 0.05, 1.4], "#0b1424", false, 1.8);
    person(between(-1.5, 1.5), depth - 0.8, Math.PI);
    for (let z = 3; z < back - 2; z += 3) {
      for (const x of [-width / 4, width / 4]) {
        prop("displayTable", x, z, 0, [2, 1, 0.9], "#e9edf1");
        for (let phone = -2; phone <= 2; phone += 1) {
          prop("computer", x + phone * 0.35, z, 0, [0.12, 0.02, 0.22], "#111", false, 0.9);
        }
        if (chance(0.5)) person(x + between(-0.8, 0.8), z - 0.9, 0);
      }
    }
  }
}

/** The kind of interior a shop has, from words in its name. */
export function shopInteriorKind(name: string, roll: number): InteriorKind {
  const lower = name.toLowerCase();
  // Checked in this order, so "Ion Phones" is a phone shop and not a pho noodle bar.
  const kinds: [InteriorKind, string[]][] = [
    [
      "phones",
      ["phones", "bytes", "optics", "repair", "overclock", "bit bazaar", "watches", "lamps"],
    ],
    ["bookstore", ["books", "paper", "records", "vinyl", "print", "thrift"]],
    ["convenience", ["market", "pharmacy", "mart", "cleaners", "florist"]],
    ["bar", ["bar", "lounge", "arcade", "lanes", "games", "gaming", "cinema"]],
    [
      "cafe",
      [
        "coffee",
        "cafe",
        "kafe",
        "brew",
        "grind",
        "bakery",
        "bagel",
        "tea",
        "juice",
        "kettle",
        "scoops",
        "shift",
      ],
    ],
    [
      "pizza",
      [
        "pizza",
        "slice",
        "ember",
        "grill",
        "burger",
        "taco",
        "diner",
        "ramen",
        "noodle",
        "wok",
        "pho",
        "dumpling",
        "sushi",
        "shawarma",
        "wings",
        "deli",
        "pretzel",
        "saffron",
        "spice",
      ],
    ],
  ];
  for (const [kind, words] of kinds) {
    if (words.some((word) => lower.includes(word))) {
      return kind;
    }
  }
  const fallback: InteriorKind[] = ["bar", "convenience", "cafe", "bookstore"];
  return fallback[Math.floor(roll * fallback.length) % fallback.length];
}

/** Lays out the inside of a building of a kind. The same kind, name and seed give the same rooms. */
export function planInterior(kind: InteriorKind, name: string, seed: number): Interior {
  const plan = createPlanner(kind, name, seed);
  switch (kind) {
    case "academic":
      planAcademic(plan);
      break;
    case "library":
      planLibrary(plan);
      break;
    case "union":
      planUnion(plan);
      break;
    case "engineering":
      planEngineering(plan);
      break;
    case "theater":
      planTheater(plan);
      break;
    case "dorm":
      planDorm(plan);
      break;
    default:
      planShop(plan, kind);
  }
  return plan.interior;
}

/** The footprint of a prop on the plan, turned to face its way. */
export function footprintOf(item: {
  x: number;
  z: number;
  facing: number;
  size: [number, number, number];
}): Box {
  const [width, depth] = item.size;
  const cos = Math.abs(Math.cos(item.facing));
  const sin = Math.abs(Math.sin(item.facing));
  return {
    x: item.x,
    z: item.z,
    width: width * cos + depth * sin,
    depth: width * sin + depth * cos,
  };
}

/** Whether a body of some radius standing at a spot would be inside a wall or solid furniture. */
export function isBlockedInside(interior: Interior, x: number, z: number, radius: number): boolean {
  const overlaps = (box: Box): boolean =>
    Math.abs(x - box.x) < box.width / 2 + radius && Math.abs(z - box.z) < box.depth / 2 + radius;
  return (
    interior.walls.some((wall) => wall.bottom < 2 && overlaps(wall)) ||
    interior.props.some((item) => item.isSolid && overlaps(footprintOf(item)))
  );
}

/** Whether a spot is near enough the entrance door to leave by it. */
export function isAtExit(x: number, z: number): boolean {
  return Math.hypot(x, z) < EXIT_REACH_METERS;
}
