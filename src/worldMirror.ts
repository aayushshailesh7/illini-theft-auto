import {
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  Vector3,
  WebGLRenderTarget,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import type { Quality } from "./pauseMenu";
import { TUNABLES } from "./tunables";
import { DETAIL_LAYER } from "./worldShadows";

/** The mirror picture's size, as a share of the screen's, by quality. Low has none. */
const MIRROR_SCALE: Record<Quality, number> = { low: 0, medium: 0.33, high: 0.5 };
/** Things further than this are left out of the mirror picture, as puddles show them small. */
const MIRROR_FAR_METERS = 900;

/** What a wet surface needs to show the mirror picture: the picture and how to find a spot in it. */
export function createMirrorUniforms(): MirrorUniforms {
  return {
    mirrorMap: { value: null },
    mirrorMatrix: { value: new Matrix4() },
    mirrorStrength: { value: 0 },
  };
}

/** What a wet surface needs to show the mirror picture: the picture and how to find a spot in it. */
export interface MirrorUniforms {
  mirrorMap: { value: Texture | null };
  mirrorMatrix: { value: Matrix4 };
  /** How strongly surfaces reflect it: 0 with no mirror picture, as on Low. */
  mirrorStrength: { value: number };
}

export interface GroundMirror {
  setQuality(quality: Quality): void;
  /** Call when the picture's size on screen changes. */
  setSize(width: number, height: number): void;
  /**
   * Draws the scene as seen in the ground, from a camera mirrored under it, for wet surfaces
   * to reflect. `hidden` are left out of it, such as falling rain. Skipped when `isWet` is false.
   */
  update(isWet: boolean, hidden: Object3D[]): void;
}

/**
 * Real reflections in wet ground and puddles: each frame the scene is drawn again from a
 * camera mirrored under the ground, at a lower resolution, into a picture that wet surfaces
 * look up at the spot where each would see its reflection. Buildings, signs, street lights
 * and headlights all show in it. It is softened, for wet tarmac, by reading a smaller copy.
 */
export function createGroundMirror(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  uniforms: MirrorUniforms,
): GroundMirror {
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
  });
  const mirrorCamera = new PerspectiveCamera();
  uniforms.mirrorMap.value = target.texture;
  let scale = MIRROR_SCALE.medium;
  /** Frames since the picture was last drawn, or -1 when it is out of date and must be. */
  let framesSinceDrawn = -1;
  let screen = { width: 1, height: 1 };
  const looking = new Vector3();
  const aim = new Vector3();
  // Maps clip space, from -1 to 1, to picture coordinates, from 0 to 1.
  const toPicture = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  function resize(): void {
    target.setSize(
      Math.max(1, Math.round(screen.width * scale)),
      Math.max(1, Math.round(screen.height * scale)),
    );
  }

  return {
    setQuality(quality) {
      scale = MIRROR_SCALE[quality];
      // On Medium only the big things are mirrored: buildings, signs and the sky, not people,
      // cars, trees and street furniture, which costs much less to draw twice.
      mirrorCamera.layers.set(0);
      if (quality === "high") {
        mirrorCamera.layers.enable(DETAIL_LAYER);
      }
      resize();
      framesSinceDrawn = -1;
    },
    setSize(width, height) {
      screen = { width, height };
      resize();
      framesSinceDrawn = -1;
    },
    update(isWet, hidden) {
      uniforms.mirrorStrength.value = isWet && scale > 0 ? 1 : 0;
      if (uniforms.mirrorStrength.value === 0) {
        framesSinceDrawn = -1;
        return;
      }
      // Drawn every few frames, not every frame: it halves its cost, and a reflection a frame
      // behind cannot be told apart. Its matrix is kept with it, so the two always match.
      if (framesSinceDrawn >= 0 && framesSinceDrawn + 1 < TUNABLES.mirrorEveryFrames) {
        framesSinceDrawn += 1;
        return;
      }
      framesSinceDrawn = 0;
      // The camera mirrored in the ground: as far under it as the real one is above, looking
      // up at what the real one looks down at.
      camera.updateMatrixWorld();
      camera.getWorldDirection(looking);
      mirrorCamera.position.set(camera.position.x, -camera.position.y, camera.position.z);
      aim.copy(camera.position).add(looking);
      aim.y = -aim.y;
      mirrorCamera.up.set(0, -1, 0);
      mirrorCamera.lookAt(aim);
      mirrorCamera.fov = camera.fov;
      mirrorCamera.aspect = camera.aspect;
      mirrorCamera.near = camera.near;
      mirrorCamera.far = Math.min(camera.far, MIRROR_FAR_METERS);
      mirrorCamera.updateProjectionMatrix();
      mirrorCamera.updateMatrixWorld();
      uniforms.mirrorMatrix.value
        .copy(toPicture)
        .multiply(mirrorCamera.projectionMatrix)
        .multiply(mirrorCamera.matrixWorldInverse);

      const wasVisible = hidden.map((part) => part.visible);
      for (const part of hidden) {
        part.visible = false;
      }
      // Nothing may read the mirror picture while it is being drawn: that would be a loop
      // the graphics card refuses, and can stall on.
      uniforms.mirrorMap.value = null;
      // The sun's shadows were already worked out for this frame; the mirror reuses them.
      const shadowsUpdate = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      const previousTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, mirrorCamera);
      renderer.setRenderTarget(previousTarget);
      renderer.shadowMap.autoUpdate = shadowsUpdate;
      uniforms.mirrorMap.value = target.texture;
      hidden.forEach((part, index) => {
        part.visible = wasVisible[index];
      });
    },
  };
}
