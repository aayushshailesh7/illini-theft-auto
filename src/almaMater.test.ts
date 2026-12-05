import { readFileSync } from "node:fs";
import { Box3, MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { ALMA_MATER, createAlmaMater } from "./almaMater";
import { distanceMeters } from "./geo";
import { movePosition } from "./walk";
import { createWorld, type WorldContents, type WorldInfo } from "./worldData";
import { isInsideRing } from "./worldBuildings";

/** The map as the game ships it. */
function campus() {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(`public/world/${name}.json`, "utf8"));
  const contents = {
    buildings: read("buildings"),
    roads: read("roads"),
    areas: read("areas"),
    trees: read("trees"),
  } as WorldContents;
  return createWorld(read("world") as WorldInfo, contents);
}

const world = campus();
const statue = world.toLocal(ALMA_MATER.location);

/** How far a road passes from the statue, in metres, and which way it runs. */
function nearestRoad(kinds: string[]): {
  meters: number;
  runsNorthSouth: boolean;
  east: number;
  north: number;
} {
  let best = { meters: Infinity, runsNorthSouth: false, east: 0, north: 0 };
  for (const road of world.roads.filter((each) => kinds.includes(each.kind))) {
    for (let index = 0; index + 3 < road.points.length; index += 2) {
      const [ax, ay, bx, by] = road.points.slice(index, index + 4);
      const length = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const along = Math.max(
        0,
        Math.min(1, ((statue.east - ax) * (bx - ax) + (statue.north - ay) * (by - ay)) / length),
      );
      const east = ax + along * (bx - ax) - statue.east;
      const north = ay + along * (by - ay) - statue.north;
      const meters = Math.hypot(east, north);
      if (meters < best.meters) {
        best = { meters, runsNorthSouth: Math.abs(by - ay) > Math.abs(bx - ax), east, north };
      }
    }
  }
  return best;
}

describe("where the Alma Mater stands, checked against the game's own map", () => {
  it("stands in the open, in no building", () => {
    expect(
      world.buildings.some((building) =>
        isInsideRing(building.rings[0], statue.east, statue.north),
      ),
    ).toBe(false);
  });

  it("stands in the middle of her plaza's ring of paths", () => {
    expect(nearestRoad(["path"]).meters).toBeLessThan(6);
  });

  it("is at Green and Wright: Wright Street to the west, Green Street to the north", () => {
    const wright = nearestRoad(["street"]);
    expect(wright.runsNorthSouth).toBe(true);
    expect(wright.east).toBeLessThan(-30);
    expect(wright.meters).toBeLessThan(50);
    const green = nearestRoad(["major"]);
    expect(green.runsNorthSouth).toBe(false);
    expect(green.north).toBeGreaterThan(30);
    expect(green.meters).toBeLessThan(50);
  });

  it("has Altgeld Hall just behind her, to the south", () => {
    const altgeld = world.buildings.find((building) =>
      isInsideRing(building.rings[0], statue.east, statue.north - 60),
    );
    expect(altgeld?.kind).toBe("campus");
    expect(
      world.buildings.some((building) =>
        isInsideRing(building.rings[0], statue.east, statue.north - 30),
      ),
    ).toBe(false);
  });
});

describe("the statue as something solid", () => {
  it("stops a walker at its granite base", () => {
    const outside = movePosition(ALMA_MATER.location, 0, 6, 0);
    expect(distanceMeters(outside, ALMA_MATER.location)).toBeGreaterThan(5);
    const near = world.footprintsNear(ALMA_MATER.location, 5);
    expect(near.length).toBeGreaterThan(0);
    // Just inside the base's north edge is solid; a step beyond it is not.
    const footprintsHere = world.footprintsNear(movePosition(ALMA_MATER.location, 0, 1.5, 0), 0.1);
    expect(footprintsHere.length).toBeGreaterThan(0);
    expect(world.footprintsNear(movePosition(ALMA_MATER.location, 0, 4, 0), 0.1)).toEqual([]);
  });
});

describe("the statue's shape", () => {
  const group = createAlmaMater({
    bronze: new MeshStandardMaterial(),
    granite: new MeshStandardMaterial(),
  });
  const bounds = new Box3().setFromObject(group);

  it("is two meshes, granite and bronze, so it costs two draw calls", () => {
    expect(group.children).toHaveLength(2);
  });

  it("is about as tall as the real one on its base, and fits on its base", () => {
    expect(bounds.max.y).toBeGreaterThan(4.5);
    expect(bounds.max.y).toBeLessThanOrEqual(ALMA_MATER.topMeters);
    expect(bounds.max.x - bounds.min.x).toBeLessThanOrEqual(ALMA_MATER.baseWidth + 0.01);
    expect(bounds.max.z - bounds.min.z).toBeLessThanOrEqual(ALMA_MATER.baseDepth + 0.01);
  });

  it("holds her arms out wider than her chair", () => {
    const bronze = new Box3().setFromObject(group.children[1]);
    expect(bronze.max.x - bronze.min.x).toBeGreaterThan(2.4);
  });
});
