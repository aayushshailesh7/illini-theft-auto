import { describe, expect, it } from "vitest";
import { distanceMeters } from "./geo";
import {
  ARRIVAL_RADIUS_METERS,
  deliveryStatus,
  formatClock,
  GRAINGER_DASH,
  pickDestination,
  timeLimitSeconds,
} from "./missions";
import { CAMPUS_PLACES, STARTING_SPOT } from "./places";

describe("timeLimitSeconds", () => {
  it("gives a head start even for the shortest trip", () => {
    expect(timeLimitSeconds(0)).toBe(20);
  });

  it("gives more time for a longer trip", () => {
    expect(timeLimitSeconds(1500)).toBeGreaterThan(timeLimitSeconds(500));
  });

  it("is beatable at the car's speed but not at a crawl", () => {
    const seconds = timeLimitSeconds(1000);
    // At the 22 m/s top speed, 1.4 km of streets takes just over a minute.
    expect(seconds).toBeGreaterThan(1400 / 22);
    // At 5 m/s (about 11 mph) it would take 280 seconds.
    expect(seconds).toBeLessThan(1400 / 5);
  });
});

describe("pickDestination", () => {
  const first = () => 0;
  const last = () => 0.999999;

  it("picks a place that is a real drive away", () => {
    for (const random of [first, last, () => 0.5]) {
      const destination = pickDestination(STARTING_SPOT, CAMPUS_PLACES, null, random);
      expect(destination).not.toBeNull();
      expect(distanceMeters(STARTING_SPOT, destination!.dropOff)).toBeGreaterThanOrEqual(350);
    }
  });

  it("never sends the player straight back to the place they just delivered to", () => {
    const destination = pickDestination(STARTING_SPOT, CAMPUS_PLACES, null, first)!;
    const next = pickDestination(STARTING_SPOT, CAMPUS_PLACES, destination.id, first);
    expect(next).not.toBeNull();
    expect(next!.id).not.toBe(destination.id);
  });

  it("does not pick somewhere the player is already next to", () => {
    const illiniUnion = CAMPUS_PLACES.find((place) => place.id === "illini-union")!;
    for (const random of [first, last, () => 0.3, () => 0.7]) {
      const destination = pickDestination(illiniUnion.dropOff, CAMPUS_PLACES, null, random);
      expect(destination!.id).not.toBe("illini-union");
    }
  });

  it("returns null when there is nowhere to go", () => {
    expect(pickDestination(STARTING_SPOT, [], null, first)).toBeNull();
    const [onlyPlace] = CAMPUS_PLACES;
    expect(pickDestination(STARTING_SPOT, [onlyPlace], onlyPlace.id, first)).toBeNull();
  });

  it("copes with a random number at the very top of its range", () => {
    expect(pickDestination(STARTING_SPOT, CAMPUS_PLACES, null, () => 1)).not.toBeNull();
  });
});

describe("deliveryStatus", () => {
  it("is underway while there is still distance and time", () => {
    expect(deliveryStatus(200, 30)).toBe("underway");
  });

  it("is delivered inside the arrival circle, including right on its edge", () => {
    expect(deliveryStatus(ARRIVAL_RADIUS_METERS, 30)).toBe("delivered");
    expect(deliveryStatus(3, 30)).toBe("delivered");
  });

  it("runs out of time when the clock reaches zero short of the drop-off", () => {
    expect(deliveryStatus(200, 0)).toBe("outOfTime");
    expect(deliveryStatus(ARRIVAL_RADIUS_METERS + 1, -2)).toBe("outOfTime");
  });

  it("counts an arrival on the last tick of the clock", () => {
    expect(deliveryStatus(5, 0)).toBe("delivered");
  });
});

describe("formatClock", () => {
  it("writes minutes and two-digit seconds", () => {
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(600)).toBe("10:00");
    expect(formatClock(9)).toBe("0:09");
  });

  it("rounds up, so the clock only shows 0:00 when time is really up", () => {
    expect(formatClock(0.2)).toBe("0:01");
    expect(formatClock(0)).toBe("0:00");
  });

  it("never shows a negative time", () => {
    expect(formatClock(-3)).toBe("0:00");
  });
});

describe("drop-off points", () => {
  it("are on a street near their landmark, not in the middle of the building", () => {
    for (const place of CAMPUS_PLACES) {
      const metersFromBuilding = distanceMeters(place.location, place.dropOff);
      expect(metersFromBuilding, place.name).toBeGreaterThan(15);
      expect(metersFromBuilding, place.name).toBeLessThan(300);
      expect(place.street, place.name).not.toBe("");
    }
  });
});

describe("GRAINGER_DASH", () => {
  const from = CAMPUS_PLACES.find((place) => place.id === GRAINGER_DASH.fromPlaceId);
  const to = CAMPUS_PLACES.find((place) => place.id === GRAINGER_DASH.toPlaceId);

  it("runs between two real campus places", () => {
    expect(from?.name).toBe("Illini Union");
    expect(to?.name).toBe("Grainger Engineering Library");
  });

  it("does not count as arrived at the start", () => {
    if (!from || !to) {
      throw new Error("missing place");
    }
    expect(
      deliveryStatus(distanceMeters(from.dropOff, to.dropOff), GRAINGER_DASH.timeLimitSeconds),
    ).toBe("underway");
  });

  it("gives more time than an ordinary delivery over the same distance, but not a crawl", () => {
    if (!from || !to) {
      throw new Error("missing place");
    }
    const straightLine = distanceMeters(from.dropOff, to.dropOff);
    expect(GRAINGER_DASH.timeLimitSeconds).toBeGreaterThan(timeLimitSeconds(straightLine));
    // About 600 m of streets at 5 m/s (11 mph) would take 120 s.
    expect(GRAINGER_DASH.timeLimitSeconds).toBeLessThan(120);
  });
});
