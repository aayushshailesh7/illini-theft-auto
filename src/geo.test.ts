import { describe, expect, it } from "vitest";
import { distanceMeters, isPointInPolygon, minutesToWalk } from "./geo";
import { CAMPUS_PLACES, STARTING_SPOT } from "./places";

const square = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
  [0, 0],
];
const courtyard = [
  [4, 4],
  [6, 4],
  [6, 6],
  [4, 6],
  [4, 4],
];

describe("isPointInPolygon", () => {
  it("finds a point inside the footprint", () => {
    expect(isPointInPolygon({ lng: 2, lat: 2 }, [square])).toBe(true);
  });

  it("rejects a point outside the footprint", () => {
    expect(isPointInPolygon({ lng: 12, lat: 2 }, [square])).toBe(false);
  });

  it("rejects a point in a courtyard hole", () => {
    expect(isPointInPolygon({ lng: 5, lat: 5 }, [square, courtyard])).toBe(false);
  });

  it("rejects everything for a polygon with no rings", () => {
    expect(isPointInPolygon({ lng: 5, lat: 5 }, [])).toBe(false);
  });
});

describe("walking estimates", () => {
  it("measures a known campus distance", () => {
    // Green St from Fourth to Sixth is two blocks, a little under 300 m.
    const fourthAndGreen = { lng: -88.2338, lat: 40.1103 };
    const sixthAndGreen = { lng: -88.2304, lat: 40.1103 };
    const meters = distanceMeters(fourthAndGreen, sixthAndGreen);
    expect(meters).toBeGreaterThan(250);
    expect(meters).toBeLessThan(330);
  });

  it("never reports a zero minute walk", () => {
    expect(minutesToWalk(0)).toBe(1);
  });
});

describe("campus places", () => {
  it("have unique ids", () => {
    const ids = CAMPUS_PLACES.map((place) => place.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("are all within a couple of kilometres of where the game starts", () => {
    for (const place of CAMPUS_PLACES) {
      expect(distanceMeters(STARTING_SPOT, place.location), place.name).toBeLessThan(2500);
    }
  });
});
