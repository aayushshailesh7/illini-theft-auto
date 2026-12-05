import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShapeUtils,
  Vector2,
  type Texture,
  type Vector3,
} from "three";
import {
  addLedge,
  addPanel,
  addQuad,
  emptyMeshData,
  paintFrom,
  showPictureOnPanel,
  toGeometry,
  type MeshData,
} from "./meshData";
import { pushUpwardTriangle } from "./meshWinding";
import {
  chooseRoof,
  planFlatRoof,
  planPitchedRoof,
  roofAxis,
  type RoofBeam,
  type RoofProp,
  type RoofSite,
  type RoofSurface,
} from "./roofPlan";
import { createRoofProps, flatRoofMaterial, shadeRoofTiles } from "./worldRoofs";
import { wetSurface, type WetUniforms } from "./worldWetness";
import { DETAIL_LAYER } from "./worldShadows";
import {
  BILLBOARD_COLUMNS,
  BILLBOARD_ROWS,
  createBillboards,
  createBladeSigns,
  createShopSigns,
  SHOP_NAMES,
  signArea,
} from "./signs";
import {
  createNightUniforms,
  LIGHTING,
  lightFacadesAtNight,
  lightWindowRooms,
  type Lighting,
} from "./worldNightLights";
import {
  addCornerStrips,
  addGeorgianWindow,
  addNeonStrip,
  addEntrance,
  addGableRoof,
  addPitchedRoof,
  addSteelBands,
  addStorefront,
  addTowerCrown,
  addTrim,
  addWindowUnit,
  createMainStreetFinder,
  createNearestStreet,
  facadeStyleOf,
  type DoorSpot,
  type FacadeStyle,
  type ShopDoor,
  type ShopSign,
} from "./worldFacades";
import type { Building, BuildingKind, World } from "./worldData";
import {
  grainMaterial,
  surfaceMaterial,
  type Surface,
  type SurfaceName,
  type Surfaces,
} from "./worldSurfaces";

/**
 * Georgian and tower walls are divided into bays this wide and floors this tall, with one
 * window in each; other buildings have their own (see WINDOW_STYLES).
 */
const BAY_WIDTH_METERS = 3.6;
const FLOOR_HEIGHT_METERS = 3.3;
/** Shop windows on the ground floor are wider and taller, and start near the pavement. */
const SHOP_WINDOW_HEIGHT_METERS = 2.5;
const SHOP_SILL_HEIGHT_METERS = 0.35;
/** The frame shows as a border this wide around the glass. */
const FRAME_BORDER_METERS = 0.08;
/** How far window frames stand out of the wall, with the glass set back inside them. */
const REVEAL_DEPTH_METERS = { window: 0.13, shop: 0.09, modern: 0.05 };
/** How far the glass stands out from the wall, so it is drawn in front of it. */
const GLASS_OFFSET_METERS = 0.045;
/** The narrowest wall that still gets windows: anything less is a corner or a recess. */
const NARROWEST_WINDOWED_WALL_METERS = 1.2;
/** Anything lower than this, such as a shed, gets no windows: one would not fit. */
const LOWEST_WINDOWED_METERS = 3.2;
/** The low wall around the edge of a flat roof, and the coping that caps it. */
const PARAPET_HEIGHT_METERS = 0.7;
const PARAPET_THICKNESS_METERS = 0.3;
const COPING_METERS = { thickness: 0.07, overhang: 0.05 };
/** Precast stone, metal flashing, or dark metal, one per building. */
const COPING_COLORS = ["#d9d4c8", "#9aa1a6", "#e2ddd2", "#5a5e63", "#c9c3b6"];
const FRAME_COLOR = "#e4dfd3";
/** Georgian sash windows are taller and narrower; tower windows fill most of each bay. */
const GEORGIAN_WINDOW = { width: 1.35, height: 2.25, sill: 0.75 };
const TOWER_WINDOW = { height: 2.35, sill: 0.55, pier: 0.7 };
const LIMESTONE_COLOR = "#efe6d6";
const SLATE_COLOR = "#545b62";
const SIGN_COLOR = "#24282d";
/** Shop awnings, one colour per building. */
const AWNING_COLORS = ["#7a1f24", "#1f4d3a", "#1d2f57", "#c4561d", "#2b2b2b", "#7c6a3c"];
/** Pale concrete and metal panels on the modern towers. */
const TOWER_TINTS = ["#dcdad5", "#c9ccd0", "#e6e1d8"];
/**
 * What gives each building its own character, so no two neighbours look alike: the size and
 * spacing of its windows (ordinary, narrow and tall, wide, small, ribbon, tall picture), how
 * tall its storeys are, the colour of its window frames, the tint of its glass, and on some,
 * a neon strip along the roofline that glows at night.
 */
const WINDOW_STYLES = [
  { width: 1.5, height: 1.9, sill: 0.9, bay: 3.6 },
  { width: 1.0, height: 2.1, sill: 0.8, bay: 2.6 },
  { width: 2.6, height: 1.6, sill: 1.0, bay: 3.6 },
  { width: 0.9, height: 1.3, sill: 1.1, bay: 3.0 },
  { width: 3.1, height: 1.4, sill: 1.0, bay: 3.4 },
  { width: 1.8, height: 2.3, sill: 0.5, bay: 4.2 },
];
const STOREY_HEIGHTS = [3.0, 3.3, 3.3, 3.6, 4.0];
const FRAME_COLORS = ["#e4dfd3", "#2b2b2b", "#5a4632", "#2f4f3a", "#7a2e22", "#c9ccd0"];
const GLASS_COLORS = ["#6d7e89", "#5f7a6a", "#8a7560", "#4b5560", "#7f95a8", "#3e5a73"];
/** The share of buildings, other than houses and campus buildings, with a neon roofline. */
const NEON_ROOFLINE_SHARE = 0.3;
const NEON_ROOFLINE_COLORS = ["#ff2a6d", "#05d9e8", "#b388ff", "#7cff6b", "#ff9f1c"];
const NEON_STRIP_GLOW = { day: 0, night: 1.2 };
const ANTENNA_COLOR = "#2a2d31";

/** Modern engineering buildings: glass in nearly the whole of every bay, in steel frames. */
const MODERN_BAY_METERS = 3.0;
const MODERN_FRAME_COLOR = "#3b4148";
const MODERN_GLASS_COLORS = ["#5e7d99", "#4e6f86", "#6b8a96"];
const MODERN_CLADDING: { surface: SurfaceName; tint: string }[] = [
  { surface: "stone", tint: "#a7aeb5" },
  { surface: "brick", tint: "#ffffff" },
  { surface: "stone", tint: "#c4c9cc" },
  { surface: "brick", tint: "#e6c9b6" },
];
/** Front doors, one colour per building. */
const DOOR_COLORS = ["#2b2b2b", "#6b1f1f", "#1f3a5a", "#2f4a33", "#5a3b22", "#8a8f95"];
const STEEL_COLOR = "#3a3f46";
const STEP_COLOR = "#cfccc4";
const WINDOW_UNIT_COLOR = "#c8cbcd";
/** Flats get plain windows: ordinary, narrow and tall, or small. */
const FLAT_WINDOW_STYLES = [0, 1, 3];
/** The ribbon windows, which have no sill of their own. */
const RIBBON_WINDOWS = 4;
/** Neighbours this close are checked so a building does not look the same as one of them. */
const NEIGHBOUR_METERS = 45;

/** Tower billboards, in metres. */
const BILLBOARD = { width: 14, height: 7 };
/** How brightly named signs, billboards and windows glow by day and at night. */
const SIGN_GLOW = { day: 0, night: 1.5 };
const BILLBOARD_GLOW = { day: 0.6, night: 1.4 };
const WINDOW_GLOW = { day: 0, night: 0.7 };
/** Shops' lights are on by day too, so the shop shows through the window, less bright. */
const SHOP_WINDOW_GLOW = { day: 0.3, night: 0.7 };
const BLADE_GLOW = { day: 0.1, night: 1.7 };
const DOOR_LAMP_GLOW = { day: 0.1, night: 2.4 };
/** Tower crowns of lights, and awnings lit from inside their shops at night. */
const CROWN_GLOW = { day: 0, night: 1.6 };
const AWNING_GLOW = { day: 0, night: 0.45 };
/** Towers' corner strips and crowns of lights, one colour per tower. */
const TOWER_LIGHT_COLORS = ["#05d9e8", "#ff2a6d", "#b388ff", "#f4f8ff", "#00ffc8"];
/** Green Street buildings with a big sign on the roof, facing the street, and with a billboard. */
const ROOFTOP_SIGN_SHARE = 0.35;
const ROOFTOP_SIGN = { width: 7, height: 1.8, setBack: 1.2, lift: 0.5 };
const STREET_BILLBOARD_SHARE = 0.3;
/** Shop windows on the ground floor start lower and are taller than this. */
const SHOP_WINDOW_TOP_BELOW_METERS = 1.2;
const SHOP_WINDOW_TALLER_THAN_METERS = 1.8;

/**
 * Which photo-scanned surface clads a building, and in what tint, by kind of building.
 * Campus buildings are mostly red brick with some limestone, as the real campus is.
 */
const CLADDING: Record<BuildingKind, { surface: SurfaceName; tint: string }[]> = {
  campus: [
    { surface: "brick", tint: "#ffffff" },
    { surface: "brick", tint: "#e6c9bb" },
    { surface: "brick", tint: "#ffffff" },
    { surface: "stone", tint: "#fff4e2" },
  ],
  apartments: [
    { surface: "brick", tint: "#ffffff" },
    { surface: "stone", tint: "#d9d7d2" },
    { surface: "brick", tint: "#d9c2b5" },
    { surface: "stone", tint: "#f2ece2" },
  ],
  home: [
    { surface: "stone", tint: "#ffffff" },
    { surface: "stone", tint: "#e4ecf0" },
    { surface: "stone", tint: "#e3e9d6" },
    { surface: "stone", tint: "#f6dfc4" },
    { surface: "brick", tint: "#ffffff" },
  ],
  shop: [
    { surface: "brick", tint: "#ffffff" },
    { surface: "stone", tint: "#f2e6d2" },
    { surface: "stone", tint: "#d6d3cd" },
  ],
  worship: [
    { surface: "stone", tint: "#efe3cf" },
    { surface: "brick", tint: "#ffffff" },
  ],
  utility: [
    { surface: "stone", tint: "#cfcfca" },
    { surface: "stone", tint: "#b8b6b0" },
  ],
  other: [
    { surface: "brick", tint: "#ffffff" },
    { surface: "stone", tint: "#ece4d6" },
    { surface: "stone", tint: "#d4d2cc" },
    { surface: "brick", tint: "#e0c4b6" },
  ],
};

/** The colours of shingles on pitched roofs, which from above read as a dark grain. */
const SHINGLE_COLORS = ["#5e5753", "#4c4a48", "#5a4a40", "#454341", "#6a5f55"];

/** A rectangle of ground covered by one aerial photo, in metres from the world's origin. */
export interface GroundTile {
  row: number;
  column: number;
  west: number;
  south: number;
  width: number;
  height: number;
}

/** A number scrambled from a building's place in the list, so neighbours differ. */
function scramble(index: number): number {
  return Math.imul(index + 1, 2654435761) >>> 0;
}

/** What a building is clad in. The same building always gets the same cladding. */
export function claddingOf(
  kind: BuildingKind,
  index: number,
): { surface: SurfaceName; tint: string } {
  const choices = CLADDING[kind];
  return choices[scramble(index) % choices.length];
}

/** The photo tiles that cover the world, each with the patch of ground it shows. */
export function groundTilesOf(world: World): GroundTile[] {
  const { area, ground } = world.info;
  const southWest = world.toLocal({ lng: area.west, lat: area.south });
  const northEast = world.toLocal({ lng: area.east, lat: area.north });
  const width = (northEast.east - southWest.east) / ground.columns;
  const height = (northEast.north - southWest.north) / ground.rows;
  const tiles: GroundTile[] = [];
  for (let row = 0; row < ground.rows; row += 1) {
    for (let column = 0; column < ground.columns; column += 1) {
      tiles.push({
        row,
        column,
        west: southWest.east + column * width,
        south: southWest.north + row * height,
        width,
        height,
      });
    }
  }
  return tiles;
}

/** The colour of a building's shingles. It never changes between visits. */
export function shingleColorOf(index: number): string {
  return SHINGLE_COLORS[scramble(index * 31 + 7) % SHINGLE_COLORS.length];
}

/** The area inside a ring, in square metres, whichever way round it goes. */
export function areaOf(ring: number[]): number {
  let twiceArea = 0;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    twiceArea += ring[index] * ring[index + 3] - ring[index + 2] * ring[index + 1];
  }
  return Math.abs(twiceArea) / 2;
}

/** True if a point is inside a ring, by counting how many of its edges a line east crosses. */
export function isInsideRing(ring: number[], east: number, north: number): boolean {
  let isInside = false;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    const [east0, north0, east1, north1] = ring.slice(index, index + 4);
    if (north0 > north !== north1 > north) {
      const crossing = east0 + ((north - north0) / (north1 - north0)) * (east1 - east0);
      if (crossing > east) {
        isInside = !isInside;
      }
    }
  }
  return isInside;
}

/**
 * True if a ring's points go anticlockwise, seen from above. Mapped outlines go either way,
 * and which way says which side of each wall is outside.
 */
export function isAnticlockwise(ring: number[]): boolean {
  let twiceArea = 0;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    twiceArea += ring[index] * ring[index + 3] - ring[index + 2] * ring[index + 1];
  }
  return twiceArea > 0;
}

/** The meshes a storey of windows adds to. */
interface WindowParts {
  frames: MeshData;
  glass: MeshData;
  trim: MeshData;
  units: MeshData;
}

/**
 * Windows for one storey of one wall: a frame and a pane of glass in every bay, sized by the
 * building's style and character, with stone sills on ordinary windows, glazing bars and
 * stone surrounds on Georgian ones, and now and then an air-conditioning unit on flats.
 */
/**
 * A window's frame as four bars standing out of the wall round the glass, so the glass sits
 * back in a recess: only the faces that can be seen, the fronts and the insides of the
 * opening (the reveals, which the sun lights or shades by the time of day).
 */
function addWindowSurround(
  frames: MeshData,
  pointAlong: (distance: number, offset: number) => [number, number],
  outward: [number, number],
  opening: {
    left: number;
    right: number;
    bottom: number;
    top: number;
    border: number;
    depth: number;
  },
): void {
  const { left, right, bottom, top, border, depth } = opening;
  const sidesOnly = { top: false, bottom: false };
  addLedge(frames, pointAlong, outward, left - border, left, bottom - border, top + border, depth, {
    ...sidesOnly,
    startEnd: false,
  });
  addLedge(
    frames,
    pointAlong,
    outward,
    right,
    right + border,
    bottom - border,
    top + border,
    depth,
    {
      ...sidesOnly,
      endEnd: false,
    },
  );
  const endsOff = { startEnd: false, endEnd: false };
  addLedge(frames, pointAlong, outward, left, right, top, top + border, depth, {
    ...endsOff,
    top: false,
  });
  addLedge(frames, pointAlong, outward, left, right, bottom - border, bottom, depth, {
    ...endsOff,
    bottom: false,
  });
}

function addWindows(
  parts: WindowParts,
  wall: { from: [number, number]; to: [number, number]; outward: [number, number] },
  floorHeight: number,
  isShopFront: boolean,
  style: FacadeStyle,
  character: Character,
): void {
  const { from, to, outward } = wall;
  const windowStyle = character.windows;
  const [east0, north0] = from;
  const length = Math.hypot(to[0] - east0, to[1] - north0);
  const alongEast = (to[0] - east0) / length;
  const alongNorth = (to[1] - north0) / length;
  const bayWidth =
    style === "plain" ? windowStyle.bay : style === "modern" ? MODERN_BAY_METERS : BAY_WIDTH_METERS;
  const bays = Math.max(1, Math.round(length / bayWidth));
  const bayLength = length / bays;
  const isGeorgian = style === "georgian" && !isShopFront;
  const isTower = style === "tower" && !isShopFront;
  const isModern = style === "modern" && !isShopFront;
  let width = Math.min(windowStyle.width, bayLength - 0.4);
  let height = windowStyle.height;
  let sillHeight = windowStyle.sill;
  if (isShopFront) {
    [width, height, sillHeight] = [
      bayLength - 0.5,
      SHOP_WINDOW_HEIGHT_METERS,
      SHOP_SILL_HEIGHT_METERS,
    ];
  } else if (isGeorgian) {
    width = Math.min(GEORGIAN_WINDOW.width, bayLength - 0.8);
    [height, sillHeight] = [GEORGIAN_WINDOW.height, GEORGIAN_WINDOW.sill];
  } else if (isTower) {
    width = bayLength - TOWER_WINDOW.pier;
    [height, sillHeight] = [TOWER_WINDOW.height, TOWER_WINDOW.sill];
  } else if (isModern) {
    [width, height, sillHeight] = [bayLength - 0.2, character.storeyHeight - 0.85, 0.45];
  }
  if (width < 0.6) {
    return;
  }
  const hasSill =
    style === "plain" && !isShopFront && windowStyle !== WINDOW_STYLES[RIBBON_WINDOWS];
  const sill = floorHeight + sillHeight;
  const pointAlong = (distance: number, offset: number): [number, number] => [
    east0 + alongEast * distance + outward[0] * offset,
    north0 + alongNorth * distance + outward[1] * offset,
  ];
  // How far the frame stands out of the wall: the glass sits back inside it, in shadow.
  const revealDepth = isShopFront
    ? REVEAL_DEPTH_METERS.shop
    : isModern
      ? REVEAL_DEPTH_METERS.modern
      : REVEAL_DEPTH_METERS.window;
  for (let bay = 0; bay < bays; bay += 1) {
    const middle = (bay + 0.5) * bayLength;
    const border = FRAME_BORDER_METERS;
    addWindowSurround(parts.frames, pointAlong, outward, {
      left: middle - width / 2,
      right: middle + width / 2,
      bottom: sill,
      top: sill + height,
      border,
      depth: revealDepth,
    });
    addPanel(
      parts.glass,
      pointAlong(middle - width / 2, GLASS_OFFSET_METERS),
      pointAlong(middle + width / 2, GLASS_OFFSET_METERS),
      sill,
      sill + height,
      outward,
    );
    if (isGeorgian) {
      addGeorgianWindow(parts.frames, parts.trim, pointAlong, outward, middle, width, sill, height);
    }
    if (hasSill) {
      // A stone sill and lintel, solid enough to throw a shadow down the wall.
      addLedge(
        parts.trim,
        pointAlong,
        outward,
        middle - width / 2 - 0.12,
        middle + width / 2 + 0.12,
        sill - border - 0.1,
        sill - border,
        0.14,
      );
      addLedge(
        parts.trim,
        pointAlong,
        outward,
        middle - width / 2 - border - 0.06,
        middle + width / 2 + border + 0.06,
        sill + height + border,
        sill + height + border + 0.2,
        0.05,
        { top: false },
      );
    }
    // The same windows always have units: a number scrambled from where the window is.
    const unitRoll = Math.abs(
      Math.sin(east0 * 12.9898 + north0 * 78.233 + middle * 3.7 + sill * 5.1),
    );
    if (character.hasWindowUnits && floorHeight > 0 && unitRoll % 1 < 0.12) {
      addWindowUnit(parts.units, pointAlong, middle, sill - border);
    }
  }
}

/** Where the parts of a building's walls go, each gathered into its own mesh. */
interface WallParts {
  walls: MeshData;
  parapets: MeshData;
  coping: MeshData;
  frames: MeshData;
  glass: MeshData;
  trim: MeshData;
  awnings: MeshData;
  signs: MeshData;
  blades: MeshData;
  namedSigns: MeshData;
  billboards: MeshData;
  /** Every named shop sign added so far, for lighting the nearest ones at night. */
  shopSigns: ShopSign[];
  shopDoors: ShopDoor[];
  neonStrips: MeshData;
  units: MeshData;
  steel: MeshData;
}

/** A building's own character. See WINDOW_STYLES. */
interface Character {
  windows: (typeof WINDOW_STYLES)[number];
  storeyHeight: number;
  frameColor: string;
  glassColor: string;
  neonRoofline: string | null;
  /** A stone cornice along the top of the walls. */
  hasCornice: boolean;
  doorColor: string;
  /** Air-conditioning units under some windows, as flats have. */
  hasWindowUnits: boolean;
  /** A gable roof instead of a flat one, if the outline is a rectangle. */
  hasGable: boolean;
}

/**
 * A building's character, which is always the same for the same building. `variant` picks
 * another character for it, used when it would otherwise look like a neighbour.
 */
function characterOf(
  building: Building,
  index: number,
  variant: number,
  style: FacadeStyle,
): Character {
  const roll = (salt: number): number =>
    (scramble(index * 17 + salt + variant * 101) % 1000) / 1000;
  const pick = <T>(list: readonly T[], salt: number): T =>
    list[scramble(index * 17 + salt + variant * 101) % list.length];
  const { kind } = building;
  const mayGlow = kind !== "home" && kind !== "campus";
  const isModern = style === "modern";
  const windowChoices =
    kind === "apartments"
      ? FLAT_WINDOW_STYLES.map((choice) => WINDOW_STYLES[choice])
      : WINDOW_STYLES;
  return {
    windows: pick(windowChoices, 1),
    storeyHeight: kind === "campus" ? FLOOR_HEIGHT_METERS : pick(STOREY_HEIGHTS, 2),
    frameColor: isModern
      ? MODERN_FRAME_COLOR
      : kind === "campus"
        ? FRAME_COLOR
        : pick(FRAME_COLORS, 3),
    glassColor: isModern ? pick(MODERN_GLASS_COLORS, 4) : pick(GLASS_COLORS, 4),
    neonRoofline: mayGlow && roll(11) < NEON_ROOFLINE_SHARE ? pick(NEON_ROOFLINE_COLORS, 5) : null,
    hasCornice: style === "plain" && kind !== "home" && roll(6) < 0.5,
    doorColor: pick(DOOR_COLORS, 7),
    hasWindowUnits: kind === "apartments" && style === "plain" && roll(8) < 0.5,
    hasGable:
      style === "plain" &&
      (kind === "shop" || kind === "other" || kind === "apartments") &&
      building.height <= 15 &&
      roll(9) < 0.4,
  };
}

/** What clads a building: by style for towers and modern buildings, by kind for the rest. */
function claddingFor(
  style: FacadeStyle,
  building: Building,
  index: number,
  variant: number,
): { surface: SurfaceName; tint: string } {
  const choice = scramble(index + variant * 7);
  if (style === "tower") {
    return { surface: "stone", tint: TOWER_TINTS[choice % TOWER_TINTS.length] };
  }
  if (style === "modern") {
    return MODERN_CLADDING[choice % MODERN_CLADDING.length];
  }
  return claddingOf(building.kind, index + variant * 7);
}

/** The middle of a ring: the average of its points, leaving out the repeated last one. */
function centreOf(ring: number[]): [number, number] {
  let [east, north] = [0, 0];
  const points = ring.length / 2 - 1;
  for (let index = 0; index < points * 2; index += 2) {
    east += ring[index];
    north += ring[index + 1];
  }
  return [east / points, north / points];
}

/**
 * The wall a building's front door goes in: the one facing the nearest street most squarely,
 * or the longest if no street is near.
 */
function frontWall(
  building: Building,
  nearestStreet: (east: number, north: number) => [number, number] | null,
): { from: [number, number]; to: [number, number]; outward: [number, number] } | null {
  const outline = building.rings[0];
  const [centreEast, centreNorth] = centreOf(outline);
  const street = nearestStreet(centreEast, centreNorth);
  const towards = street ? [street[0] - centreEast, street[1] - centreNorth] : [0, 0];
  const towardsLength = Math.hypot(towards[0], towards[1]) || 1;
  const outwardSign = isAnticlockwise(outline) ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (let point = 0; point + 3 < outline.length; point += 2) {
    const from: [number, number] = [outline[point], outline[point + 1]];
    const to: [number, number] = [outline[point + 2], outline[point + 3]];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length < 4) {
      continue;
    }
    const outward: [number, number] = [
      (outwardSign * (to[1] - from[1])) / length,
      (outwardSign * -(to[0] - from[0])) / length,
    ];
    const facing = (outward[0] * towards[0] + outward[1] * towards[1]) / towardsLength;
    // Facing the street matters most; length breaks ties, and decides when there is no street.
    const score = (street ? facing * 100 : 0) + length;
    if (score > bestScore) {
      bestScore = score;
      best = { from, to, outward };
    }
  }
  return best;
}

/**
 * Adds the walls, windows, trim and parapet of a building, for every edge of every ring.
 * Walls facing a main street get shopfronts with awnings at street level, as on Green Street.
 */
function addWalls(
  parts: WallParts,
  building: Building,
  style: FacadeStyle,
  hasPitchedRoof: boolean,
  facesMainStreet: (
    from: [number, number],
    to: [number, number],
    outward: [number, number],
  ) => boolean,
  index: number,
  character: Character,
): void {
  const { height, kind } = building;
  const { storeyHeight } = character;
  const hasWindows = kind !== "utility" && height >= LOWEST_WINDOWED_METERS;
  const canHaveShops = kind === "shop" || kind === "apartments" || kind === "other";
  const floors = Math.max(1, Math.floor((height - 0.4) / storeyHeight));
  building.rings.forEach((ring, ringIndex) => {
    // For the outline, outside is to the right of an anticlockwise ring; for a courtyard,
    // which is a hole in the building, it is the other way round.
    const isOutline = ringIndex === 0;
    const outwardSign = isAnticlockwise(ring) === isOutline ? 1 : -1;
    let longestWall: Wall | null = null;
    for (let point = 0; point + 3 < ring.length; point += 2) {
      const edgeNumber = point / 2;
      const from: [number, number] = [ring[point], ring[point + 1]];
      const to: [number, number] = [ring[point + 2], ring[point + 3]];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (length < 0.05) {
        continue;
      }
      // To the right of the direction of travel along the ring.
      const outward: [number, number] = [
        (outwardSign * (to[1] - from[1])) / length,
        (outwardSign * -(to[0] - from[0])) / length,
      ];
      if (isOutline && length > (longestWall?.length ?? 0)) {
        longestWall = { from, to, outward, length };
      }
      addPanel(parts.walls, from, to, 0, height, outward);
      if (!hasPitchedRoof) {
        addParapet(parts.parapets, parts.coping, from, to, outward, height);
      }
      addTrim(parts.trim, from, to, outward, building, style, storeyHeight, character.hasCornice);
      if (style === "modern") {
        addSteelBands(parts.steel, from, to, outward, height, storeyHeight);
      }
      if (character.neonRoofline && isOutline) {
        const roofline = height + (hasPitchedRoof ? 0 : PARAPET_HEIGHT_METERS);
        addNeonStrip(parts.neonStrips, from, to, outward, roofline);
      }
      const hasShopFront =
        (kind === "shop" || (canHaveShops && isOutline && facesMainStreet(from, to, outward))) &&
        height >= LOWEST_WINDOWED_METERS;
      if (hasShopFront && isOutline) {
        const firstName = scramble(index * 7 + ringIndex * 31 + edgeNumber * 3) % SHOP_NAMES.length;
        parts.shopSigns.push(
          ...addStorefront(
            parts.awnings,
            parts.signs,
            parts.namedSigns,
            parts.blades,
            parts.shopDoors,
            from,
            to,
            outward,
            firstName,
          ),
        );
      }
      if (hasWindows && length >= NARROWEST_WINDOWED_WALL_METERS) {
        for (let floor = 0; floor < floors; floor += 1) {
          const isShopFront = hasShopFront && floor === 0;
          addWindows(
            parts,
            { from, to, outward },
            floor * storeyHeight,
            isShopFront,
            style,
            character,
          );
        }
      }
    }
    if (style === "tower" && longestWall && longestWall.length > BILLBOARD.width + 2) {
      addBillboard(parts.billboards, longestWall, height, index);
    }
  });
}

/** One wall of a building's outline: its ends on the ground plan, which way it faces, its length. */
interface Wall {
  from: [number, number];
  to: [number, number];
  outward: [number, number];
  length: number;
}

/** A big glowing advert near the top of a tower's longest wall. */
function addBillboard(billboards: MeshData, wall: Wall, height: number, index: number): void {
  const { from, to, outward, length } = wall;
  const along = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const at = (distance: number): [number, number] => [
    from[0] + along[0] * distance + outward[0] * 0.35,
    from[1] + along[1] * distance + outward[1] * 0.35,
  ];
  const top = height - 4;
  addPanel(
    billboards,
    at(length / 2 - BILLBOARD.width / 2),
    at(length / 2 + BILLBOARD.width / 2),
    top - BILLBOARD.height,
    top,
    outward,
  );
  showPictureOnPanel(
    billboards,
    signArea(index, BILLBOARD_COLUMNS, BILLBOARD_ROWS),
    along,
    outward,
  );
}

/** Makes a material glow with each vertex's own `glow` colour, as strongly as `strength` says. */
function addVertexGlow(material: MeshStandardMaterial, strength: { value: number }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glowStrength = strength;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vGlow;\nuniform float glowStrength;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * glowStrength;",
      );
  };
}

/**
 * Makes a material glow with each vertex's own `glow` colour, slowly cycling through the
 * colours of the rainbow and with a light chasing round, as LED crowns on towers do.
 */
function addChangingGlow(
  material: MeshStandardMaterial,
  strength: { value: number },
  time: { value: number },
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glowStrength = strength;
    shader.uniforms.glowTime = time;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 glow;\nvarying vec3 vGlow;\nvarying vec3 vGlowAt;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvGlow = glow;\nvGlowAt = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vGlow;\nvarying vec3 vGlowAt;\nuniform float glowStrength;\nuniform float glowTime;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          float phase = ( vGlowAt.x + vGlowAt.z ) * 0.004;
          vec3 rainbow = 0.5 + 0.5 * cos( 6.2831 * ( glowTime * 0.06 + phase + vec3( 0.0, 0.33, 0.67 ) ) );
          float chase = 0.7 + 0.3 * sin( glowTime * 2.2 + ( vGlowAt.x - vGlowAt.z ) * 0.35 );
          totalEmissiveRadiance += mix( vGlow, rainbow, 0.55 ) * chase * glowStrength;
        }`,
      );
  };
}

/** The longest wall of a building's outline that faces a main street, or null if none does. */
function mainStreetWall(
  building: Building,
  facesMainStreet: (
    from: [number, number],
    to: [number, number],
    outward: [number, number],
  ) => boolean,
): Wall | null {
  const ring = building.rings[0];
  const outwardSign = isAnticlockwise(ring) ? 1 : -1;
  let longest: Wall | null = null;
  for (let point = 0; point + 3 < ring.length; point += 2) {
    const from: [number, number] = [ring[point], ring[point + 1]];
    const to: [number, number] = [ring[point + 2], ring[point + 3]];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (length < 8) {
      continue;
    }
    const outward: [number, number] = [
      (outwardSign * (to[1] - from[1])) / length,
      (outwardSign * -(to[0] - from[0])) / length,
    ];
    if (facesMainStreet(from, to, outward) && length > (longest?.length ?? 0)) {
      longest = { from, to, outward, length };
    }
  }
  return longest;
}

/**
 * A big sign standing on a roof at the front, facing the street, with a shop's name in neon
 * and a dark back. Returns the sign, for lighting the street round it at night.
 */
function addRooftopSign(
  namedSigns: MeshData,
  backs: MeshData,
  wall: Wall,
  roofHeight: number,
  index: number,
): ShopSign {
  const { from, to, outward, length } = wall;
  const along: [number, number] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const at = (distance: number): [number, number] => [
    from[0] + along[0] * distance - outward[0] * ROOFTOP_SIGN.setBack,
    from[1] + along[1] * distance - outward[1] * ROOFTOP_SIGN.setBack,
  ];
  const width = Math.min(ROOFTOP_SIGN.width, length - 2);
  const [left, right] = [at(length / 2 - width / 2), at(length / 2 + width / 2)];
  const bottom = roofHeight + PARAPET_HEIGHT_METERS + ROOFTOP_SIGN.lift;
  const top = bottom + ROOFTOP_SIGN.height;
  const name = scramble(index * 41 + 7) % SHOP_NAMES.length;
  addPanel(namedSigns, left, right, bottom, top, outward);
  showPictureOnPanel(namedSigns, signArea(name), along, outward);
  addPanel(backs, right, left, bottom, top, [-outward[0], -outward[1]]);
  const [east, north] = at(length / 2);
  return { east: east + outward[0] * 2, north: north + outward[1] * 2, height: top, name };
}

/**
 * Weathers a wall the way real ones are: the foot darker where less sky reaches it, with grime
 * splashed up from the pavement; broad patches of lighter and darker where some bricks or
 * stones have weathered more; and faint streaks where rain runs down. All worked out from
 * where on the wall each point is (its texture coordinates are metres along and up it), so it
 * costs no extra geometry or draw calls, and every wall differs.
 */
function weatherWalls(material: MeshStandardMaterial): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWallWorld;\nvarying vec2 vWallPlace;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vWallWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vWallPlace = uv;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWallWorld;
        varying vec2 vWallPlace;
        float wallHash( vec2 p ) {
          return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
        }
        float wallNoise( vec2 p ) {
          vec2 i = floor( p );
          vec2 f = fract( p );
          f = f * f * ( 3.0 - 2.0 * f );
          return mix(
            mix( wallHash( i ), wallHash( i + vec2( 1.0, 0.0 ) ), f.x ),
            mix( wallHash( i + vec2( 0.0, 1.0 ) ), wallHash( i + vec2( 1.0, 1.0 ) ), f.x ),
            f.y
          );
        }`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float wallHeight = vWallWorld.y;
        // Less sky reaches the foot of a wall.
        diffuseColor.rgb *= mix( 0.6, 1.0, smoothstep( 0.0, 2.6, wallHeight ) );
        // Grime splashed up from the pavement, to an uneven line.
        float grimeLine = 0.7 + 0.9 * wallNoise( vec2( vWallPlace.x * 0.7, 3.1 ) );
        float grime = ( 1.0 - smoothstep( 0.0, grimeLine, wallHeight ) ) * 0.4;
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( luminance( diffuseColor.rgb ) ) * 0.6, grime );
        // Broad patches weathered lighter or darker, a few metres across.
        float patches = wallNoise( vWallWorld.xz * 0.09 + vec2( wallHeight * 0.07, 0.0 ) )
          + 0.5 * wallNoise( vWallWorld.xz * 0.31 + vec2( 0.0, wallHeight * 0.23 ) ) - 0.75;
        diffuseColor.rgb *= 1.0 + patches * 0.2;
        // Faint streaks where rain has run down the wall.
        float streak = smoothstep( 0.62, 0.95, wallNoise( vec2( vWallPlace.x * 2.6, wallHeight * 0.09 ) ) );
        diffuseColor.rgb *= 1.0 - streak * 0.16;`,
      );
  };
  return material;
}

function ringToPoints(ring: number[]): Vector2[] {
  const points: Vector2[] = [];
  // The last point repeats the first, which the triangulator does not want.
  for (let index = 0; index + 3 < ring.length; index += 2) {
    points.push(new Vector2(ring[index], ring[index + 1]));
  }
  return points;
}

/** Adds the flat roof of a building. */
function addRoof(data: MeshData, building: Building): void {
  const outline = ringToPoints(building.rings[0]);
  const courtyards = building.rings.slice(1).map(ringToPoints);
  const points = [outline, ...courtyards].flat();
  const firstVertex = data.positions.length / 3;
  for (const point of points) {
    data.positions.push(point.x, building.height, -point.y);
    data.normals.push(0, 1, 0);
    data.uvs.push(point.x, point.y);
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(outline, courtyards)) {
    pushUpwardTriangle(
      data.positions,
      data.indices,
      firstVertex + a,
      firstVertex + b,
      firstVertex + c,
    );
  }
}

/**
 * Adds the low wall round a flat roof: its outer face, its inner face facing the roof, and a
 * coping along its top, standing a little proud of both faces, as roofs have.
 */
function addParapet(
  parapets: MeshData,
  coping: MeshData,
  from: [number, number],
  to: [number, number],
  outward: [number, number],
  height: number,
): void {
  const top = height + PARAPET_HEIGHT_METERS;
  const offset = (point: [number, number], distance: number): [number, number] => [
    point[0] + outward[0] * distance,
    point[1] + outward[1] * distance,
  ];
  const inward: [number, number] = [-outward[0], -outward[1]];
  addPanel(parapets, from, to, height, top, outward);
  const [innerFrom, innerTo] = [
    offset(from, -PARAPET_THICKNESS_METERS),
    offset(to, -PARAPET_THICKNESS_METERS),
  ];
  addPanel(parapets, innerFrom, innerTo, height, top, inward);
  const { thickness, overhang } = COPING_METERS;
  const [outerFrom, outerTo] = [offset(from, overhang), offset(to, overhang)];
  const [backFrom, backTo] = [
    offset(from, -PARAPET_THICKNESS_METERS - overhang),
    offset(to, -PARAPET_THICKNESS_METERS - overhang),
  ];
  const capTop = top + thickness;
  addQuad(
    coping,
    [
      [outerFrom[0], capTop, outerFrom[1]],
      [outerTo[0], capTop, outerTo[1]],
      [backTo[0], capTop, backTo[1]],
      [backFrom[0], capTop, backFrom[1]],
    ],
    [0, 1, 0],
  );
  addPanel(coping, outerFrom, outerTo, top, capTop, outward);
  addPanel(coping, backFrom, backTo, top, capTop, inward);
}

/**
 * Sets an aerial photo to cover its tile when given coordinates in metres from the world's
 * origin, which is what the ground and the roofs use.
 */
export function fitPhotoToTile(photo: Texture, tile: GroundTile): void {
  photo.repeat.set(1 / tile.width, 1 / tile.height);
  photo.offset.set(-tile.west / tile.width, -tile.south / tile.height);
}

/** How strongly real grass shows through the aerial photo far away, from 0 to 1. */
const GROUND_GRAIN_STRENGTH = 0.65;
/**
 * Within the first distance of the camera the ground is drawn entirely from sharp
 * photo-scanned grass and pavement; beyond the second it is the aerial photo.
 */
const SHARP_GROUND_NEAR_METERS = 70;
const SHARP_GROUND_FAR_METERS = 260;
/**
 * Seen from higher than the first height, the sharp ground starts giving way to the photo,
 * and above the second it is all photo, so there is no visible ring round the camera.
 */
const SHARP_GROUND_LOW_CAMERA_METERS = 40;
const SHARP_GROUND_HIGH_CAMERA_METERS = 110;
/** The green of lawns, the same as the drawn lawns in worldStreets.ts. */
const LAWN_GREEN = "#5d7f3a";

/**
 * The aerial photos are hazy and bluish, as photos taken from a plane are, which in the shade
 * at street level turns pavements purple. This takes most of the haze out.
 */
const PHOTO_HAZE_REMOVAL = `
  diffuseColor.rgb = mix( vec3( luminance( diffuseColor.rgb ) ), diffuseColor.rgb, 0.6 );
  diffuseColor.rgb *= vec3( 1.03, 1.0, 0.86 );`;

/**
 * The ground: the aerial photo far away, and sharp ground up close. The photo is about a
 * metre to a pixel, so at street level it is a blur of blotchy patches. Up close it only
 * decides what is where: wherever it is green there is lawn, and elsewhere pavement, as
 * light or dark as the photo is there. The edge between them is roughened by the grass's
 * own grain, so it looks like a real lawn's edge rather than a smooth blob.
 */
function groundMaterial(
  photo: Texture,
  grass: Surface,
  pavement: Surface,
  wet: WetUniforms,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: photo,
    normalMap: grass.normal,
    normalScale: new Vector2(0.6, 0.6),
    roughness: 0.95,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grassMap = { value: grass.color };
    shader.uniforms.pavementMap = { value: pavement.color };
    shader.uniforms.lawnColor = { value: new Color(LAWN_GREEN) };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D grassMap;
        uniform sampler2D pavementMap;
        uniform vec3 lawnColor;`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        ${PHOTO_HAZE_REMOVAL}
        vec3 photoColor = diffuseColor.rgb;
        // Grass and pavement both repeat every 2 m, as the grass's bumps do, so they share
        // its coordinates. The smallest version of a texture is one pixel of its average.
        float grassGrain = luminance( texture2D( grassMap, vNormalMapUv ).rgb )
          / luminance( textureLod( grassMap, vec2( 0.5 ), 16.0 ).rgb );
        vec3 paving = texture2D( pavementMap, vNormalMapUv ).rgb
          / luminance( textureLod( pavementMap, vec2( 0.5 ), 16.0 ).rgb );
        vec3 farGround = photoColor * mix( 1.0, grassGrain, ${GROUND_GRAIN_STRENGTH.toFixed(2)} );
        // Green lawns, and dry yellowish ones, which have much less blue than grey paving.
        float roughEdge = ( grassGrain - 1.0 ) * 0.025;
        float greenness = photoColor.g - max( photoColor.r, photoColor.b );
        float yellowness = ( min( photoColor.r, photoColor.g ) - photoColor.b )
          / max( luminance( photoColor ), 0.01 );
        float lawnShare = max(
          smoothstep( 0.0, 0.03, greenness + roughEdge ),
          smoothstep( 0.28, 0.45, yellowness + roughEdge * 8.0 ) );
        vec3 lawn = mix( lawnColor, photoColor * 1.1, 0.3 ) * grassGrain;
        vec3 nearGround = mix( paving * luminance( photoColor ), lawn, lawnShare );
        float nearness = 1.0 - smoothstep(
          ${SHARP_GROUND_NEAR_METERS.toFixed(1)}, ${SHARP_GROUND_FAR_METERS.toFixed(1)},
          length( vViewPosition ) )
          * ( 1.0 - smoothstep(
            ${SHARP_GROUND_LOW_CAMERA_METERS.toFixed(1)}, ${SHARP_GROUND_HIGH_CAMERA_METERS.toFixed(1)},
            cameraPosition.y ) );
        diffuseColor.rgb = mix( farGround, nearGround, nearness );`,
      );
  };
  // Paving gets wet, with puddles; lawns, as the photo shows them, stay matte.
  wetSurface(material, wet, "puddles", "lawnShare");
  // Snow lies in patches on the lawns, with grass showing through; paving is shovelled.
  material.userData.snowKind = "lawn";
  material.defines = { ...material.defines, GROUND_LAWN: "" };
  return material;
}

/** The ground, one mesh for each tile of aerial photo, sharp up close. */
export function createGround(
  groundPhotos: Map<GroundTile, Texture>,
  grass: Surface,
  pavement: Surface,
  wet: WetUniforms,
): Group {
  const ground = new Group();
  for (const [tile, photo] of groundPhotos) {
    const geometry = new PlaneGeometry(tile.width, tile.height).rotateX(-Math.PI / 2);
    // Coordinates in metres, like every other surface; the photo is fitted to them by
    // `fitPhotoToTile`. The plane's corner (0, 0) is its south-west corner.
    const coordinates = geometry.getAttribute("uv");
    for (let vertex = 0; vertex < coordinates.count; vertex += 1) {
      coordinates.setXY(
        vertex,
        tile.west + coordinates.getX(vertex) * tile.width,
        tile.south + coordinates.getY(vertex) * tile.height,
      );
    }
    const material = groundMaterial(photo, grass, pavement, wet);
    const patch = new Mesh(geometry, material);
    patch.position.set(tile.west + tile.width / 2, 0, -(tile.south + tile.height / 2));
    patch.receiveShadow = true;
    ground.add(patch);
  }
  return ground;
}

/** A door into a building: where it is, which building, its style, and the shop's name if a shop. */
export interface BuildingDoor extends DoorSpot {
  building: number;
  style: FacadeStyle;
  shopName: number | null;
}

export interface Buildings {
  scenery: Group;
  /** Every door the player can go in by. */
  doors: BuildingDoor[];
  /** Every named shop sign, for lighting the nearest ones at night. */
  shopSigns: ShopSign[];
  /** Turns the night glow of signs, billboards, windows and lit walls up (1) or off (0). */
  setNight(amount: number): void;
  /** Moves night lights on to a moment, in seconds: flickers and changing colours. */
  animate(seconds: number): void;
  /** Frosts the edges of window panes, from 0 (none) to 1 (a hard frost). */
  setFrost(amount: number): void;
  /** Shows the things on roofs near the camera, and leaves out those too far off to see. */
  showRoofPropsNear(camera: Vector3): void;
}

/** Remembers the looks of buildings already built, so close neighbours can be kept apart. */
function createLookMemory() {
  const looks = new Map<string, { east: number; north: number; look: string }[]>();
  const cellOf = (east: number, north: number): [number, number] => [
    Math.floor(east / NEIGHBOUR_METERS),
    Math.floor(north / NEIGHBOUR_METERS),
  ];
  return {
    /** True if a building already built close to a spot has this look. */
    isTaken(east: number, north: number, look: string): boolean {
      const [cellEast, cellNorth] = cellOf(east, north);
      for (let dEast = -1; dEast <= 1; dEast += 1) {
        for (let dNorth = -1; dNorth <= 1; dNorth += 1) {
          for (const other of looks.get(`${cellEast + dEast},${cellNorth + dNorth}`) ?? []) {
            if (
              other.look === look &&
              Math.hypot(other.east - east, other.north - north) < NEIGHBOUR_METERS
            ) {
              return true;
            }
          }
        }
      }
      return false;
    },
    remember(east: number, north: number, look: string): void {
      const key = cellOf(east, north).join(",");
      looks.set(key, [...(looks.get(key) ?? []), { east, north, look }]);
    },
  };
}

/**
 * Builds every building: photo-scanned brick or stone walls, framed windows of glass that
 * reflects the sky, a parapet with its coping, and a roof: on flat roofs, gravel, membrane,
 * rubber, bitumen, plants or paving, with what stands on them (roofPlan.ts, worldRoofs.ts);
 * pitched roofs in slate or shingles with caps, gutters and dormers. Buildings in `replaced`,
 * by their place in the world's list, are left out, because a landmark stands there instead.
 * They are merged into a handful of meshes, because thousands of separate ones would be slow
 * to draw.
 */
/** Window frames, stone trim, doors and steps are only drawn this near the camera. */
const DETAIL_REACH_METERS = 320;

export function createBuildings(
  world: World,
  surfaces: Surfaces,
  wet: WetUniforms,
  replaced: Set<number> = new Set(),
): Buildings {
  const buildings = new Group();
  /**
   * Walls by surface (brick or stone), whatever their tint: the tint goes with each vertex, so
   * every brick wall in a square of the map is one draw call, not one per shade of brick.
   */
  const wallsBySurface = new Map<SurfaceName, MeshData>();
  const wallTints = new Map<SurfaceName, number[]>();
  const awningsByColor = new Map<string, MeshData>();
  const parapets = emptyMeshData();
  const frames = emptyMeshData();
  const glass = emptyMeshData();
  const trim = emptyMeshData();
  const signs = emptyMeshData();
  const neonStrips = emptyMeshData();
  const blades = emptyMeshData();
  const crownLights = emptyMeshData();
  const doorLamps = emptyMeshData();
  const shopDoors: ShopDoor[] = [];
  const doors: BuildingDoor[] = [];
  /** For each window pane's corners: where in the pane it is, and its room's details. */
  const paneUvs: number[] = [];
  const paneInfos: number[] = [];
  const units = emptyMeshData();
  const steel = emptyMeshData();
  const doorPanels = emptyMeshData();
  const steps = emptyMeshData();
  const nearestStreet = createNearestStreet(world.roads);
  const facadeLooks = createLookMemory();
  const roofLooks = createLookMemory();
  const antennas = emptyMeshData();
  const paint = new Color();
  const namedSigns = emptyMeshData();
  const billboards = emptyMeshData();
  const shopSigns: ShopSign[] = [];
  const shingleRoofs = new Map<string, MeshData>();
  const flatRoofs = new Map<RoofSurface, MeshData>();
  const coping = emptyMeshData();
  const roofProps: RoofProp[] = [];
  const roofBeams: RoofBeam[] = [];
  const pitchedRoofs = emptyMeshData();
  const chimneys = emptyMeshData();
  const facesMainStreet = createMainStreetFinder(world.roads);

  world.buildings.forEach((building, index) => {
    if (replaced.has(index)) {
      return;
    }
    const [centreEast, centreNorth] = centreOf(building.rings[0]);
    const style = facadeStyleOf(building, centreNorth);
    // The first look that no close neighbour already has: cladding, windows and frames.
    let variant = 0;
    let cladding = claddingFor(style, building, index, variant);
    let character = characterOf(building, index, variant, style);
    const lookOf = (): string =>
      `${cladding.surface}${cladding.tint}|${WINDOW_STYLES.indexOf(character.windows)}|${character.frameColor}`;
    while (variant < 6 && facadeLooks.isTaken(centreEast, centreNorth, lookOf())) {
      variant += 1;
      cladding = claddingFor(style, building, index, variant);
      character = characterOf(building, index, variant, style);
    }
    facadeLooks.remember(centreEast, centreNorth, lookOf());
    const { surface, tint } = cladding;
    const walls = wallsBySurface.get(surface) ?? emptyMeshData();
    wallsBySurface.set(surface, walls);
    const tints = wallTints.get(surface) ?? [];
    wallTints.set(surface, tints);
    const tintColor = new Color(tint);
    const awningColor = AWNING_COLORS[scramble(index * 13 + 5) % AWNING_COLORS.length];
    const awnings = awningsByColor.get(awningColor) ?? emptyMeshData();
    awningsByColor.set(awningColor, awnings);
    const firstWallVertex = walls.positions.length / 3;
    const signsBefore = shopSigns.length;
    const shopDoorsBefore = shopDoors.length;
    // Campus roofs are slate; houses keep their own shingle colour, as do gable roofs.
    const shingleColor = shingleColorOf(index);
    const shingleRoof = shingleRoofs.get(shingleColor) ?? emptyMeshData();
    shingleRoofs.set(shingleColor, shingleRoof);
    const isCampus = building.kind === "campus";
    const pitched = addPitchedRoof(isCampus ? pitchedRoofs : shingleRoof, chimneys, building);
    if (pitched) {
      const details = planPitchedRoof(pitched, isCampus, index);
      roofProps.push(...details.props);
      roofBeams.push(...details.beams);
    }
    const hasPitchedRoof =
      pitched !== null || (character.hasGable && addGableRoof(shingleRoof, walls, building));
    const firstCopingVertex = coping.positions.length / 3;
    const firstFrameVertex = frames.positions.length / 3;
    const firstGlassVertex = glass.positions.length / 3;
    const firstStripVertex = neonStrips.positions.length / 3;
    addWalls(
      {
        walls,
        parapets,
        coping,
        frames,
        glass,
        trim,
        awnings,
        signs,
        namedSigns,
        billboards,
        shopSigns,
        neonStrips,
        units,
        steel,
        blades,
        shopDoors,
      },
      building,
      style,
      hasPitchedRoof,
      facesMainStreet,
      index,
      character,
    );
    paintFrom(frames, firstFrameVertex, paint.set(character.frameColor));
    paintFrom(
      coping,
      firstCopingVertex,
      paint.set(COPING_COLORS[scramble(index * 23 + 1) % COPING_COLORS.length]),
    );
    paintFrom(glass, firstGlassVertex, paint.set(character.glassColor));
    paintFrom(neonStrips, firstStripVertex, paint.set(character.neonRoofline ?? "#000000"));
    for (const door of shopDoors.slice(shopDoorsBefore)) {
      doors.push({ ...door, building: index, style, shopName: door.name });
    }

    // How the building is lit at night: towers, campus halls, Green Street's shops, or homes.
    const lighting: Lighting =
      style === "tower"
        ? LIGHTING.tower
        : building.kind === "campus"
          ? LIGHTING.campus
          : shopSigns.length > signsBefore
            ? LIGHTING.street
            : LIGHTING.home;
    const buildingRoll = (scramble(index * 17 + 3) % 1000) / 1000;
    for (let pane = firstGlassVertex; pane < glass.positions.length / 3; pane += 4) {
      const bottom = glass.positions[pane * 3 + 1];
      const top = glass.positions[(pane + 2) * 3 + 1];
      const isShopWindow =
        lighting === LIGHTING.street &&
        bottom < SHOP_WINDOW_TOP_BELOW_METERS &&
        top - bottom > SHOP_WINDOW_TALLER_THAN_METERS;
      const paneRoll = (scramble(pane * 7 + 1) % 1000) / 1000;
      paneUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let corner = 0; corner < 4; corner += 1) {
        paneInfos.push(buildingRoll, lighting, paneRoll, isShopWindow ? 1 : 0);
      }
    }
    const lightColor = TOWER_LIGHT_COLORS[scramble(index * 5 + 2) % TOWER_LIGHT_COLORS.length];
    if (style === "tower" || (lighting === LIGHTING.street && character.neonRoofline)) {
      // Light strips up the corners: on every tower, and on Green Street's neon buildings.
      const firstCorner = neonStrips.positions.length / 3;
      addCornerStrips(neonStrips, building.rings[0], 3.2, building.height);
      paintFrom(neonStrips, firstCorner, paint.set(character.neonRoofline ?? lightColor));
    }
    if (lighting === LIGHTING.street && !hasPitchedRoof) {
      const streetWall = mainStreetWall(building, facesMainStreet);
      const roll = (scramble(index * 29 + 11) % 100) / 100;
      if (streetWall && roll < ROOFTOP_SIGN_SHARE && building.height < 30) {
        shopSigns.push(addRooftopSign(namedSigns, signs, streetWall, building.height, index));
      } else if (streetWall && roll > 1 - STREET_BILLBOARD_SHARE && building.height > 14) {
        addBillboard(billboards, streetWall, building.height, index);
      }
    }
    /** Each wall's building lighting (for lighting it at night by its kind), and its tint. */
    const paintWalls = (from: number): void => {
      paintFrom(walls, from, paint.setRGB(lighting, 0, 0));
      for (let vertex = from; vertex < walls.positions.length / 3; vertex += 1) {
        tints.push(tintColor.r, tintColor.g, tintColor.b);
      }
    };
    paintWalls(firstWallVertex);
    // A front door facing the street, except on shops, whose fronts are all shop window.
    const front =
      building.kind === "shop" || building.kind === "utility"
        ? null
        : frontWall(building, nearestStreet);
    const isShopWall =
      front !== null &&
      (building.kind === "apartments" || building.kind === "other") &&
      facesMainStreet(front.from, front.to, front.outward);
    if (front && !isShopWall && building.height >= LOWEST_WINDOWED_METERS) {
      const firstDoorVertex = doorPanels.positions.length / 3;
      const door = addEntrance(
        { doors: doorPanels, trim, steps, steel, columns: trim, lamps: doorLamps },
        front,
        style,
        building,
      );
      if (door) {
        doors.push({ ...door, building: index, style, shopName: null });
      }
      paintFrom(doorPanels, firstDoorVertex, paint.set(character.doorColor));
    }
    if (hasPitchedRoof) {
      return;
    }
    // A flat roof: its surface and layout differ from any close neighbour's.
    const site: RoofSite = {
      rings: building.rings,
      level: building.height,
      parapetTop: building.height + PARAPET_HEIGHT_METERS + COPING_METERS.thickness,
      kind: building.kind,
      style,
      seed: index,
    };
    const { surface: roofSurface, layout } = chooseRoof(site, (look) =>
      roofLooks.isTaken(centreEast, centreNorth, look),
    );
    roofLooks.remember(centreEast, centreNorth, `${roofSurface}|${layout}`);
    const roof = flatRoofs.get(roofSurface) ?? emptyMeshData();
    flatRoofs.set(roofSurface, roof);
    const firstRoofVertex = roof.positions.length / 3;
    let crown: { ring: number[]; top: number } | null = null;
    if (style === "tower") {
      const crownFrom = walls.positions.length / 3;
      const firstCrownLight = crownLights.positions.length / 3;
      crown = addTowerCrown(walls, roof, antennas, building, crownLights);
      paintWalls(crownFrom);
      paintFrom(crownLights, firstCrownLight, paint.set(lightColor));
    }
    addRoof(roof, building);
    // Each roof's vertices carry, where colours would be, a number of its own and the way its
    // longest wall runs, for its stains and seams (worldRoofs.ts).
    const axis = roofAxis(building.rings[0]);
    const roofSeed = (scramble(index * 41 + 9) % 1000) / 1000;
    paintFrom(
      roof,
      firstRoofVertex,
      paint.setRGB(roofSeed, axis[0] * 0.5 + 0.5, axis[1] * 0.5 + 0.5),
    );
    const plans = crown
      ? // Round the crown on the main roof, as if it were a courtyard, and on top of the crown.
        [
          planFlatRoof({ ...site, rings: [...building.rings, crown.ring] }, layout),
          planFlatRoof(
            { ...site, rings: [crown.ring], level: crown.top, parapetTop: crown.top },
            "bare",
          ),
        ]
      : [planFlatRoof(site, layout)];
    for (const plan of plans) {
      roofProps.push(...plan.props);
      roofBeams.push(...plan.beams);
    }
  });

  /**
   * Adds a mesh. `shadow` is whether it casts a shadow: big shapes into every stretch of the
   * sun's shadows, small details only into the one nearest the camera ("near"), where they
   * can be seen, and some not at all.
   */
  const addMesh = (
    data: MeshData,
    material: MeshStandardMaterial,
    shadow: boolean | "near",
    reachMeters?: number,
  ): void => {
    if (data.indices.length === 0) {
      return;
    }
    const mesh = new Mesh(toGeometry(data), material);
    mesh.castShadow = shadow !== false;
    if (shadow === "near") {
      mesh.layers.set(DETAIL_LAYER);
    }
    mesh.receiveShadow = true;
    if (reachMeters !== undefined) {
      // Small details, a pixel or two wide further away: only drawn this near (see meshChunks.ts).
      mesh.userData.reachMeters = reachMeters;
    }
    buildings.add(mesh);
  };
  const nightUniforms = createNightUniforms();
  for (const [surface, walls] of wallsBySurface) {
    const material = weatherWalls(surfaceMaterial(surfaces[surface]));
    material.vertexColors = true;
    lightFacadesAtNight(material, nightUniforms);
    // In winter, snow drifts against the foot of every wall.
    material.userData.snowDrift = true;
    const geometry = toGeometry(walls);
    // Walls carry their building's lighting where other meshes carry colours.
    const lightingByVertex = geometry.getAttribute("color");
    if (lightingByVertex) {
      geometry.setAttribute("lighting", lightingByVertex);
    }
    geometry.setAttribute("color", new Float32BufferAttribute(wallTints.get(surface) ?? [], 3));
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    buildings.add(mesh);
  }
  // Sills, lintels and frames stand out of the wall: they shade it, near the camera.
  addMesh(trim, surfaceMaterial(surfaces.stone, LIMESTONE_COLOR), "near", DETAIL_REACH_METERS);
  // Pitched roofs, slate and shingles, glisten when wet; flat ones hold puddles too. Neither
  // shows the ground's mirror, which is drawn for the ground (see wetSurface).
  const slate = grainMaterial(surfaces.asphalt, SLATE_COLOR);
  shadeRoofTiles(slate, "slate");
  wetSurface(slate, wet, "sheen", "0.0", false);
  addMesh(pitchedRoofs, slate, true);
  addMesh(chimneys, surfaceMaterial(surfaces.brick), "near");
  addMesh(signs, new MeshStandardMaterial({ color: SIGN_COLOR, roughness: 0.5 }), false);
  // Awnings glow at night, lit from the shops under them.
  const awningMaterials: MeshStandardMaterial[] = [];
  for (const [color, awnings] of awningsByColor) {
    const material = new MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: AWNING_GLOW.day,
      roughness: 0.85,
      side: DoubleSide,
    });
    awningMaterials.push(material);
    addMesh(awnings, material, "near");
  }
  addMesh(parapets, surfaceMaterial(surfaces.stone, "#e6e3dc"), true);
  addMesh(
    frames,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    "near",
    DETAIL_REACH_METERS,
  );
  addMesh(
    steel,
    new MeshStandardMaterial({ color: STEEL_COLOR, metalness: 0.7, roughness: 0.35 }),
    false,
  );
  addMesh(
    doorPanels,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
    false,
    DETAIL_REACH_METERS,
  );
  addMesh(steps, surfaceMaterial(surfaces.stone, STEP_COLOR), "near", DETAIL_REACH_METERS);
  addMesh(
    units,
    new MeshStandardMaterial({ color: WINDOW_UNIT_COLOR, metalness: 0.5, roughness: 0.5 }),
    "near",
  );
  addMesh(
    antennas,
    new MeshStandardMaterial({ color: ANTENNA_COLOR, metalness: 0.7, roughness: 0.4 }),
    "near",
  );
  // Neon tubes: dark glass by day, glowing in each building's own colour at night.
  const stripGlowStrength = { value: NEON_STRIP_GLOW.day };
  const stripMaterial = new MeshStandardMaterial({ color: "#3a3d42", roughness: 0.3 });
  addVertexGlow(stripMaterial, stripGlowStrength);
  if (neonStrips.indices.length > 0) {
    const stripGeometry = toGeometry(neonStrips);
    stripGeometry.setAttribute("glow", new Float32BufferAttribute(neonStrips.colors, 3));
    buildings.add(new Mesh(stripGeometry, stripMaterial));
  }
  // Tower crowns of lights, slowly changing colour at night.
  const crownStrength = { value: CROWN_GLOW.day };
  const crownMaterial = new MeshStandardMaterial({ color: "#2a2d33", roughness: 0.3 });
  addChangingGlow(crownMaterial, crownStrength, nightUniforms.time);
  if (crownLights.indices.length > 0) {
    const crownGeometry = toGeometry(crownLights);
    crownGeometry.setAttribute("glow", new Float32BufferAttribute(crownLights.colors, 3));
    buildings.add(new Mesh(crownGeometry, crownMaterial));
  }
  // Smooth tinted glass that mirrors the sky and the clouds in it, and at night shows the
  // room behind it lit, or dark (see worldNightLights.ts).
  const windowGlowStrength = { value: WINDOW_GLOW.day };
  // Each building's glass has its own tint, from the colour of its panes.
  const glassMaterial = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.9,
    roughness: 0.03,
  });
  const shopWindowStrength = { value: SHOP_WINDOW_GLOW.day };
  lightWindowRooms(glassMaterial, nightUniforms, windowGlowStrength, shopWindowStrength);
  if (glass.indices.length > 0) {
    const glassGeometry = toGeometry(glass);
    glassGeometry.setAttribute("paneUv", new Float32BufferAttribute(paneUvs, 2));
    glassGeometry.setAttribute("paneInfo", new Float32BufferAttribute(paneInfos, 4));
    const glassMesh = new Mesh(glassGeometry, glassMaterial);
    glassMesh.receiveShadow = true;
    buildings.add(glassMesh);
  }
  const { boards, neon } = createShopSigns();
  const signMaterial = new MeshStandardMaterial({
    map: boards,
    emissiveMap: neon,
    emissive: "#ffffff",
    emissiveIntensity: SIGN_GLOW.day,
    roughness: 0.5,
  });
  addMesh(namedSigns, signMaterial, false);
  const billboardPicture = createBillboards();
  const billboardMaterial = new MeshStandardMaterial({
    map: billboardPicture,
    emissiveMap: billboardPicture,
    emissive: "#ffffff",
    emissiveIntensity: BILLBOARD_GLOW.day,
    roughness: 0.4,
  });
  addMesh(billboards, billboardMaterial, false);
  // Lamps over the doors, lit at night so the way in can be found.
  const lampMaterial = new MeshStandardMaterial({
    color: "#f2ead8",
    emissive: "#ffe2b0",
    emissiveIntensity: DOOR_LAMP_GLOW.day,
    roughness: 0.4,
  });
  addMesh(doorLamps, lampMaterial, false);
  // Upright signs over the shopfronts, their words lit in neon at night.
  const bladePicture = createBladeSigns();
  const bladeMaterial = new MeshStandardMaterial({
    map: bladePicture,
    emissiveMap: bladePicture,
    emissive: "#ffffff",
    emissiveIntensity: BLADE_GLOW.day,
    roughness: 0.45,
    side: DoubleSide,
  });
  addMesh(blades, bladeMaterial, false);
  for (const [color, roof] of shingleRoofs) {
    const shingles = grainMaterial(surfaces.asphalt, color);
    shadeRoofTiles(shingles, "shingle");
    wetSurface(shingles, wet, "sheen", "0.0", false);
    addMesh(roof, shingles, true);
  }
  for (const [surface, roof] of flatRoofs) {
    const material = flatRoofMaterial(surfaces.pavement, surface);
    // Plants soak rain up; every other surface holds puddles.
    wetSurface(material, wet, surface === "green" ? "sheen" : "puddles", "0.0", false);
    const geometry = toGeometry(roof);
    const roofInfo = geometry.getAttribute("color");
    if (roofInfo) {
      geometry.setAttribute("roofInfo", roofInfo);
      geometry.deleteAttribute("color");
    }
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    buildings.add(mesh);
  }
  addMesh(
    coping,
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }),
    "near",
  );
  const roofItems = createRoofProps(roofProps, roofBeams);
  buildings.add(roofItems.scenery);
  return {
    scenery: buildings,
    doors,
    shopSigns,
    setNight(amount) {
      const mix = (glow: { day: number; night: number }): number =>
        glow.day + (glow.night - glow.day) * amount;
      signMaterial.emissiveIntensity = mix(SIGN_GLOW);
      billboardMaterial.emissiveIntensity = mix(BILLBOARD_GLOW);
      windowGlowStrength.value = mix(WINDOW_GLOW);
      shopWindowStrength.value = mix(SHOP_WINDOW_GLOW);
      stripGlowStrength.value = mix(NEON_STRIP_GLOW);
      bladeMaterial.emissiveIntensity = mix(BLADE_GLOW);
      lampMaterial.emissiveIntensity = mix(DOOR_LAMP_GLOW);
      crownStrength.value = mix(CROWN_GLOW);
      for (const material of awningMaterials) {
        material.emissiveIntensity = mix(AWNING_GLOW);
      }
      nightUniforms.night.value = amount;
      roofItems.setNight(amount);
    },
    animate(seconds) {
      nightUniforms.time.value = seconds;
      roofItems.animate(seconds);
    },
    showRoofPropsNear(camera) {
      roofItems.showNear(camera);
    },
    setFrost(amount) {
      nightUniforms.frost.value = amount;
    },
  };
}
