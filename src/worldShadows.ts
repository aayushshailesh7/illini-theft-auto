import {
  Material,
  Mesh,
  MeshLambertMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  type Vector3,
} from "three";
import { CSM } from "three/addons/csm/CSM.js";
import type { Quality } from "./pauseMenu";

/**
 * Small things (furniture, people, trees, cars, building details) are on this layer. They cast
 * shadows only into the stretch nearest the camera: further away their shadows would be a
 * pixel or two, and drawing them again for every stretch cost most of the frame rate.
 */
export const DETAIL_LAYER = 1;

/** Shadows reach this far from the camera; beyond, they would be too small to see. */
const SHADOW_REACH_METERS = 700;
/** The view is split into this many stretches, each with its own shadow map. */
const CASCADES = 3;
/** Each stretch's shadow map, in pixels on a side, by quality. Low has no shadows. */
const SHADOW_MAP_PIXELS: Record<Quality, number> = { low: 512, medium: 1024, high: 2048 };
/**
 * How often each stretch's shadow map is drawn again, in frames: the nearest every frame, the
 * further ones less often, since far shadows barely move as the player does. Each stretch's
 * map keeps the matrix it was drawn with, so a skipped frame shows its last shadows exactly.
 */
const CASCADE_EVERY_FRAMES = [1, 2, 4];
/**
 * Under faint light, as from the moon, shadows are barely there, so every stretch is drawn
 * this many times less often again.
 */
const FAINT_LIGHT_BELOW = 0.9;
const FAINT_LIGHT_EVERY = 2;
/** How soft the edge of a shadow is, in shadow pixels. */
const SHADOW_SOFTNESS = 2.5;

export interface Sunlight {
  setColor(red: number, green: number, blue: number): void;
  setIntensity(intensity: number): void;
  /** Moves the shadow stretches to follow the camera. Call once a frame. */
  update(): void;
  /** Recalculates the stretches after the camera's field of view or shape changed. */
  cameraChanged(): void;
  setQuality(quality: Quality): void;
  /** Gets every lit material under a part of the scene ready for the stretched shadows. */
  prepare(root: Object3D): void;
  /** Puts everything under a part of the scene on the detail layer. */
  markAsDetail(root: Object3D): void;
}

/**
 * The sun, with cascaded shadow maps: the view is split into stretches by distance, near to
 * far, each with its own shadow map, so shadows are sharp right by the player and still
 * there far down the street. Every lit material must be told about the stretches, or it
 * would be lit once by each of them; `prepare` does that.
 */
export function createSunlight(
  scene: Scene,
  camera: PerspectiveCamera,
  towardsSun: Vector3,
): Sunlight {
  const cascades = new CSM({
    camera,
    parent: scene,
    cascades: CASCADES,
    maxFar: SHADOW_REACH_METERS,
    mode: "practical",
    shadowMapSize: SHADOW_MAP_PIXELS.medium,
    shadowBias: -0.0002,
    // The way the light travels: from the sun down to the ground.
    lightDirection: towardsSun.clone().negate().normalize(),
    lightIntensity: 1,
    lightNear: 1,
    lightFar: 3000,
    lightMargin: 400,
  });
  // The cascades' option to fade one stretch into the next leaves everything in shadow with
  // this version of three.js, so each stretch simply hands over to the next.
  cascades.fade = false;
  for (const light of cascades.lights) {
    light.shadow.normalBias = 0.3;
    light.shadow.radius = SHADOW_SOFTNESS;
  }
  cascades.lights[0].shadow.camera.layers.enable(DETAIL_LAYER);
  camera.layers.enable(DETAIL_LAYER);
  let intensity = 1;
  let hasShadows = true;
  let frame = 0;
  let isFaint = false;
  cascades.lights.forEach((light) => {
    light.shadow.autoUpdate = false;
    light.shadow.needsUpdate = true;
  });

  /** Without shadows the stretches are not told apart, so only one of them may give light. */
  function applyIntensity(): void {
    cascades.lights.forEach((light, index) => {
      light.intensity = hasShadows || index === 0 ? intensity : 0;
    });
  }

  function prepareMaterial(material: Material): void {
    const isLit =
      material instanceof MeshStandardMaterial ||
      material instanceof MeshLambertMaterial ||
      material instanceof MeshPhongMaterial;
    if (!isLit || material.userData.hasCascades) {
      return;
    }
    material.userData.hasCascades = true;
    // The cascades' own set-up replaces the material's shader changes; keep both.
    const previous = material.onBeforeCompile;
    const previousKey = `${material.customProgramCacheKey()}|${previous.toString()}`;
    cascades.setupMaterial(material);
    const cascadeSetup = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      cascadeSetup.call(material, shader, renderer);
    };
    material.customProgramCacheKey = () => `${previousKey}|cascades`;
    material.needsUpdate = true;
  }

  return {
    setColor(red, green, blue) {
      for (const light of cascades.lights) {
        light.color.setRGB(red, green, blue);
      }
    },
    setIntensity(next) {
      intensity = next;
      isFaint = next < FAINT_LIGHT_BELOW;
      applyIntensity();
    },
    update() {
      cascades.update();
      frame += 1;
      cascades.lights.forEach((light, index) => {
        const every = (CASCADE_EVERY_FRAMES[index] ?? 1) * (isFaint ? FAINT_LIGHT_EVERY : 1);
        // Staggered, so the far stretches are not all drawn on the same frame.
        light.shadow.needsUpdate ||= (frame + index) % every === 0;
      });
    },
    cameraChanged() {
      cascades.updateFrustums();
      cascades.lights.forEach((light) => {
        light.shadow.needsUpdate = true;
      });
    },
    setQuality(quality) {
      hasShadows = quality !== "low";
      const pixels = SHADOW_MAP_PIXELS[quality];
      for (const light of cascades.lights) {
        light.castShadow = hasShadows;
        light.shadow.needsUpdate = true;
        if (light.shadow.mapSize.x !== pixels) {
          light.shadow.mapSize.set(pixels, pixels);
          // The old map is the wrong size; a new one is made on the next frame.
          light.shadow.map?.dispose();
          light.shadow.map = null;
        }
      }
      applyIntensity();
    },
    markAsDetail(root) {
      root.traverse((part) => part.layers.set(DETAIL_LAYER));
    },
    prepare(root) {
      root.traverse((part) => {
        if (part instanceof Mesh) {
          const materials = Array.isArray(part.material) ? part.material : [part.material];
          materials.forEach(prepareMaterial);
        }
      });
    },
  };
}
