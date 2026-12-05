import { describe, expect, it } from "vitest";
import { bearingBetween, distanceMeters, minutesToWalk, type LngLat } from "./geo";
import { CAMPUS_PLACES } from "./places";
import {
  circleAround,
  findNearbyPlace,
  findOpenSpot,
  isBlockedByBuildings,
  isFootprintNear,
  isInsideAnyFootprint,
  isStoppedByParkedCar,
  isWalledAbove,
  movePosition,
  relativeDirection,
  stepWithCollisions,
  toFootprints,
} from "./walk";

const greenAndFifth: LngLat = { lng: -88.232, lat: 40.1103 };
const illiniUnion = CAMPUS_PLACES.find((place) => place.id === "illini-union")!;

/** A square building about 40 m across whose south-west corner is 20 m north-east of the start. */
function buildingNorthEastOf(start: LngLat) {
  const southWest = movePosition(start, 45, Math.hypot(20, 20), 0);
  const northEast = movePosition(southWest, 45, Math.hypot(40, 40), 0);
  return toFootprints({
    type: "Polygon",
    coordinates: [
      [
        [southWest.lng, southWest.lat],
        [northEast.lng, southWest.lat],
        [northEast.lng, northEast.lat],
        [southWest.lng, northEast.lat],
        [southWest.lng, southWest.lat],
      ],
    ],
  });
}

describe("movePosition", () => {
  it("walks the asked distance in the direction faced", () => {
    for (const heading of [0, 90, 180, 270, 33]) {
      const moved = movePosition(greenAndFifth, heading, 100, 0);
      expect(distanceMeters(greenAndFifth, moved), `heading ${heading}`).toBeCloseTo(100, 0);
      expect(bearingBetween(greenAndFifth, moved), `heading ${heading}`).toBeCloseTo(heading, 0);
    }
  });

  it("steps right at a right angle to the direction faced", () => {
    const moved = movePosition(greenAndFifth, 0, 0, 50);
    expect(bearingBetween(greenAndFifth, moved)).toBeCloseTo(90, 0);
    expect(distanceMeters(greenAndFifth, moved)).toBeCloseTo(50, 0);
  });

  it("stays put for a step of no length", () => {
    expect(movePosition(greenAndFifth, 123, 0, 0)).toEqual(greenAndFifth);
  });
});

describe("circleAround", () => {
  const ring = circleAround(greenAndFifth, 5, 16);

  it("is a closed ring with every point the same distance from the centre", () => {
    expect(ring).toHaveLength(17);
    expect(ring[16]).toEqual(ring[0]);
    for (const [lng, lat] of ring) {
      expect(distanceMeters(greenAndFifth, { lng, lat })).toBeCloseTo(5, 1);
    }
  });
});

describe("footprints", () => {
  const footprints = buildingNorthEastOf(greenAndFifth);
  const insideBuilding = movePosition(greenAndFifth, 45, Math.hypot(40, 40), 0);

  it("tell inside from outside", () => {
    expect(isInsideAnyFootprint(insideBuilding, footprints)).toBe(true);
    expect(isInsideAnyFootprint(greenAndFifth, footprints)).toBe(false);
    expect(isInsideAnyFootprint(insideBuilding, [])).toBe(false);
  });

  it("split a merged shape into one footprint per building", () => {
    const [first] = footprints;
    const merged = { type: "MultiPolygon", coordinates: [first.rings, first.rings] };
    expect(toFootprints(merged)).toHaveLength(2);
    expect(toFootprints({ type: "Point", coordinates: [0, 0] })).toEqual([]);
  });

  it("block a point just outside a wall but not one further away", () => {
    const oneMeterFromWall = movePosition(insideBuilding, 180, 21, 0);
    const tenMetersFromWall = movePosition(insideBuilding, 180, 30, 0);
    expect(isInsideAnyFootprint(oneMeterFromWall, footprints)).toBe(false);
    expect(isBlockedByBuildings(oneMeterFromWall, footprints, 2)).toBe(true);
    expect(isBlockedByBuildings(tenMetersFromWall, footprints, 2)).toBe(false);
  });

  it("know which buildings are close enough to matter", () => {
    const [footprint] = footprints;
    expect(isFootprintNear(footprint, greenAndFifth, 50)).toBe(true);
    expect(isFootprintNear(footprint, movePosition(greenAndFifth, 225, 500, 0), 50)).toBe(false);
  });
});

describe("stepWithCollisions", () => {
  const footprints = buildingNorthEastOf(greenAndFifth);
  const isBlocked = (point: LngLat) => isInsideAnyFootprint(point, footprints);
  /** Standing 5 m south of the building's south wall, level with the middle of it. */
  const southOfWall = movePosition(movePosition(greenAndFifth, 90, 40, 0), 0, 15, 0);

  it("takes a clear step in full", () => {
    const stepped = stepWithCollisions(southOfWall, 180, 3, 0, isBlocked);
    expect(distanceMeters(southOfWall, stepped)).toBeCloseTo(3, 1);
  });

  it("stops at a wall when walking straight into it", () => {
    expect(stepWithCollisions(southOfWall, 0, 8, 0, isBlocked)).toEqual(southOfWall);
  });

  it("slides along a wall when walking into it at an angle", () => {
    const stepped = stepWithCollisions(southOfWall, 45, 10, 0, isBlocked);
    expect(stepped.lat).toBe(southOfWall.lat);
    expect(stepped.lng).toBeGreaterThan(southOfWall.lng);
    expect(isBlocked(stepped)).toBe(false);
  });

  it("lets someone who is already inside a building walk out", () => {
    const inside = movePosition(greenAndFifth, 45, Math.hypot(40, 40), 0);
    const stepped = stepWithCollisions(inside, 180, 5, 0, isBlocked);
    expect(distanceMeters(inside, stepped)).toBeCloseTo(5, 1);
  });
});

describe("findOpenSpot", () => {
  const footprints = buildingNorthEastOf(greenAndFifth);
  const isBlocked = (point: LngLat) => isBlockedByBuildings(point, footprints, 2);
  const insideBuilding = movePosition(greenAndFifth, 45, Math.hypot(40, 40), 0);

  it("keeps a starting point that is already in the open", () => {
    expect(findOpenSpot(greenAndFifth, 180, 20, isBlocked)).toEqual(greenAndFifth);
  });

  it("moves a starting point inside a building out onto open ground, standing back", () => {
    const spot = findOpenSpot(insideBuilding, 180, 20, isBlocked);
    expect(isBlocked(spot)).toBe(false);
    // 20 m to the wall, a few metres of clearance, then about 20 m of standing back.
    expect(distanceMeters(insideBuilding, spot)).toBeGreaterThan(35);
    expect(distanceMeters(insideBuilding, spot)).toBeLessThan(60);
  });

  it("does not mistake a small courtyard for the street", () => {
    // A 60 m square building with a 20 m square courtyard in the middle.
    const pointAt = (east: number, north: number): LngLat =>
      movePosition(movePosition(greenAndFifth, 90, east, 0), 0, north, 0);
    const corner = (east: number, north: number) => {
      const point = pointAt(east, north);
      return [point.lng, point.lat];
    };
    const square = (low: number, high: number) => [
      corner(low, low),
      corner(high, low),
      corner(high, high),
      corner(low, high),
      corner(low, low),
    ];
    const courtyardBuilding = toFootprints({
      type: "Polygon",
      coordinates: [square(0, 60), square(20, 40)],
    });
    const blocked = (point: LngLat) => isBlockedByBuildings(point, courtyardBuilding, 2);
    const insideWing = pointAt(30, 50);
    const courtyardMiddle = pointAt(30, 30);
    expect(blocked(insideWing)).toBe(true);
    expect(blocked(courtyardMiddle)).toBe(false);

    // Heading 180 points from the wing straight into the courtyard.
    const spot = findOpenSpot(insideWing, 180, 20, blocked);
    expect(blocked(spot)).toBe(false);
    expect(distanceMeters(spot, courtyardMiddle)).toBeGreaterThan(30);
  });

  it("settles for less room when a full stand-back is not possible", () => {
    // Open ground is only a 12 m gap between the building and a long wall to its south.
    const gapBlocked = (point: LngLat) => {
      const metersNorth = (point.lat - insideBuilding.lat) * 111_320;
      return metersNorth > -20 || metersNorth < -32;
    };
    const spot = findOpenSpot(insideBuilding, 180, 20, gapBlocked);
    expect(gapBlocked(spot)).toBe(false);
  });

  it("gives up and stays put when there is nowhere open to stand", () => {
    expect(findOpenSpot(insideBuilding, 180, 20, () => true)).toEqual(insideBuilding);
  });
});

describe("what is nearby", () => {
  it("describes direction relative to the way you face", () => {
    expect(relativeDirection(0, 10)).toBe("ahead");
    expect(relativeDirection(350, 20)).toBe("ahead");
    expect(relativeDirection(0, 90)).toBe("to your right");
    expect(relativeDirection(90, 0)).toBe("to your left");
    expect(relativeDirection(0, 180)).toBe("behind you");
    expect(relativeDirection(270, 80)).toBe("behind you");
  });

  it("finds the closest landmark and says where it is", () => {
    const fiftyMetersSouth = movePosition(illiniUnion.location, 180, 50, 0);
    const nearby = findNearbyPlace(fiftyMetersSouth, 0, CAMPUS_PLACES, 150);
    expect(nearby?.place.id).toBe("illini-union");
    expect(nearby?.distanceMeters).toBeCloseTo(50, 0);
    expect(nearby?.direction).toBe("ahead");
  });

  it("finds the closest landmark at any distance when there is no range limit", () => {
    const farAway = movePosition(illiniUnion.location, 0, 9000, 0);
    const nearby = findNearbyPlace(farAway, 0, CAMPUS_PLACES, Infinity);
    expect(nearby).not.toBeNull();
    expect(nearby?.direction).toBe("behind you");
  });

  it("finds nothing when no landmark is in range", () => {
    const farAway = movePosition(illiniUnion.location, 0, 9000, 0);
    expect(findNearbyPlace(farAway, 0, CAMPUS_PLACES, 150)).toBeNull();
    expect(findNearbyPlace(illiniUnion.location, 0, [], 150)).toBeNull();
  });
});

describe("real-life walking time", () => {
  it("rounds up to whole minutes and never says zero", () => {
    expect(minutesToWalk(0)).toBe(1);
    expect(minutesToWalk(80)).toBe(1);
    expect(minutesToWalk(81)).toBe(2);
    expect(minutesToWalk(800)).toBe(10);
  });
});

describe("isStoppedByParkedCar", () => {
  const parked = { position: greenAndFifth, heading: 0 };
  /** Drives straight on from a way back, and returns how far it gets past the parked car. */
  function driveAt(heading: number, rightOfMiddle: number, metersPerStep: number): number {
    let spot = movePosition(
      movePosition(greenAndFifth, heading, -30, 0),
      heading,
      0,
      rightOfMiddle,
    );
    for (let step = 0; step < 60 / metersPerStep; step += 1) {
      const next = movePosition(spot, heading, metersPerStep, 0);
      if (isStoppedByParkedCar(spot, next, heading, [parked])) {
        break;
      }
      spot = next;
    }
    return distanceMeters(spot, movePosition(greenAndFifth, heading, -30, rightOfMiddle)) - 30;
  }

  it("stops a car head-on at the parked car's bumper, not halfway into it", () => {
    const pastTheMiddle = driveAt(0, 0, 0.5);
    expect(pastTheMiddle).toBeLessThan(-4);
    expect(pastTheMiddle).toBeGreaterThan(-6.5);
  });

  it("stops a car coming at any angle, even in big steps at a low frame rate", () => {
    for (const heading of [15, 35, 60, 90, 135]) {
      expect(driveAt(heading, 0, 0.75)).toBeLessThan(0);
      expect(driveAt(heading, 0, 4.5)).toBeLessThan(0);
    }
  });

  it("lets a car pass alongside with room to spare", () => {
    expect(driveAt(0, 2.5, 0.5)).toBeGreaterThan(20);
  });

  it("lets a car already touching one back away, but not carry on through", () => {
    const touching = movePosition(greenAndFifth, 0, -3, 0);
    const away = movePosition(touching, 0, -0.5, 0);
    const further = movePosition(touching, 0, 0.5, 0);
    expect(isStoppedByParkedCar(touching, away, 0, [parked])).toBe(false);
    expect(isStoppedByParkedCar(touching, further, 0, [parked])).toBe(true);
  });
});

describe("isWalledAbove", () => {
  const footprints = buildingNorthEastOf(greenAndFifth);
  const middleOfRoof = movePosition(greenAndFifth, 45, Math.hypot(40, 40), 0);
  // The building is 20 m tall, with a 21 m skylight in the middle and a 30 m tower beside it.
  const surfaceHeightAt = (point: LngLat): number => {
    if (!isInsideAnyFootprint(point, footprints)) {
      return 0;
    }
    const meters = distanceMeters(point, middleOfRoof);
    return meters < 3 ? 21 : bearingBetween(middleOfRoof, point) < 90 && meters > 12 ? 30 : 20;
  };

  it("lets a walker cross the roof and step over a low skylight", () => {
    expect(isWalledAbove(middleOfRoof, 20, surfaceHeightAt, 1.2)).toBe(false);
    expect(isWalledAbove(movePosition(middleOfRoof, 180, 8, 0), 20, surfaceHeightAt, 1.2)).toBe(
      false,
    );
  });

  it("lets a walker step off the edge of the roof, to fall", () => {
    const pastTheEdge = movePosition(middleOfRoof, 225, 30, 0);
    expect(isWalledAbove(pastTheEdge, 20, surfaceHeightAt, 1.2)).toBe(false);
  });

  it("stops a walker at the wall of a taller tower", () => {
    const atTheTower = movePosition(middleOfRoof, 45, 14, 0);
    expect(isWalledAbove(atTheTower, 20, surfaceHeightAt, 1.2)).toBe(true);
  });
});
