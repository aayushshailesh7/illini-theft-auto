import { ALMA_MATER, almaMaterOutline } from "./almaMater";
import type { LngLat, Ring } from "./geo";
import { isFootprintNear, isInsideAnyFootprint, toFootprints, type Footprint } from "./walk";

const METERS_PER_DEGREE_LATITUDE = 111_320;
const BUILDING_KINDS = ["campus", "home", "apartments", "shop", "worship", "utility", "other"];
const ROAD_KINDS = ["major", "street", "service", "path"];
const AREA_KINDS = ["grass", "parking", "water", "pitch", "wood"];

/** OpenStreetMap's many building types, grouped by how the game draws their walls. */
export type BuildingKind =
  "campus" | "home" | "apartments" | "shop" | "worship" | "utility" | "other";

export interface Building {
  kind: BuildingKind;
  /** Metres from the ground to the roof. */
  height: number;
  /**
   * The outline, then any courtyards, each as flat [east, north, east, north, ...] metres
   * from the world's origin. Every ring ends on the point it started from.
   */
  rings: number[][];
}

export type RoadKind = "major" | "street" | "service" | "path";

/** A street, driveway or footpath, as a line with a width. */
export interface Road {
  kind: RoadKind;
  /** Metres from one edge to the other. */
  width: number;
  isOneWay: boolean;
  /** The centre line as flat [east, north, east, north, ...] metres from the world's origin. */
  points: number[];
}

export type AreaKind = "grass" | "parking" | "water" | "pitch" | "wood";

/** A patch of ground with one surface: a lawn, a car park, a pond. */
export interface Area {
  kind: AreaKind;
  rings: number[][];
}

/** What scripts/build-world.mjs records about the area it downloaded. */
export interface WorldInfo {
  area: { west: number; east: number; south: number; north: number };
  /** The point that all the map's metre measurements are taken from. */
  origin: LngLat;
  /** The ground photos form a grid of this many tiles. Row 0 is the southernmost. */
  ground: { columns: number; rows: number };
}

/** A point on the map's flat ground, in metres east and north of its origin. */
export interface LocalPoint {
  east: number;
  north: number;
}

export interface World {
  info: WorldInfo;
  buildings: Building[];
  roads: Road[];
  areas: Area[];
  /** Where each mapped tree stands, as flat [east, north, east, north, ...] metres. */
  trees: number[];
  toLocal(point: LngLat): LocalPoint;
  toLngLat(point: LocalPoint): LngLat;
  /** The outlines of the buildings within a distance of a point, for stopping the player. */
  footprintsNear(point: LngLat, meters: number): Footprint[];
  /** True if a point is off the edge of the map, or too close to it to stand on. */
  isOutside(point: LngLat): boolean;
  /** How tall the building at a point is, or 0 if there is none there. */
  buildingHeightAt(point: LngLat): number;
  /** True if a point is in a pond, lake or river. */
  isWaterAt(point: LngLat): boolean;
}

/** The player is kept this far inside the edge, so the edge of the ground is never underfoot. */
const EDGE_MARGIN_METERS = 25;

function metersPerDegreeLongitude(origin: LngLat): number {
  return METERS_PER_DEGREE_LATITUDE * Math.cos((origin.lat * Math.PI) / 180);
}

export function toLocal(origin: LngLat, point: LngLat): LocalPoint {
  return {
    east: (point.lng - origin.lng) * metersPerDegreeLongitude(origin),
    north: (point.lat - origin.lat) * METERS_PER_DEGREE_LATITUDE,
  };
}

export function toLngLat(origin: LngLat, point: LocalPoint): LngLat {
  return {
    lng: origin.lng + point.east / metersPerDegreeLongitude(origin),
    lat: origin.lat + point.north / METERS_PER_DEGREE_LATITUDE,
  };
}

/** True for a flat list of at least `fewestPoints` [east, north] pairs of real numbers. */
function isPointList(value: unknown, fewestPoints: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length >= fewestPoints * 2 &&
    value.length % 2 === 0 &&
    value.every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate))
  );
}

function isRingList(value: unknown): value is number[][] {
  return Array.isArray(value) && value.length > 0 && value.every((ring) => isPointList(ring, 4));
}

function hasKind(value: unknown, kinds: string[]): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    kinds.includes((value as Record<string, unknown>).kind as string)
  );
}

/** Checks one entry of the downloaded building file before the game trusts it. */
export function isBuilding(value: unknown): value is Building {
  return (
    hasKind(value, BUILDING_KINDS) &&
    typeof value.height === "number" &&
    value.height > 0 &&
    isRingList(value.rings)
  );
}

export function isRoad(value: unknown): value is Road {
  return (
    hasKind(value, ROAD_KINDS) &&
    typeof value.width === "number" &&
    value.width > 0 &&
    typeof value.isOneWay === "boolean" &&
    isPointList(value.points, 2)
  );
}

export function isArea(value: unknown): value is Area {
  return hasKind(value, AREA_KINDS) && isRingList(value.rings);
}

function isWorldInfo(value: unknown): value is WorldInfo {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const { area, origin, ground } = value as Record<string, Record<string, unknown> | undefined>;
  const areNumbers = (...values: unknown[]): boolean =>
    values.every((entry) => typeof entry === "number" && Number.isFinite(entry));
  return (
    area !== undefined &&
    origin !== undefined &&
    ground !== undefined &&
    areNumbers(area.west, area.east, area.south, area.north, origin.lng, origin.lat) &&
    areNumbers(ground.columns, ground.rows)
  );
}

/** A building's or an area's rings as longitude and latitude, the form the collision helpers use. */
function footprintsOf(shape: { rings: number[][] }, origin: LngLat): Footprint[] {
  const rings: Ring[] = shape.rings.map((ring) => {
    const points: Ring = [];
    for (let index = 0; index + 1 < ring.length; index += 2) {
      const { lng, lat } = toLngLat(origin, { east: ring[index], north: ring[index + 1] });
      points.push([lng, lat]);
    }
    return points;
  });
  return toFootprints({ type: "Polygon", coordinates: rings });
}

/** What the downloaded files hold, once each entry has been checked. */
export interface WorldContents {
  buildings: Building[];
  roads: Road[];
  areas: Area[];
  trees: number[];
}

/** Turns the downloaded files into a world the game can ask questions of. */
export function createWorld(info: WorldInfo, contents: WorldContents): World {
  const { buildings } = contents;
  const { area, origin } = info;
  const footprints = buildings.map((building) => ({
    height: building.height,
    outlines: footprintsOf(building, origin),
  }));
  // The Alma Mater's granite base is in nobody's way but its own: a solid block, like a wall.
  const statue = toLocal(origin, ALMA_MATER.location);
  const outline = almaMaterOutline();
  const statueOutlines = footprintsOf(
    {
      rings: [
        outline.map((value, index) => value + (index % 2 === 0 ? statue.east : statue.north)),
      ],
    },
    origin,
  );
  const allOutlines = [...footprints.flatMap((entry) => entry.outlines), ...statueOutlines];
  const waterOutlines = contents.areas
    .filter((patch) => patch.kind === "water")
    .flatMap((patch) => footprintsOf(patch, origin));
  const latMargin = EDGE_MARGIN_METERS / METERS_PER_DEGREE_LATITUDE;
  const lngMargin = EDGE_MARGIN_METERS / metersPerDegreeLongitude(origin);

  return {
    info,
    ...contents,
    toLocal: (point) => toLocal(origin, point),
    toLngLat: (point) => toLngLat(origin, point),
    footprintsNear: (point, meters) =>
      allOutlines.filter((outline) => isFootprintNear(outline, point, meters)),
    isOutside: (point) =>
      point.lng < area.west + lngMargin ||
      point.lng > area.east - lngMargin ||
      point.lat < area.south + latMargin ||
      point.lat > area.north - latMargin,
    buildingHeightAt(point) {
      let tallest = 0;
      for (const { height, outlines } of footprints) {
        if (height > tallest && isInsideAnyFootprint(point, outlines)) {
          tallest = height;
        }
      }
      return tallest;
    },
    isWaterAt: (point) => isInsideAnyFootprint(point, waterOutlines),
  };
}

/** Downloads the map's files from the app's own folder. Rejects if they are missing or damaged. */
export async function loadWorld(baseUrl: string): Promise<World> {
  const names = ["world", "buildings", "roads", "areas", "trees"];
  const responses = await Promise.all(names.map((name) => fetch(`${baseUrl}world/${name}.json`)));
  if (responses.some((response) => !response.ok)) {
    throw new Error("The map files are missing. Run `npm run build:world` to download them.");
  }
  const [info, buildings, roads, areas, trees]: unknown[] = await Promise.all(
    responses.map((response) => response.json()),
  );
  const areLists = [buildings, roads, areas].every((list) => Array.isArray(list));
  if (!isWorldInfo(info) || !areLists || !isPointList(trees, 0)) {
    throw new Error("The map files are not in the expected form.");
  }
  return createWorld(info, {
    buildings: (buildings as unknown[]).filter(isBuilding),
    roads: (roads as unknown[]).filter(isRoad),
    areas: (areas as unknown[]).filter(isArea),
    trees,
  });
}
