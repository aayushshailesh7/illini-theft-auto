import {
  Color,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Camera,
  type DepthTexture,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";

/** How many steps each pixel takes towards the sun, gathering open sky as it goes. */
const STEPS = 36;
/** How far towards the sun the steps reach, as a share of the way to it. */
const REACH = 0.9;
/** How much each step counts less than the one before: the beams fade with length. */
const DECAY = 0.955;
/** Beams still show with the sun this far off the edge of the picture (in picture widths). */
const OFF_SCREEN_FADE = 0.6;

/** Where the sun is in the picture, from 0 to 1 across and up, and how much its beams show. */
export interface SunOnScreen {
  x: number;
  y: number;
  /** From 0 (behind the camera, or far off the edge) to 1 (in the picture). */
  showing: number;
}

const towardsSun = new Vector3();

/**
 * Where the sun shows in the camera's picture. `direction` points towards the sun. Beams of
 * light come from it only while it is ahead: they fade as it leaves the picture and are gone
 * once it is behind the camera.
 */
export function sunOnScreen(camera: Camera, direction: Vector3): SunOnScreen {
  camera.updateMatrixWorld();
  const position = new Vector3().setFromMatrixPosition(camera.matrixWorld);
  towardsSun.copy(direction).normalize();
  const forward = new Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
  if (forward.dot(towardsSun) <= 0) {
    return { x: 0.5, y: 0.5, showing: 0 };
  }
  const projected = position.add(towardsSun.multiplyScalar(1000)).project(camera);
  const x = projected.x * 0.5 + 0.5;
  const y = projected.y * 0.5 + 0.5;
  // How far outside the picture, in picture widths: none while the sun is in it.
  const outside = Math.max(Math.abs(x - 0.5) - 0.5, Math.abs(y - 0.5) - 0.5, 0);
  const showing = Math.max(0, 1 - outside / OFF_SCREEN_FADE);
  return { x, y, showing };
}

/**
 * Beams of sunlight: from each pixel, steps towards the sun on screen, adding up the open
 * sky it passes (the picture's depth is at its far end there) close to the sun. Where
 * buildings or leaves block the sky between a pixel and the sun, less is gathered, so light
 * streams past their edges and through gaps in the trees. Added to the picture in the sun's
 * colour, before the picture's brightness is squeezed for the screen.
 */
export class SunShaftsPass extends Pass {
  readonly uniforms = {
    tDiffuse: { value: null as Texture | null },
    tDepth: { value: null as DepthTexture | null },
    sunPosition: { value: new Vector2(0.5, 0.5) },
    aspect: { value: 1 },
    strength: { value: 0 },
    sunColor: { value: new Color(1, 0.95, 0.88) },
  };
  private readonly material: ShaderMaterial;
  private readonly quad: FullScreenQuad;

  constructor() {
    super();
    this.material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform vec2 sunPosition;
        uniform float aspect;
        uniform float strength;
        uniform vec3 sunColor;
        varying vec2 vUv;
        void main() {
          vec4 picture = texture2D( tDiffuse, vUv );
          if ( strength <= 0.0 ) {
            gl_FragColor = picture;
            return;
          }
          vec2 stride = ( sunPosition - vUv ) * ${REACH.toFixed(2)} / ${STEPS.toFixed(1)};
          // Each pixel starts a different fraction of a step along, hiding the banding.
          float jitter = fract( sin( dot( vUv, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
          vec2 at = vUv + stride * jitter;
          float weight = 1.0;
          float gathered = 0.0;
          for ( int i = 0; i < ${STEPS}; i++ ) {
            at += stride;
            float isSky = step( 0.9999, texture2D( tDepth, at ).x );
            // Sky close to the sun is bright; far from it, the beams fade out.
            vec2 fromSun = ( at - sunPosition ) * vec2( aspect, 1.0 );
            float nearSun = exp( -dot( fromSun, fromSun ) * 18.0 );
            gathered += isSky * nearSun * weight;
            weight *= ${DECAY};
          }
          gathered /= ${STEPS.toFixed(1)};
          picture.rgb += sunColor * gathered * strength;
          gl_FragColor = picture;
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** The picture's depth this frame, where open sky is at the far end. */
  setDepth(depth: DepthTexture | null): void {
    this.uniforms.tDepth.value = depth;
  }

  /** Where the sun is in the picture, and how strong its beams are now. */
  setSun(sun: SunOnScreen, strength: number, color: Color, width: number, height: number): void {
    this.uniforms.sunPosition.value.set(sun.x, sun.y);
    this.uniforms.strength.value = strength * sun.showing;
    this.uniforms.sunColor.value.copy(color);
    this.uniforms.aspect.value = width / Math.max(1, height);
  }

  /** Whether there is anything to draw: sun in view, and beams in this weather. */
  isShowing(): boolean {
    return this.uniforms.strength.value > 0.001;
  }

  render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
  ): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}
