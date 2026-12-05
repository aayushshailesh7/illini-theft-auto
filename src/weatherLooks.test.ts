import { describe, expect, it } from "vitest";
import { WEATHERS } from "./weather";
import { blendLooks, LOOKS, nextLook } from "./weatherLooks";

describe("weather looks", () => {
  it("have a look for every kind of weather", () => {
    for (const weather of WEATHERS) {
      expect(LOOKS[weather.id], weather.name).toBeDefined();
    }
  });

  it("set rain, snow and night only where they belong", () => {
    expect(LOOKS.rainy.rain).toBe(1);
    expect(LOOKS.winter.snowfall).toBe(1);
    expect(LOOKS.winter.snowCover).toBe(1);
    expect(LOOKS.neon.night).toBe(1);
    expect(LOOKS.neon.stars).toBe(1);
    expect(LOOKS.rainy.stars + LOOKS.winter.stars).toBe(0);
    expect(LOOKS.sunny.rain + LOOKS.sunny.snowfall + LOOKS.sunny.night).toBe(0);
  });

  it("blend halfway between two looks, colours included", () => {
    const half = blendLooks(LOOKS.sunny, LOOKS.neon, 0.5);
    expect(half.night).toBeCloseTo(0.5, 6);
    expect(half.sunIntensity).toBeCloseTo(
      (LOOKS.sunny.sunIntensity + LOOKS.neon.sunIntensity) / 2,
      6,
    );
    expect(half.skyColor[2]).toBeCloseTo((LOOKS.sunny.skyColor[2] + LOOKS.neon.skyColor[2]) / 2, 6);
  });

  it("change smoothly over a couple of seconds, not all at once", () => {
    let look = LOOKS.sunny;
    look = nextLook(look, LOOKS.rainy, 1 / 60);
    expect(look.rain).toBeGreaterThan(0);
    expect(look.rain).toBeLessThan(0.1);
    for (let frame = 0; frame < 60 * 6; frame += 1) {
      look = nextLook(look, LOOKS.rainy, 1 / 60);
    }
    expect(look.rain).toBeGreaterThan(0.99);
  });
});
