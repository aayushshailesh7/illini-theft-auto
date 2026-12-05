import type { BuildingKind } from "./worldData";
import type { FacadeStyle } from "./worldFacades";

/**
 * What lies on a flat roof: pale gravel ballast, a white membrane, black rubber, a bitumen
 * cap sheet, a green roof of sedum, or terrace paving.
 */
export type RoofSurface = "gravel" | "white" | "rubber" | "bitumen" | "green" | "terrace";

/**
 * How a flat roof is laid out: a few vents only, a plant deck of air-conditioning units
 * joined by ducts, units scattered with skylights, rows of solar panels, a planted garden, or
 * a terrace with seats and sunshades.
 */
export type RoofLayout = "bare" | "plant" | "scattered" | "solar" | "garden" | "lounge";

/** Things that stand on roofs, each drawn by worldRoofs.ts. */
export type RoofPropKind =
  | "hvac"
  | "exhaustFan"
  | "duct"
  | "bulkhead"
  | "hatch"
  | "skylight"
  | "stack"
  | "drain"
  | "mast"
  | "dish"
  | "solar"
  | "planter"
  | "umbrella"
  | "table"
  | "shrub"
  | "light"
  | "dormer"
  | "downspout";

/**
 * One thing on a roof: what it is, where it stands (metres east and north of the world's
 * origin, and the height of its foot), which way it is turned (radians anticlockwise from
 * east, as seen from above) and its size [along, up, across] in metres.
 */
export interface RoofProp {
  kind: RoofPropKind;
  east: number;
  north: number;
  bottom: number;
  turn: number;
  size: [number, number, number];
  color: string;
}

/**
 * A long thin strip from one point to another, each [east, height, north]: a cap along a
 * ridge or a hip, or a gutter along the eaves.
 */
export interface RoofBeam {
  kind: "ridgeCap" | "hipCap" | "gutter";
  from: [number, number, number];
  to: [number, number, number];
  thickness: number;
  color: string;
}

export interface RoofPlan {
  props: RoofProp[];
  beams: RoofBeam[];
}

/** A flat roof to plan: its outline and courtyards, its height and what kind of building. */
export interface RoofSite {
  /** The outline, then any courtyards, as flat [east, north, ...] rings, each closed. */
  rings: number[][];
  /** The height of the roof surface, in metres. */
  level: number;
  /** The top of the low wall round the roof, where corner lights stand. */
  parapetTop: number;
  kind: BuildingKind;
  style: FacadeStyle;
  /** The building's place in the world's list: the same number always gives the same roof. */
  seed: number;
}

/** A pitched roof's shape: the outline at the eaves, and the flat ridge inside it at the top. */
export interface PitchedShape {
  outline: number[];
  ridge: number[];
  eave: number;
  top: number;
}

/** Buildings this tall carry red lights for aircraft at night. */
export const WARNING_LIGHT_HEIGHT_METERS = 30;
/** Nothing stands closer than this to the edge of a roof. */
const EDGE_MARGIN_METERS = 1.1;
/** Roofs smaller than this keep only a few vents and a hatch. */
const SMALL_ROOF_SQUARE_METERS = 160;
const MOST_HVAC_UNITS = 10;
const MOST_SOLAR_PANELS = 140;
const HVAC_SIZE: [number, number, number] = [2.4, 1.1, 1.5];
const SOLAR_PANEL: [number, number, number] = [1.0, 0.9, 1.7];

const HVAC_COLORS = ["#c4c7c9", "#b3b8bb", "#d4d1c8", "#a3a9ad", "#cfcfc9"];
const BULKHEAD_COLORS = ["#b8a690", "#9a6b55", "#a9adb0", "#d8d2c4", "#8f8678", "#c9c2b2"];
const DUCT_COLOR = "#b9bec2";
const METAL_COLOR = "#8d9398";
const DRAIN_COLOR = "#2a2b2d";
const DISH_COLOR = "#e6e6e2";
const SHADE_COLORS = ["#e84a27", "#13294b", "#f2efe6", "#2f6f4f", "#c8a24a"];
const PLANTER_COLORS = ["#4a4d50", "#7b5b3e", "#a59f94"];
const SHRUB_COLORS = ["#3f6a32", "#4d7a3a", "#5c7f3f", "#36592d"];
const WALL_TRIM = { campus: "#e8e0cf", plain: "#d9d2c4" };
/** Patina on old copper, and lead, for the caps and gutters of campus roofs. */
const PATINA_COLOR = "#5f9e8f";
const LEAD_COLOR = "#4b5056";
const HOUSE_CAP_COLORS = ["#3d3a38", "#47423d", "#353433"];
const HOUSE_GUTTER_COLORS = ["#ebe7df", "#5b4636", "#e3e0d8", "#3c3b3a"];

/** Random numbers from a seed, the same every time, so a building's roof never changes. */
function randomFrom(seed: number): () => number {
  let state = (Math.imul(seed + 1, 2654435761) ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom<T>(choices: T[], random: () => number): T {
  return choices[Math.floor(random() * choices.length) % choices.length];
}

/** Picks one of several choices, each as likely as its weight. */
function weighted<T extends string>(weights: Partial<Record<T, number>>, random: () => number): T {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [choice, weight] of entries) {
    roll -= weight;
    if (roll <= 0) {
      return choice;
    }
  }
  return entries[entries.length - 1][0];
}

/** The area inside a ring, in square metres. */
function areaOf(ring: number[]): number {
  let twiceArea = 0;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    twiceArea += ring[index] * ring[index + 3] - ring[index + 2] * ring[index + 1];
  }
  return Math.abs(twiceArea) / 2;
}

function isInside(ring: number[], east: number, north: number): boolean {
  let inside = false;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    const [east0, north0, east1, north1] = ring.slice(index, index + 4);
    if (north0 > north !== north1 > north) {
      const crossing = east0 + ((north - north0) / (north1 - north0)) * (east1 - east0);
      if (east < crossing) {
        inside = !inside;
      }
    }
  }
  return inside;
}

/** How far a point is from the nearest edge of a ring. */
function distanceToEdges(ring: number[], east: number, north: number): number {
  let nearest = Infinity;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    const [east0, north0, east1, north1] = ring.slice(index, index + 4);
    const [dEast, dNorth] = [east1 - east0, north1 - north0];
    const lengthSquared = dEast * dEast + dNorth * dNorth || 1;
    const share = Math.max(
      0,
      Math.min(1, ((east - east0) * dEast + (north - north0) * dNorth) / lengthSquared),
    );
    nearest = Math.min(
      nearest,
      Math.hypot(east - (east0 + dEast * share), north - (north0 + dNorth * share)),
    );
  }
  return nearest;
}

/** The way the building's longest wall runs, as a unit [east, north]: things line up with it. */
export function roofAxis(outline: number[]): [number, number] {
  let axis: [number, number] = [1, 0];
  let longest = 0;
  for (let index = 0; index + 3 < outline.length; index += 2) {
    const [east0, north0, east1, north1] = outline.slice(index, index + 4);
    const length = Math.hypot(east1 - east0, north1 - north0);
    if (length > longest) {
      longest = length;
      axis = [(east1 - east0) / length, (north1 - north0) / length];
    }
  }
  return axis;
}

/** True if a circle of this radius round a point lies wholly on the roof, clear of its edges. */
export function isClearOnRoof(rings: number[][], east: number, north: number, radius: number) {
  const [outline, ...courtyards] = rings;
  if (!isInside(outline, east, north) || courtyards.some((ring) => isInside(ring, east, north))) {
    return false;
  }
  return rings.every((ring) => distanceToEdges(ring, east, north) >= radius + EDGE_MARGIN_METERS);
}

/**
 * Chooses a flat roof's surface and layout. `isTaken` says whether a close neighbour already
 * has a combination, which is then avoided, so no two neighbouring roofs look the same.
 */
export function chooseRoof(
  site: RoofSite,
  isTaken: (look: string) => boolean,
): { surface: RoofSurface; layout: RoofLayout } {
  const random = randomFrom(site.seed * 7 + 3);
  const area = areaOf(site.rings[0]);
  const isModern = site.style === "modern" || site.style === "tower";
  const surfaceWeights: Partial<Record<RoofSurface, number>> =
    site.kind === "campus"
      ? isModern
        ? { white: 3, rubber: 2, green: 2, gravel: 1, terrace: 1 }
        : { gravel: 3, white: 2, rubber: 2, bitumen: 2 }
      : site.kind === "apartments"
        ? { white: 2, rubber: 2, gravel: 2, bitumen: 2, terrace: 1.5, green: 1 }
        : site.kind === "home"
          ? { bitumen: 3, rubber: 2, gravel: 1 }
          : site.kind === "utility"
            ? { gravel: 3, bitumen: 2 }
            : { gravel: 3, bitumen: 2, white: 2, rubber: 2, green: 0.5 };
  let choice = { surface: "gravel" as RoofSurface, layout: "bare" as RoofLayout };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const surface = weighted(surfaceWeights, random);
    let layout: RoofLayout;
    if (surface === "green") {
      layout = "garden";
    } else if (surface === "terrace") {
      layout = "lounge";
    } else if (area < SMALL_ROOF_SQUARE_METERS) {
      layout = weighted({ bare: 3, scattered: 1 }, random);
    } else {
      layout = weighted({ plant: 3, scattered: 3, solar: 1.5, bare: 0.5 }, random);
    }
    choice = { surface, layout };
    if (!isTaken(`${surface}|${layout}`)) {
      break;
    }
  }
  return choice;
}

/** Places things on a roof one at a time, each clear of the edges and of the others. */
function createPlacer(site: RoofSite, plan: RoofPlan) {
  const taken: { east: number; north: number; radius: number }[] = [];
  return {
    /** Puts a prop down if there is room, and says whether there was. */
    place(prop: RoofProp, radius: number): boolean {
      if (!isClearOnRoof(site.rings, prop.east, prop.north, radius)) {
        return false;
      }
      if (
        taken.some(
          (other) =>
            Math.hypot(other.east - prop.east, other.north - prop.north) <
            other.radius + radius + 0.4,
        )
      ) {
        return false;
      }
      taken.push({ east: prop.east, north: prop.north, radius });
      plan.props.push(prop);
      return true;
    },
  };
}

/**
 * Plans what stands on a flat roof: drains and vents on every one; a hatch or a stairwell
 * bulkhead to get up there; then, by layout, air-conditioning units, ducts and exhaust fans,
 * skylights, rows of solar panels, planters, or seats and sunshades; on some, a satellite
 * dish or a mast; and on tall buildings, red aircraft lights at the corners.
 */
export function planFlatRoof(site: RoofSite, layout: RoofLayout): RoofPlan {
  const plan: RoofPlan = { props: [], beams: [] };
  const random = randomFrom(site.seed * 13 + 5);
  const placer = createPlacer(site, plan);
  const outline = site.rings[0];
  const area = areaOf(outline) - site.rings.slice(1).reduce((sum, ring) => sum + areaOf(ring), 0);
  const axis = roofAxis(outline);
  const across: [number, number] = [-axis[1], axis[0]];
  const turn = Math.atan2(axis[1], axis[0]);
  // The roof in its own terms: along the longest wall, and across it, from its middle.
  let [centreEast, centreNorth] = [0, 0];
  const points = (outline.length - 2) / 2;
  for (let index = 0; index + 3 < outline.length; index += 2) {
    centreEast += outline[index] / points;
    centreNorth += outline[index + 1] / points;
  }
  let [alongLow, alongHigh, acrossLow, acrossHigh] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let index = 0; index + 1 < outline.length; index += 2) {
    const [dEast, dNorth] = [outline[index] - centreEast, outline[index + 1] - centreNorth];
    const alongHere = dEast * axis[0] + dNorth * axis[1];
    const acrossHere = dEast * across[0] + dNorth * across[1];
    [alongLow, alongHigh] = [Math.min(alongLow, alongHere), Math.max(alongHigh, alongHere)];
    [acrossLow, acrossHigh] = [Math.min(acrossLow, acrossHere), Math.max(acrossHigh, acrossHere)];
  }
  const at = (along: number, acrossOffset: number): [number, number] => [
    centreEast + axis[0] * along + across[0] * acrossOffset,
    centreNorth + axis[1] * along + across[1] * acrossOffset,
  ];
  const anywhere = (): [number, number] =>
    at(
      alongLow + random() * (alongHigh - alongLow),
      acrossLow + random() * (acrossHigh - acrossLow),
    );
  const prop = (
    kind: RoofPropKind,
    [east, north]: [number, number],
    size: [number, number, number],
    color: string,
    extraTurn = 0,
    bottom = site.level,
  ): RoofProp => ({ kind, east, north, bottom, turn: turn + extraTurn, size, color });
  /** Tries random spots until one fits, and returns what was placed, or null. */
  const scatter = (
    make: (spot: [number, number]) => RoofProp,
    radius: number,
    tries = 14,
  ): RoofProp | null => {
    for (let attempt = 0; attempt < tries; attempt += 1) {
      const made = make(anywhere());
      if (placer.place(made, radius)) {
        return made;
      }
    }
    return null;
  };

  // A way up: a hatch on a small roof, a stairwell bulkhead with a door on a big one.
  const bulkheadColor = pickFrom(BULKHEAD_COLORS, random);
  if (area < SMALL_ROOF_SQUARE_METERS * 1.5) {
    scatter((spot) => prop("hatch", spot, [1.0, 0.35, 1.0], METAL_COLOR), 0.8);
  } else {
    const size: [number, number, number] = [
      3 + random() * 1.5,
      2.5 + random() * 0.6,
      2.6 + random(),
    ];
    scatter(
      (spot) => prop("bulkhead", spot, size, bulkheadColor, random() < 0.5 ? 0 : Math.PI),
      Math.hypot(size[0], size[2]) / 2,
    );
  }

  if (layout === "plant") {
    // A row of air-conditioning units, a duct beside them, exhaust fans. The row runs down
    // the middle if it fits there, or else wherever most of it fits, as round a courtyard.
    const units = Math.min(MOST_HVAC_UNITS, Math.max(1, Math.floor(area / 220)));
    const spacing = HVAC_SIZE[0] + 0.9 + random() * 0.6;
    const start = (alongLow + alongHigh) / 2 - ((units - 1) * spacing) / 2;
    const middle = (acrossLow + acrossHigh) / 2 + (random() - 0.5) * 2;
    const width = acrossHigh - acrossLow;
    const fitsIn = (rowAcross: number): number => {
      let fits = 0;
      for (let unit = 0; unit < units; unit += 1) {
        const [east, north] = at(start + unit * spacing, rowAcross);
        fits += isClearOnRoof(site.rings, east, north, 1.45) ? 1 : 0;
      }
      return fits;
    };
    const row = [0, 0.25, -0.25, 0.35, -0.35]
      .map((share) => middle + share * width)
      .reduce((best, candidate) => (fitsIn(candidate) > fitsIn(best) ? candidate : best));
    const color = pickFrom(HVAC_COLORS, random);
    const placedAlong: number[] = [];
    for (let unit = 0; unit < units; unit += 1) {
      const along = start + unit * spacing;
      if (placer.place(prop("hvac", at(along, row), HVAC_SIZE, color), 1.45)) {
        placedAlong.push(along);
      }
    }
    if (placedAlong.length >= 2) {
      const ductOffset = row + (random() < 0.5 ? 1.55 : -1.55);
      const first = Math.min(...placedAlong);
      const last = Math.max(...placedAlong);
      const middle = at((first + last) / 2, ductOffset);
      if (isClearOnRoof(site.rings, middle[0], middle[1], 0.2)) {
        plan.props.push(
          prop("duct", middle, [last - first + 1.2, 0.55, 0.65], DUCT_COLOR, 0, site.level + 0.35),
        );
      }
    }
    for (let fan = 0; fan < 1 + Math.floor(random() * 3); fan += 1) {
      scatter((spot) => prop("exhaustFan", spot, [0.9, 0.7, 0.9], METAL_COLOR), 0.6);
    }
  } else if (layout === "scattered") {
    const units = Math.max(1, Math.min(6, Math.floor(area / 300) + 1));
    for (let unit = 0; unit < units; unit += 1) {
      const color = pickFrom(HVAC_COLORS, random);
      scatter(
        (spot) => prop("hvac", spot, HVAC_SIZE, color, random() < 0.5 ? 0 : Math.PI / 2),
        1.45,
      );
    }
    if (area > 300) {
      const skylights = Math.min(8, Math.floor(area / 250));
      for (let light = 0; light < skylights; light += 1) {
        scatter((spot) => prop("skylight", spot, [1.6, 0.5, 1.1], "#e6e6e3"), 1.0);
      }
    }
    scatter((spot) => prop("exhaustFan", spot, [0.8, 0.6, 0.8], METAL_COLOR), 0.55);
  } else if (layout === "solar") {
    // Rows of panels tilted towards the south, a walkway between rows.
    const facesSouthAcross = across[1] < 0;
    const tiltTurn = facesSouthAcross ? 0 : Math.PI;
    let panels = 0;
    for (
      let rowAcross = acrossLow + 2;
      rowAcross < acrossHigh - 2 && panels < MOST_SOLAR_PANELS;
      rowAcross += 2.6
    ) {
      for (
        let along = alongLow + 1.5;
        along < alongHigh - 1.5 && panels < MOST_SOLAR_PANELS;
        along += 1.08
      ) {
        if (
          placer.place(prop("solar", at(along, rowAcross), SOLAR_PANEL, "#1d2a44", tiltTurn), 0.45)
        ) {
          panels += 1;
        }
      }
    }
    scatter((spot) => prop("hvac", spot, [1.2, 0.9, 0.8], pickFrom(HVAC_COLORS, random)), 0.9);
  } else if (layout === "garden") {
    for (let shrub = 0; shrub < Math.min(12, Math.floor(area / 60)); shrub += 1) {
      const size = 0.6 + random() * 0.8;
      scatter(
        (spot) => prop("shrub", spot, [size, size * 0.8, size], pickFrom(SHRUB_COLORS, random)),
        size / 2,
      );
    }
    if (area > 300) {
      scatter((spot) => prop("skylight", spot, [1.8, 0.5, 1.2], "#e6e6e3"), 1.1);
    }
  } else if (layout === "lounge") {
    // Planters round the edge, tables with sunshades in the middle.
    const planterColor = pickFrom(PLANTER_COLORS, random);
    for (let planter = 0; planter < Math.min(10, Math.floor(area / 50)); planter += 1) {
      scatter(
        (spot) =>
          prop("planter", spot, [1.8, 0.6, 0.7], planterColor, random() < 0.5 ? 0 : Math.PI / 2),
        1.0,
      );
    }
    const shadeColor = pickFrom(SHADE_COLORS, random);
    for (let table = 0; table < Math.min(6, Math.floor(area / 90) + 1); table += 1) {
      scatter((spot) => prop("umbrella", spot, [2.6, 2.4, 2.6], shadeColor), 1.4);
    }
  }

  // Conduits from units running off across the roof, as electrics and pipes do.
  for (const unit of plan.props.filter((each) => each.kind === "hvac").slice(0, 4)) {
    const length = 3 + random() * 6;
    const sideways = random() < 0.5;
    const direction: [number, number] = sideways ? across : axis;
    const sign = random() < 0.5 ? -1 : 1;
    const start = 1.6;
    const middle: [number, number] = [
      unit.east + direction[0] * sign * (start + length / 2),
      unit.north + direction[1] * sign * (start + length / 2),
    ];
    const end: [number, number] = [
      unit.east + direction[0] * sign * (start + length),
      unit.north + direction[1] * sign * (start + length),
    ];
    if (
      isClearOnRoof(site.rings, middle[0], middle[1], 0.1) &&
      isClearOnRoof(site.rings, end[0], end[1], 0.1)
    ) {
      plan.props.push(
        prop(
          "duct",
          middle,
          [length, 0.12, 0.12],
          METAL_COLOR,
          sideways ? Math.PI / 2 : 0,
          site.level + 0.15,
        ),
      );
    }
  }
  // Vents and drains on every roof.
  for (let vent = 0; vent < Math.min(8, 2 + Math.floor(area / 250)); vent += 1) {
    scatter((spot) => prop("exhaustFan", spot, [0.45, 0.45, 0.45], METAL_COLOR), 0.3);
  }
  for (let stack = 0; stack < Math.min(10, 2 + Math.floor(area / 200)); stack += 1) {
    const radius = 0.08 + random() * 0.1;
    scatter(
      (spot) => prop("stack", spot, [radius * 2, 0.6 + random() * 1.4, radius * 2], METAL_COLOR),
      0.3,
    );
  }
  for (let drain = 0; drain < Math.min(4, 1 + Math.floor(area / 400)); drain += 1) {
    scatter((spot) => prop("drain", spot, [0.4, 0.04, 0.4], DRAIN_COLOR), 0.3);
  }
  // A satellite dish on some, a radio mast on others.
  if (random() < (site.kind === "apartments" || site.kind === "home" ? 0.4 : 0.2)) {
    const size = 0.7 + random() * 0.9;
    // Pointed at the satellites over the equator: roughly south.
    const south = -Math.PI / 2 + (random() - 0.5) * 0.6;
    scatter((spot) => prop("dish", spot, [size, size, size], DISH_COLOR, south - turn), 0.7);
  }
  const isTall = site.level >= WARNING_LIGHT_HEIGHT_METERS;
  if (random() < (isTall ? 0.6 : 0.15)) {
    const height = isTall ? 6 + random() * 6 : 3 + random() * 3;
    const mast = scatter((spot) => prop("mast", spot, [0.12, height, 0.12], "#2f3236"), 0.4);
    if (mast && isTall) {
      plan.props.push(warningLight(mast.east, mast.north, mast.bottom + height));
    }
  }
  // Red lights for aircraft at the corners of a tall building's roof.
  if (isTall) {
    for (const [east, north] of cornersOf(outline, 4)) {
      plan.props.push(warningLight(east, north, site.parapetTop));
    }
  }
  return plan;
}

/** A red light for aircraft, blinking at night. */
function warningLight(east: number, north: number, bottom: number): RoofProp {
  return { kind: "light", east, north, bottom, turn: 0, size: [0.4, 0.4, 0.4], color: "#ff2020" };
}

/** The corners of an outline furthest out in each direction, up to `count`, without repeats. */
function cornersOf(outline: number[], count: number): [number, number][] {
  const points: [number, number][] = [];
  for (let index = 0; index + 3 < outline.length; index += 2) {
    points.push([outline[index], outline[index + 1]]);
  }
  const corners = new Map<string, [number, number]>();
  const directions: [number, number][] = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  for (const [dEast, dNorth] of directions.slice(0, count)) {
    let best = points[0];
    for (const point of points) {
      if (point[0] * dEast + point[1] * dNorth > best[0] * dEast + best[1] * dNorth) {
        best = point;
      }
    }
    corners.set(`${best[0]},${best[1]}`, best);
  }
  return [...corners.values()];
}

/**
 * Plans a pitched roof's details: caps along its ridge and hips, gutters along the eaves with
 * downspouts at two corners, and dormer windows on long slopes. Campus roofs get copper
 * gone green or lead; houses get dark caps and white or brown gutters.
 */
export function planPitchedRoof(shape: PitchedShape, isCampus: boolean, seed: number): RoofPlan {
  const plan: RoofPlan = { props: [], beams: [] };
  const random = randomFrom(seed * 19 + 11);
  const { outline, ridge, eave, top } = shape;
  const capColor = isCampus
    ? random() < 0.35
      ? PATINA_COLOR
      : LEAD_COLOR
    : pickFrom(HOUSE_CAP_COLORS, random);
  const gutterColor = isCampus
    ? capColor === PATINA_COLOR
      ? PATINA_COLOR
      : "#3a3d40"
    : pickFrom(HOUSE_GUTTER_COLORS, random);
  const isAnticlockwise =
    outline.reduce(
      (sum, _, index) =>
        index % 2 === 0 && index + 3 < outline.length
          ? sum + outline[index] * outline[index + 3] - outline[index + 2] * outline[index + 1]
          : sum,
      0,
    ) > 0;
  const outwardSign = isAnticlockwise ? 1 : -1;
  const dormerWall = isCampus ? WALL_TRIM.campus : WALL_TRIM.plain;
  let downspouts = 0;
  for (let index = 0; index + 3 < outline.length; index += 2) {
    const [east0, north0, east1, north1] = outline.slice(index, index + 4);
    const [ridgeEast0, ridgeNorth0, ridgeEast1, ridgeNorth1] = ridge.slice(index, index + 4);
    const length = Math.hypot(east1 - east0, north1 - north0);
    if (length < 0.05) {
      continue;
    }
    const outward: [number, number] = [
      (outwardSign * (north1 - north0)) / length,
      (outwardSign * -(east1 - east0)) / length,
    ];
    // The cap over the hip, from the eave corner up to the ridge corner.
    plan.beams.push({
      kind: "hipCap",
      from: [east0, eave + 0.05, north0],
      to: [ridgeEast0, top + 0.05, ridgeNorth0],
      thickness: 0.2,
      color: capColor,
    });
    if (Math.hypot(ridgeEast1 - ridgeEast0, ridgeNorth1 - ridgeNorth0) > 0.3) {
      plan.beams.push({
        kind: "ridgeCap",
        from: [ridgeEast0, top + 0.06, ridgeNorth0],
        to: [ridgeEast1, top + 0.06, ridgeNorth1],
        thickness: 0.24,
        color: capColor,
      });
    }
    // The gutter just outside the top of the wall.
    const gutterOut = 0.14;
    plan.beams.push({
      kind: "gutter",
      from: [east0 + outward[0] * gutterOut, eave - 0.08, north0 + outward[1] * gutterOut],
      to: [east1 + outward[0] * gutterOut, eave - 0.08, north1 + outward[1] * gutterOut],
      thickness: 0.15,
      color: gutterColor,
    });
    if (downspouts < 2 && length > 4 && (index === 0 || random() < 0.3)) {
      downspouts += 1;
      plan.props.push({
        kind: "downspout",
        east: east0 + outward[0] * gutterOut + ((east1 - east0) / length) * 0.4,
        north: north0 + outward[1] * gutterOut + ((north1 - north0) / length) * 0.4,
        bottom: 0,
        turn: 0,
        size: [0.1, eave - 0.1, 0.1],
        color: gutterColor,
      });
    }
    // Dormers along long slopes: every few metres on campus halls, one now and then on houses.
    const dormerEvery = isCampus ? 6.5 : 0;
    const dormers = isCampus
      ? Math.floor((length - 4) / dormerEvery)
      : length > 7 && random() < 0.3
        ? 1
        : 0;
    if (dormers <= 0 || top - eave < 2.2) {
      continue;
    }
    const facing = Math.atan2(outward[1], outward[0]);
    for (let dormer = 0; dormer < dormers; dormer += 1) {
      const share = dormers === 1 ? 0.5 : 0.18 + (0.64 * dormer) / (dormers - 1);
      const eaveEast = east0 + (east1 - east0) * share;
      const eaveNorth = north0 + (north1 - north0) * share;
      const ridgeEast = ridgeEast0 + (ridgeEast1 - ridgeEast0) * share;
      const ridgeNorth = ridgeNorth0 + (ridgeNorth1 - ridgeNorth0) * share;
      const up = 0.3;
      plan.props.push({
        kind: "dormer",
        east: eaveEast + (ridgeEast - eaveEast) * up,
        north: eaveNorth + (ridgeNorth - eaveNorth) * up,
        bottom: eave + (top - eave) * up - 0.5,
        turn: facing,
        size: isCampus ? [1.7, 2.1, 2.6] : [1.5, 1.8, 2.2],
        color: dormerWall,
      });
    }
  }
  return plan;
}
