import { describe, expect, it } from "vitest";
import { CAMPUS_PLACES, STARTING_SPOT } from "./places";
import { clockText, nextWeather, WEATHERS } from "./weather";
import { ANYWHERE_ELSE, zoneAt } from "./zones";

const placeById = (id: string) => CAMPUS_PLACES.find((place) => place.id === id)!;

describe("the parts of campus", () => {
  it("names the part of campus the player is in", () => {
    expect(zoneAt(STARTING_SPOT)).toBe("Green Street");
    expect(zoneAt({ lng: -88.2272, lat: 40.1078 })).toBe("Main Quad");
    expect(zoneAt(placeById("siebel-center").location)).toBe("Engineering Quad");
    expect(zoneAt(placeById("memorial-stadium").location)).toBe("Memorial Stadium");
  });

  it("falls back to the town's name outside every part", () => {
    expect(zoneAt({ lng: -88.3, lat: 40.2 })).toBe(ANYWHERE_ELSE);
  });
});

describe("the weather and the clock", () => {
  it("cycles through every kind of weather and back to the first", () => {
    let weather = WEATHERS[0].id;
    const seen = new Set([weather]);
    for (let step = 0; step < WEATHERS.length; step += 1) {
      weather = nextWeather(weather);
      seen.add(weather);
    }
    expect(seen.size).toBe(WEATHERS.length);
    expect(weather).toBe(WEATHERS[0].id);
  });

  it("shows times of day as a clock does", () => {
    expect(clockText(0)).toBe("12:00 AM");
    expect(clockText(14 * 60 + 5)).toBe("2:05 PM");
    expect(clockText(12 * 60)).toBe("12:00 PM");
    expect(clockText(24 * 60 + 30)).toBe("12:30 AM");
  });
});
