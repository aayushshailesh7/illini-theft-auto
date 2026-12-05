import {
  EquirectangularReflectionMapping,
  FloatType,
  LinearSRGBColorSpace,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  type DataTexture,
  type Texture,
} from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

/** The photo-scanned surfaces in public/textures, downloaded by scripts/fetch-textures.mjs. */
export const SURFACE_NAMES = ["brick", "stone", "asphalt", "pavement", "grass", "bark"] as const;
export type SurfaceName = (typeof SURFACE_NAMES)[number];

/** How much real ground or wall one copy of each texture covers, in metres, per Poly Haven. */
const SURFACE_SIZE_METERS: Record<SurfaceName, number> = {
  brick: 1,
  stone: 3,
  asphalt: 3,
  pavement: 2,
  grass: 2,
  bark: 1,
};

/** The three images that make up a surface: its colour, its bumps and how shiny it is. */
export interface Surface {
  color: Texture;
  normal: Texture;
  roughness: Texture;
}

export type Surfaces = Record<SurfaceName, Surface>;

/**
 * Loads every surface. Meshes give them coordinates in metres, so each texture is set to
 * repeat once per its real-world size. `onLoaded` is told each time one more image arrives.
 */
export async function loadSurfaces(
  baseUrl: string,
  sharpestFilter: number,
  onLoaded: () => void,
): Promise<Surfaces> {
  const loader = new TextureLoader();
  const load = async (name: SurfaceName, file: string, isColor: boolean): Promise<Texture> => {
    const texture = await loader.loadAsync(`${baseUrl}textures/${name}/${file}`);
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.setScalar(1 / SURFACE_SIZE_METERS[name]);
    // Keeps a road sharp where it runs away from the camera at a shallow angle.
    texture.anisotropy = sharpestFilter;
    // Only the colour image holds colours; the others hold measurements and must not be
    // adjusted as if they were colours.
    texture.colorSpace = isColor ? SRGBColorSpace : LinearSRGBColorSpace;
    onLoaded();
    return texture;
  };
  const entries = await Promise.all(
    SURFACE_NAMES.map(async (name): Promise<[SurfaceName, Surface]> => {
      const [color, normal, roughness] = await Promise.all([
        load(name, "color.jpg", true),
        load(name, "normal.jpg", false),
        load(name, "roughness.jpg", false),
      ]);
      return [name, { color, normal, roughness }];
    }),
  );
  return Object.fromEntries(entries) as Surfaces;
}

/** How many images `loadSurfaces` waits for, for showing progress. */
export const SURFACE_IMAGE_COUNT = SURFACE_NAMES.length * 3;

/** A material made from a photo-scanned surface, optionally tinted another colour. */
export function surfaceMaterial(surface: Surface, tint = "#ffffff"): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: tint,
    map: surface.color,
    normalMap: surface.normal,
    roughnessMap: surface.roughness,
  });
}

/**
 * Adds a photo-scanned surface's grain, but not its colour, to a material: its light and dark
 * speckles, divided by its average so the material is neither lighter nor darker overall.
 * The material keeps its own colour or colour photo underneath. It must have the surface's
 * normal map, whose coordinates the grain shares.
 */
function addGrain(material: MeshStandardMaterial, surface: Surface, strength: number): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: surface.color };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D grainMap;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        // The smallest version of a texture is a single pixel of its average colour.
        float grainAverage = luminance( textureLod( grainMap, vec2( 0.5 ), 16.0 ).rgb );
        float grain = luminance( texture2D( grainMap, vNormalMapUv ).rgb ) / grainAverage;
        diffuseColor.rgb *= mix( 1.0, grain, ${strength.toFixed(2)} );`,
      );
  };
}

/**
 * A material of one colour with the grain and bumps of a photo-scanned surface: for lawns
 * and leaves, whose photos are a dry brownish green that no tint makes lush.
 */
export function grainMaterial(surface: Surface, color: string): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color,
    normalMap: surface.normal,
    roughnessMap: surface.roughness,
  });
  addGrain(material, surface, 1);
  return material;
}

/**
 * In the sky photo the sun is thousands of times brighter than the sky. Everything is dimmed
 * to no more than this, so that the photo lights the scene as the sky does, softly from all
 * round, and the sun's own light comes from a separate light that can cast shadows.
 */
const BRIGHTEST_SKY = 30;

/** The photographed sky, and where its sun is. */
export interface Sky {
  /** Both the backdrop and the soft light that fills in the shadows. */
  photo: DataTexture;
  /** Towards the sun, as a unit vector in the photo's own terms. */
  sunDirection: Vector3;
}

export async function loadSky(baseUrl: string): Promise<Sky> {
  const photo = await new HDRLoader()
    .setDataType(FloatType)
    .loadAsync(`${baseUrl}textures/sky.hdr`);
  photo.mapping = EquirectangularReflectionMapping;
  const { data, width, height } = photo.image as {
    data: Float32Array;
    width: number;
    height: number;
  };
  const sunDirection = brightestDirection(data, width, height);
  dimTo(data, BRIGHTEST_SKY);
  return { photo, sunDirection };
}

/** Dims any pixel brighter than a limit to that limit, keeping its colour. */
export function dimTo(pixels: Float32Array, limit: number): void {
  for (let index = 0; index + 2 < pixels.length; index += 4) {
    const brightest = Math.max(pixels[index], pixels[index + 1], pixels[index + 2]);
    if (brightest > limit) {
      const scale = limit / brightest;
      pixels[index] *= scale;
      pixels[index + 1] *= scale;
      pixels[index + 2] *= scale;
    }
  }
}

/**
 * The direction of the brightest point in a sky photo, which is the sun, as a unit vector
 * with y up, in the same terms three.js uses to look up an all-round photo: across the photo
 * is the compass, and down it is from straight up to straight down.
 */
export function brightestDirection(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
): Vector3 {
  let brightest = -1;
  let brightestIndex = 0;
  // Each pixel is red, green, blue and one unused value.
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const brightness = pixels[pixel * 4] + pixels[pixel * 4 + 1] + pixels[pixel * 4 + 2];
    if (brightness > brightest) {
      brightest = brightness;
      brightestIndex = pixel;
    }
  }
  const across = ((brightestIndex % width) + 0.5) / width;
  const down = (Math.floor(brightestIndex / width) + 0.5) / height;
  const latitude = Math.PI / 2 - down * Math.PI;
  const longitude = across * 2 * Math.PI - Math.PI;
  return new Vector3(
    Math.cos(latitude) * Math.cos(longitude),
    Math.sin(latitude),
    Math.cos(latitude) * Math.sin(longitude),
  );
}
