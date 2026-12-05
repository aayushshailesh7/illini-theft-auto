import { compassHeading } from "./traffic";
import { TUNABLES } from "./tunables";
import type { Road } from "./worldData";
import { steadyRandom } from "./worldTrees";

/** Where a piece of street furniture stands and which way it faces (compass degrees). */
export interface Placement {
  east: number;
  north: number;
  heading: number;
}

/** A flat four-cornered patch of paint, as [east, north] corners in order round it. */
export type PaintQuad = [number, number][];

/** Where roads meet: points shared by two or more streets. */
export interface Junction {
  east: number;
  north: number;
  /** True if a main road is one of the roads that meet there. */
  hasMainRoad: boolean;
}

const CAR_ROADS = new Set(["major", "street"]);
/** Spacing along roads and paths, in metres. */
const LAMP_SPACING = 32;
const HYDRANT_SPACING = 110;
const MANHOLE_SPACING = 55;
const BUS_STOP_SPACING = 380;
const BENCH_SPACING = 45;
const BIKE_RACK_SPACING = 150;
const PLANTER_SPACING = 28;
/** Trees lining paths stand this far apart along them, and never closer than this to another. */
const LINING_TREE_SPACING = 20;
const LINING_TREE_CLEARANCE = 8;
/** Nothing is put this close to the middle of a junction, where it would be in the road. */
const JUNCTION_CLEARANCE = 9;
/** Planters line main roads near the middle of campus and Campustown. */
const PLANTER_REACH_FROM_ORIGIN = 900;
const GRID = 25;

/** The point, and the way along the line, at every so many metres along a line of points. */
export function pointsAlong(
  points: number[],
  spacing: number,
  start = spacing / 2,
): { east: number; north: number; alongEast: number; alongNorth: number }[] {
  const found: { east: number; north: number; alongEast: number; alongNorth: number }[] = [];
  let next = start;
  let travelled = 0;
  for (let index = 0; index + 3 < points.length; index += 2) {
    const [east0, north0, east1, north1] = points.slice(index, index + 4);
    const length = Math.hypot(east1 - east0, north1 - north0);
    if (length < 1e-6) {
      continue;
    }
    const [alongEast, alongNorth] = [(east1 - east0) / length, (north1 - north0) / length];
    while (next <= travelled + length) {
      const distance = next - travelled;
      found.push({
        east: east0 + alongEast * distance,
        north: north0 + alongNorth * distance,
        alongEast,
        alongNorth,
      });
      next += spacing;
    }
    travelled += length;
  }
  return found;
}

/** Finds where streets meet: points that two or more streets share. */
export function findJunctions(roads: Road[]): Junction[] {
  const meeting = new Map<
    string,
    { east: number; north: number; roads: Set<number>; main: boolean }
  >();
  roads.forEach((road, roadIndex) => {
    if (!CAR_ROADS.has(road.kind)) {
      return;
    }
    for (let index = 0; index + 1 < road.points.length; index += 2) {
      const [east, north] = [road.points[index], road.points[index + 1]];
      const key = `${Math.round(east * 2)},${Math.round(north * 2)}`;
      const entry = meeting.get(key) ?? { east, north, roads: new Set(), main: false };
      entry.roads.add(roadIndex);
      entry.main ||= road.kind === "major";
      meeting.set(key, entry);
    }
  });
  return [...meeting.values()]
    .filter((entry) => entry.roads.size >= 2)
    .map(({ east, north, main }) => ({ east, north, hasMainRoad: main }));
}

/** A quick test of whether a point is close to any junction. */
export function createJunctionTest(
  junctions: Junction[],
): (east: number, north: number, reach?: number) => boolean {
  const grid = new Map<string, Junction[]>();
  for (const junction of junctions) {
    const key = `${Math.floor(junction.east / GRID)},${Math.floor(junction.north / GRID)}`;
    grid.set(key, [...(grid.get(key) ?? []), junction]);
  }
  return (east, north, reach = JUNCTION_CLEARANCE) => {
    const [cellEast, cellNorth] = [Math.floor(east / GRID), Math.floor(north / GRID)];
    for (let dEast = -1; dEast <= 1; dEast += 1) {
      for (let dNorth = -1; dNorth <= 1; dNorth += 1) {
        for (const junction of grid.get(`${cellEast + dEast},${cellNorth + dNorth}`) ?? []) {
          if (Math.hypot(junction.east - east, junction.north - north) < reach) {
            return true;
          }
        }
      }
    }
    return false;
  };
}

/**
 * Things placed at the side of roads or paths of some kinds: every so many metres, a given
 * distance out from the edge, on alternating sides or always on the right, facing the road.
 */
function alongRoads(
  roads: Road[],
  kinds: Set<string>,
  spacing: number,
  outFromEdge: number,
  options: {
    alternate?: boolean;
    isNearJunction?: (east: number, north: number) => boolean;
    keep?: (east: number, north: number, index: number) => boolean;
  } = {},
): Placement[] {
  const placements: Placement[] = [];
  let count = 0;
  roads.forEach((road) => {
    if (!kinds.has(road.kind)) {
      return;
    }
    const offset = road.width / 2 + outFromEdge;
    pointsAlong(road.points, spacing).forEach((point, index) => {
      const side = options.alternate && index % 2 === 1 ? -1 : 1;
      // To the right of the way along the road is (north, -east).
      const east = point.east + point.alongNorth * offset * side;
      const north = point.north - point.alongEast * offset * side;
      count += 1;
      if (options.isNearJunction?.(east, north) || options.keep?.(east, north, count) === false) {
        return;
      }
      // Facing back towards the road.
      placements.push({
        east,
        north,
        heading: compassHeading(-point.alongNorth * side, point.alongEast * side),
      });
    });
  });
  return placements;
}

/** Every kind of street furniture, placed along the map's streets and paths. */
export interface Furniture {
  lampPosts: Placement[];
  hydrants: Placement[];
  manholes: Placement[];
  busStops: Placement[];
  benches: Placement[];
  trashCans: Placement[];
  bikeRacks: Placement[];
  planters: Placement[];
  streetSigns: Placement[];
}

/** A rectangle of the map, in metres from its origin. */
export interface MapArea {
  west: number;
  south: number;
  east: number;
  north: number;
}

/**
 * Places every kind of street furniture. `pathLampAreas` are where footpaths are lit by lamps
 * too, such as the campus quads; elsewhere only streets have lamps.
 */
export function placeFurniture(
  roads: Road[],
  junctions: Junction[],
  pathLampAreas: MapArea[] = [],
): Furniture {
  const isNearJunction = createJunctionTest(junctions);
  const carRoads = CAR_ROADS;
  const paths = new Set(["path"]);
  const mainRoads = new Set(["major"]);
  const benches = alongRoads(roads, paths, BENCH_SPACING, 1.0, { alternate: true });
  // A bin beside every other bench, a little along from it.
  const trashCans = benches
    .filter((_, index) => index % 2 === 0)
    .map((bench) => {
      const facing = (bench.heading * Math.PI) / 180;
      // Along the path is across the bench's facing direction.
      return {
        east: bench.east + Math.cos(facing) * 1.6,
        north: bench.north - Math.sin(facing) * 1.6,
        heading: bench.heading,
      };
    });
  return {
    lampPosts: [
      ...alongRoads(roads, carRoads, LAMP_SPACING, 0.8, { alternate: true, isNearJunction }),
      // Lamps along the quads' footpaths, so their paths can be seen at night.
      ...alongRoads(roads, paths, TUNABLES.night.pathLampSpacingMeters, 0.6, {
        alternate: true,
        keep: (east, north) =>
          pathLampAreas.some(
            (area) =>
              east > area.west && east < area.east && north > area.south && north < area.north,
          ),
      }),
    ],
    hydrants: alongRoads(roads, carRoads, HYDRANT_SPACING, 0.5, { isNearJunction }),
    manholes: roads
      .filter((road) => carRoads.has(road.kind))
      .flatMap((road) =>
        // In the lane, a quarter of the road's width to the right of its middle.
        pointsAlong(road.points, MANHOLE_SPACING).map((point) => ({
          east: point.east + (point.alongNorth * road.width) / 4,
          north: point.north - (point.alongEast * road.width) / 4,
          heading: compassHeading(point.alongEast, point.alongNorth),
        })),
      )
      .filter((spot) => !isNearJunction(spot.east, spot.north)),
    busStops: alongRoads(roads, mainRoads, BUS_STOP_SPACING, 2.4, { isNearJunction }),
    benches,
    trashCans,
    bikeRacks: alongRoads(roads, paths, BIKE_RACK_SPACING, 1.6, {
      keep: (_east, _north, index) => steadyRandom(index, 41) < 0.5,
    }),
    planters: alongRoads(roads, mainRoads, PLANTER_SPACING, 2.6, {
      isNearJunction,
      keep: (east, north) => Math.hypot(east, north) < PLANTER_REACH_FROM_ORIGIN,
    }),
    streetSigns: junctions.map((junction, index) => ({
      east: junction.east + 6,
      north: junction.north + 6,
      heading: (index * 90) % 360,
    })),
  };
}

/**
 * Zebra crossings over the roads leading into every junction with a main road: white bars,
 * running the way the traffic goes, laid across the road a little back from the junction.
 */
export function crosswalkBars(roads: Road[], junctions: Junction[]): PaintQuad[] {
  const bars: PaintQuad[] = [];
  const isMainJunction = new Map<string, Junction>();
  for (const junction of junctions) {
    if (junction.hasMainRoad) {
      isMainJunction.set(
        `${Math.round(junction.east * 2)},${Math.round(junction.north * 2)}`,
        junction,
      );
    }
  }
  for (const road of roads) {
    if (!CAR_ROADS.has(road.kind)) {
      continue;
    }
    const count = road.points.length / 2;
    for (let point = 0; point < count; point += 1) {
      const [east, north] = [road.points[point * 2], road.points[point * 2 + 1]];
      if (!isMainJunction.has(`${Math.round(east * 2)},${Math.round(north * 2)}`)) {
        continue;
      }
      // An arm of the road leads away from the junction on each side that has a next point.
      for (const step of [-1, 1]) {
        const next = point + step;
        if (next < 0 || next >= count) {
          continue;
        }
        const [nextEast, nextNorth] = [road.points[next * 2], road.points[next * 2 + 1]];
        const length = Math.hypot(nextEast - east, nextNorth - north);
        const setBack = 7;
        if (length < setBack + 3) {
          continue;
        }
        const [awayEast, awayNorth] = [(nextEast - east) / length, (nextNorth - north) / length];
        const [acrossEast, acrossNorth] = [awayNorth, -awayEast];
        const [middleEast, middleNorth] = [east + awayEast * setBack, north + awayNorth * setBack];
        for (let across = -road.width / 2 + 0.6; across <= road.width / 2 - 0.6; across += 1.1) {
          const corner = (alongShare: number, acrossShare: number): [number, number] => [
            middleEast + awayEast * alongShare + acrossEast * (across + acrossShare),
            middleNorth + awayNorth * alongShare + acrossNorth * (across + acrossShare),
          ];
          bars.push([
            corner(-1.4, -0.25),
            corner(1.4, -0.25),
            corner(1.4, 0.25),
            corner(-1.4, 0.25),
          ]);
        }
      }
    }
  }
  return bars;
}

/**
 * Trees lining the walkways of a lawn such as the Main Quad: one each side of every path in
 * an area, every so many metres. `isClear` says whether a spot is free to plant in.
 */
export function treesLiningPaths(
  roads: Road[],
  area: { west: number; south: number; east: number; north: number },
  isClear: (east: number, north: number) => boolean,
): number[] {
  const trees: number[] = [];
  for (const road of roads) {
    if (road.kind !== "path") {
      continue;
    }
    for (const point of pointsAlong(road.points, LINING_TREE_SPACING)) {
      for (const side of [-1, 1]) {
        const offset = road.width / 2 + 3.2;
        const east = point.east + point.alongNorth * offset * side;
        const north = point.north - point.alongEast * offset * side;
        const isInArea =
          east > area.west && east < area.east && north > area.south && north < area.north;
        let isSpaced = true;
        for (let other = 0; other < trees.length && isSpaced; other += 2) {
          isSpaced =
            Math.hypot(trees[other] - east, trees[other + 1] - north) >= LINING_TREE_CLEARANCE;
        }
        if (isInArea && isSpaced && isClear(east, north)) {
          trees.push(east, north);
        }
      }
    }
  }
  return trees;
}
