import { TUNABLES } from "./tunables";
import type { Weather } from "./weather";

/**
 * Everything about how a kind of weather looks, as numbers that can be blended from one
 * weather to the next so a change of weather comes on smoothly instead of all at once.
 * Colours are [red, green, blue] from 0 to 1.
 */
export interface WeatherLook {
  sunColor: [number, number, number];
  sunIntensity: number;
  /** Warm light bounced off sunny ground onto shaded walls. */
  bounce: number;
  /**
   * Light from all round that the sky photo lacks: the sky's colour from above and the lit
   * street's from below, which is what really lights a wall in shade.
   */
  groundLight: number;
  /** How strong the beams of sunlight past buildings and through trees are. */
  sunShafts: number;
  /** How thick the fog lying low over the streets is at the ground. */
  groundFog: number;
  /** How strongly the photographed sky lights the scene. */
  skyLight: number;
  /** How bright the picture is, as a camera's exposure, for ACES tone mapping. */
  exposure: number;
  /** How much of the sky is the photo (1) rather than a plain colour (0), and that colour. */
  skyPhoto: number;
  skyColor: [number, number, number];
  hazeColor: [number, number, number];
  hazeDensity: number;
  /** From 0 (dry) to 1 (soaked): how dark, glossy and reflective hard ground is. */
  wetness: number;
  /** How much of the hard ground is standing water, from 0 (none) to 1 (as much as can be). */
  puddles: number;
  /** How much snow lies on roofs and ground, from 0 to 1. */
  snowCover: number;
  /** How hard it is raining, and snowing, from 0 to 1. */
  rain: number;
  snowfall: number;
  /** How dark it is, from 0 (day) to 1 (night): street lights, lit windows and neon. */
  night: number;
  /** How much of a clear night sky shows, from 0 to 1: stars, the Milky Way and the moon. */
  stars: number;
  /** How strong the glow round bright lights is. */
  glow: number;
  /** Colour grading: a tint over everything, how colourful, and how contrasty. */
  gradeTint: [number, number, number];
  saturation: number;
  contrast: number;
  /** Trees lose their leaves in winter, from 0 (in leaf) to 1 (bare). */
  bareTrees: number;
}

/** The looks, from photos of campus in each kind of weather. */
export const LOOKS: Record<Weather, WeatherLook> = {
  sunny: {
    sunColor: [1, 0.95, 0.88],
    sunIntensity: 2.6,
    bounce: 0.45,
    groundLight: 0.75,
    sunShafts: 1,
    groundFog: 0.003,
    skyLight: 0.8,
    exposure: 0.68,
    skyPhoto: 1,
    skyColor: [0.55, 0.68, 0.85],
    hazeColor: [0.77, 0.81, 0.86],
    hazeDensity: 0.00028,
    ...TUNABLES.wetness.sunny,
    snowCover: 0,
    rain: 0,
    snowfall: 0,
    night: 0,
    stars: 0,
    glow: 0,
    gradeTint: [1.02, 1, 0.97],
    saturation: 1.08,
    contrast: 1.04,
    bareTrees: 0,
  },
  rainy: {
    sunColor: [0.78, 0.82, 0.88],
    sunIntensity: 0.55,
    bounce: 0.1,
    groundLight: 0.35,
    sunShafts: 0,
    groundFog: 0.022,
    skyLight: 0.45,
    exposure: 0.72,
    skyPhoto: 0,
    skyColor: [0.42, 0.45, 0.5],
    hazeColor: [0.5, 0.53, 0.58],
    hazeDensity: 0.0024,
    ...TUNABLES.wetness.rainy,
    snowCover: 0,
    rain: 1,
    snowfall: 0,
    night: 0.35,
    stars: 0,
    glow: 0.15,
    gradeTint: [0.95, 0.98, 1.04],
    saturation: 0.78,
    contrast: 1.02,
    bareTrees: 0,
  },
  winter: {
    // A low, warm winter sun, so sunlit snow is warm and the shade, lit by the sky, blue.
    sunColor: [1, 0.94, 0.84],
    sunIntensity: 1.3,
    bounce: 0.35,
    groundLight: 0.8,
    sunShafts: 0.8,
    groundFog: 0.012,
    skyLight: 0.75,
    exposure: 0.68,
    skyPhoto: 0.25,
    skyColor: [0.78, 0.83, 0.9],
    hazeColor: [0.84, 0.88, 0.93],
    hazeDensity: 0.0017,
    ...TUNABLES.wetness.winter,
    snowCover: 1,
    rain: 0,
    snowfall: 1,
    night: 0,
    stars: 0,
    glow: 0,
    gradeTint: [0.95, 0.98, 1.05],
    saturation: 0.82,
    contrast: 1.05,
    bareTrees: 1,
  },
  neon: {
    sunColor: [0.49, 0.55, 1],
    sunIntensity: TUNABLES.night.moonlight,
    bounce: 0,
    groundLight: 0.04,
    sunShafts: 0,
    groundFog: 0.01,
    skyLight: TUNABLES.night.skyFill,
    exposure: TUNABLES.night.exposure,
    skyPhoto: 0,
    skyColor: [0.012, 0.007, 0.03],
    hazeColor: [0.11, 0.06, 0.21],
    hazeDensity: 0.0032,
    ...TUNABLES.wetness.neon,
    snowCover: 0,
    rain: 0,
    snowfall: 0,
    night: 1,
    stars: 1,
    glow: 0.4,
    gradeTint: [1.04, 0.97, 1.06],
    saturation: 1.15,
    contrast: 1.08,
    bareTrees: 0,
  },
};

/** How quickly a change of weather comes on: most of the way in about two and a half seconds. */
const BLEND_PER_SECOND = 1.2;

/** A look part of the way from one to another: 0 is all `from`, 1 is all `to`. */
export function blendLooks(from: WeatherLook, to: WeatherLook, share: number): WeatherLook {
  const blended = { ...from } as Record<string, number | number[]>;
  for (const key of Object.keys(to) as (keyof WeatherLook)[]) {
    const start = from[key];
    const end = to[key];
    blended[key] =
      Array.isArray(start) && Array.isArray(end)
        ? start.map((value, index) => value + (end[index] - value) * share)
        : (start as number) + ((end as number) - (start as number)) * share;
  }
  return blended as unknown as WeatherLook;
}

/** The look a moment later, moving smoothly towards the weather being changed to. */
export function nextLook(current: WeatherLook, target: WeatherLook, seconds: number): WeatherLook {
  return blendLooks(current, target, 1 - Math.exp(-BLEND_PER_SECOND * seconds));
}
