import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { distanceMeters } from "./geo";
import { CAMPUS_PLACES, STARTING_SPOT } from "./places";
import {
  areaOf,
  claddingOf,
  groundTilesOf,
  isAnticlockwise,
  isInsideRing,
  shingleColorOf,
} from "./worldBuildings";
import {
  createWorld,
  isArea,
  isBuilding,
  isRoad,
  toLngLat,
  toLocal,
  type Building,
  type World,
  type WorldInfo,
} from "./worldData";
import { dashesAlong, stripAlong } from "./worldStreets";
import { brightestDirection, dimTo } from "./worldSurfaces";
import { steadyRandom } from "./worldTrees";

/** The files that scripts/build-world.mjs downloaded, read straight from the project. */
function readWorldFile(name: string): unknown {
  return JSON.parse(readFileSync(`public/world/${name}.json`, "utf8"));
}

const info = readWorldFile("world") as WorldInfo;
const downloaded = {
  buildings: readWorldFile("buildings") as unknown[],
  roads: readWorldFile("roads") as unknown[],
  areas: readWorldFile("areas") as unknown[],
  trees: readWorldFile("trees") as number[],
};
const world: World = createWorld(info, {
  buildings: downloaded.buildings.filter(isBuilding),
  roads: downloaded.roads.filter(isRoad),
  areas: downloaded.areas.filter(isArea),
  trees: downloaded.trees,
});

describe("converting between the map and the scene's metres", () => {
  it("puts the origin at zero", () => {
    expect(toLocal(info.origin, info.origin)).toEqual({ east: 0, north: 0 });
  });

  it("measures the same distances as the rest of the game", () => {
    const illiniUnion = CAMPUS_PLACES.find((place) => place.id === "illini-union")!;
    const local = toLocal(info.origin, illiniUnion.location);
    const straightLine = distanceMeters(info.origin, illiniUnion.location);
    // The scene treats the ground as flat, which is right to within a metre or two per kilometre.
    expect(Math.abs(Math.hypot(local.east, local.north) - straightLine)).toBeLessThan(
      straightLine * 0.005,
    );
  });

  it("goes there and back without drifting", () => {
    const back = toLngLat(info.origin, toLocal(info.origin, STARTING_SPOT));
    expect(back.lng).toBeCloseTo(STARTING_SPOT.lng, 9);
    expect(back.lat).toBeCloseTo(STARTING_SPOT.lat, 9);
  });

  it("puts east and north the right way round", () => {
    const northEast = toLocal(info.origin, {
      lng: info.origin.lng + 0.001,
      lat: info.origin.lat + 0.001,
    });
    expect(northEast.east).toBeGreaterThan(0);
    expect(northEast.north).toBeGreaterThan(0);
  });
});

describe("the downloaded map files", () => {
  it("hold a real town's worth of buildings, streets and trees", () => {
    expect(world.buildings.length).toBeGreaterThan(3000);
    expect(world.roads.length).toBeGreaterThan(5000);
    expect(world.areas.length).toBeGreaterThan(500);
    expect(world.trees.length / 2).toBeGreaterThan(2000);
  });

  it("are all in the form the game expects", () => {
    expect(world.buildings).toHaveLength(downloaded.buildings.length);
    expect(world.roads).toHaveLength(downloaded.roads.length);
    expect(world.areas).toHaveLength(downloaded.areas.length);
  });

  it("have a street to start the game on", () => {
    const start = toLocal(info.origin, STARTING_SPOT);
    const isNearStart = (points: number[]): boolean => {
      for (let index = 0; index + 1 < points.length; index += 2) {
        if (Math.hypot(points[index] - start.east, points[index + 1] - start.north) < 30) {
          return true;
        }
      }
      return false;
    };
    expect(world.roads.some((road) => road.kind !== "path" && isNearStart(road.points))).toBe(true);
  });
});

describe("checking entries before trusting them", () => {
  const building: Building = { kind: "campus", height: 12, rings: [[0, 0, 10, 0, 10, 10, 0, 0]] };

  it("accepts well-formed entries", () => {
    expect(isBuilding(building)).toBe(true);
    expect(isRoad({ kind: "street", width: 8, isOneWay: false, points: [0, 0, 5, 5] })).toBe(true);
    expect(isArea({ kind: "grass", rings: [[0, 0, 10, 0, 10, 10, 0, 0]] })).toBe(true);
  });

  it("rejects entries that are damaged or of an unknown kind", () => {
    expect(isBuilding(null)).toBe(false);
    expect(isBuilding({ ...building, kind: "castle" })).toBe(false);
    expect(isBuilding({ ...building, height: 0 })).toBe(false);
    expect(isBuilding({ ...building, rings: [[0, 0, 10]] })).toBe(false);
    expect(isBuilding({ ...building, rings: [] })).toBe(false);
    expect(isRoad({ kind: "street", width: 8, isOneWay: false, points: [0, 0] })).toBe(false);
    expect(isRoad({ kind: "street", width: "wide", isOneWay: false, points: [0, 0, 5, 5] })).toBe(
      false,
    );
    expect(isArea({ kind: "lava", rings: [[0, 0, 10, 0, 10, 10, 0, 0]] })).toBe(false);
  });
});

describe("questions the game asks of the world", () => {
  const illiniUnion = CAMPUS_PLACES.find((place) => place.id === "illini-union")!;

  it("knows there is a building at a landmark and how tall it is", () => {
    expect(world.buildingHeightAt(illiniUnion.location)).toBeGreaterThan(5);
  });

  it("knows the drop-off points and the starting spot are out in the open", () => {
    expect(world.buildingHeightAt(STARTING_SPOT)).toBe(0);
    for (const place of CAMPUS_PLACES) {
      expect(world.buildingHeightAt(place.dropOff), place.name).toBe(0);
    }
  });

  it("finds the buildings near a spot and none in the middle of nowhere", () => {
    expect(world.footprintsNear(illiniUnion.location, 100).length).toBeGreaterThan(0);
    expect(world.footprintsNear({ lng: -80, lat: 30 }, 100)).toEqual([]);
  });

  it("keeps every landmark and drop-off inside the map, and stops the player at its edge", () => {
    for (const place of CAMPUS_PLACES) {
      expect(world.isOutside(place.location), place.name).toBe(false);
      expect(world.isOutside(place.dropOff), place.name).toBe(false);
    }
    expect(world.isOutside({ lng: info.area.west, lat: info.origin.lat })).toBe(true);
    expect(world.isOutside({ lng: info.origin.lng, lat: info.area.north + 0.01 })).toBe(true);
  });
});

describe("ground photos", () => {
  const tiles = groundTilesOf(world);

  it("cover the whole map in a grid with no gaps", () => {
    expect(tiles).toHaveLength(info.ground.columns * info.ground.rows);
    const [first, second] = tiles;
    expect(second.west).toBeCloseTo(first.west + first.width, 6);
  });
});

describe("walls and roofs", () => {
  it("clad a building the same way every time, and campus buildings in brick or stone", () => {
    expect(claddingOf("campus", 12)).toEqual(claddingOf("campus", 12));
    const campus = Array.from({ length: 40 }, (_, index) => claddingOf("campus", index));
    expect(campus.every(({ surface }) => surface === "brick" || surface === "stone")).toBe(true);
    const homes = new Set(
      Array.from({ length: 40 }, (_, index) => JSON.stringify(claddingOf("home", index))),
    );
    expect(homes.size).toBeGreaterThan(3);
  });

  it("give houses shingles of their own colour, the same on every visit", () => {
    expect(shingleColorOf(5)).toEqual(shingleColorOf(5));
    const colors = new Set(Array.from({ length: 20 }, (_, index) => shingleColorOf(index)));
    expect(colors.size).toBeGreaterThan(2);
  });

  it("measure a roof and tell what is on it, for placing rooftop units", () => {
    const square = [0, 0, 10, 0, 10, 10, 0, 10, 0, 0];
    expect(areaOf(square)).toBe(100);
    expect(areaOf([...square].reverse())).toBe(100);
    expect(isInsideRing(square, 5, 5)).toBe(true);
    expect(isInsideRing(square, 15, 5)).toBe(false);
    // An L shape: the missing corner is outside.
    const ell = [0, 0, 10, 0, 10, 5, 5, 5, 5, 10, 0, 10, 0, 0];
    expect(isInsideRing(ell, 2, 8)).toBe(true);
    expect(isInsideRing(ell, 8, 8)).toBe(false);
  });

  it("know which way round an outline goes, which says which side of a wall is outside", () => {
    // A square, east then north then west then south: anticlockwise seen from above.
    expect(isAnticlockwise([0, 0, 10, 0, 10, 10, 0, 10, 0, 0])).toBe(true);
    expect(isAnticlockwise([0, 0, 0, 10, 10, 10, 10, 0, 0, 0])).toBe(false);
  });
});

describe("the sky photo", () => {
  /** A tiny all-round photo, dim everywhere but one bright pixel. */
  function skyWithSunAt(column: number, row: number, width: number, height: number): Float32Array {
    const pixels = new Float32Array(width * height * 4).fill(0.5);
    pixels.set([5000, 4800, 4500], (row * width + column) * 4);
    return pixels;
  }

  it("finds the sun high up in the photo above the horizon", () => {
    const sun = brightestDirection(skyWithSunAt(3, 1, 8, 8), 8, 8);
    expect(sun.length()).toBeCloseTo(1, 6);
    // The second row of eight is between 45 and 67.5 degrees up.
    expect(sun.y).toBeGreaterThan(Math.sin(Math.PI / 4));
    expect(sun.y).toBeLessThan(Math.sin((3 * Math.PI) / 8));
  });

  it("puts suns in opposite halves of the photo on opposite sides of the sky", () => {
    const one = brightestDirection(skyWithSunAt(1, 3, 8, 8), 8, 8);
    const other = brightestDirection(skyWithSunAt(5, 3, 8, 8), 8, 8);
    expect(one.x).toBeCloseTo(-other.x, 6);
    expect(one.z).toBeCloseTo(-other.z, 6);
  });

  it("dims the sun to the limit without changing its colour, and leaves the sky alone", () => {
    const pixels = skyWithSunAt(0, 0, 2, 1);
    dimTo(pixels, 30);
    expect(pixels[0]).toBeCloseTo(30, 4);
    expect(pixels[2] / pixels[0]).toBeCloseTo(4500 / 5000, 6);
    expect(pixels[4]).toBe(0.5);
  });
});

describe("stripAlong", () => {
  it("lays a strip of the asked width either side of a straight line", () => {
    // A line heading east; its left is north and its right is south.
    expect(stripAlong([0, 0, 10, 0], 4)).toEqual([0, 2, 0, -2, 10, 2, 10, -2]);
  });

  it("moves the whole strip to the right when given an offset", () => {
    const strip = stripAlong([0, 0, 10, 0], 2, 3);
    expect(strip.slice(0, 4)).toEqual([0, -2, 0, -4]);
  });

  it("keeps its width round a right-angle bend", () => {
    // East for ten metres, then north for ten.
    const strip = stripAlong([0, 0, 10, 0, 10, 10], 4);
    const [leftEast, leftNorth, rightEast, rightNorth] = strip.slice(4, 8);
    // The corner is stretched diagonally so both arms stay four metres wide.
    expect(Math.hypot(leftEast - rightEast, leftNorth - rightNorth)).toBeCloseTo(4 * Math.SQRT2, 5);
  });

  it("does not shoot off to infinity at a hairpin", () => {
    const strip = stripAlong([0, 0, 10, 0, 0, 0.001], 4);
    expect(strip.every((value) => Number.isFinite(value) && Math.abs(value) < 30)).toBe(true);
  });
});

describe("dashesAlong", () => {
  it("paints dashes of the right length with gaps between them", () => {
    const dashes = dashesAlong([0, 0, 30, 0], 3, 9);
    expect(dashes).toEqual([
      [0, 0, 3, 0],
      [12, 0, 15, 0],
      [24, 0, 27, 0],
    ]);
  });

  it("carries the spacing on round a corner", () => {
    // Ten metres east then twenty north: the second dash starts twelve metres along.
    const dashes = dashesAlong([0, 0, 10, 0, 10, 20], 3, 9);
    expect(dashes[1]).toEqual([10, 2, 10, 5]);
  });

  it("paints nothing on a line with no length", () => {
    expect(dashesAlong([5, 5, 5, 5], 3, 9)).toEqual([]);
  });
});

describe("steadyRandom", () => {
  it("gives the same tree the same number every time", () => {
    expect(steadyRandom(42, 1)).toBe(steadyRandom(42, 1));
  });

  it("stays from zero up to but not including one, and varies between trees", () => {
    const values = Array.from({ length: 200 }, (_, index) => steadyRandom(index, 1));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(150);
  });
});
