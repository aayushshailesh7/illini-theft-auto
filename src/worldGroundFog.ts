import {
  Color,
  Matrix4,
  ShaderMaterial,
  Vector3,
  type DepthTexture,
  type PerspectiveCamera,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";

/** How quickly the fog thins with height: a tenth as thick about 19 m up. */
export const FOG_THINS_PER_METER = 0.12;

/**
 * How much fog a line of sight passes through, from the camera's height `fromHeight` over a
 * distance `meters`, rising by `rise` for each metre travelled. The fog is `density` thick at
 * the ground and thins exponentially with height, so a view along the street meets plenty of
 * it and a view up at a roof little. The same sum as the shader's, for testing.
 */
export function fogAlongSight(
  density: number,
  fromHeight: number,
  meters: number,
  rise: number,
): number {
  const atCamera = density * Math.exp(-FOG_THINS_PER_METER * Math.max(0, fromHeight));
  const climb = FOG_THINS_PER_METER * rise * meters;
  // Level sight lines are the limit as the climb goes to nothing.
  const through = Math.abs(climb) < 1e-4 ? meters : ((1 - Math.exp(-climb)) / climb) * meters;
  return atCamera * through;
}

/**
 * Fog lying low over the streets, thickest at the ground and thinning with height: the
 * picture's depth gives where each pixel is, and how much fog lies between it and the camera.
 * Lit by the sky's haze colour, and brighter looking towards the sun, where light scatters
 * forward through it. The sky itself is left alone: the haze already covers it.
 */
export class GroundFogPass extends Pass {
  readonly uniforms = {
    tDiffuse: { value: null as Texture | null },
    tDepth: { value: null as DepthTexture | null },
    projectionInverse: { value: new Matrix4() },
    cameraWorld: { value: new Matrix4() },
    viewerPosition: { value: new Vector3() },
    density: { value: 0 },
    fogColor: { value: new Color() },
    sunDirection: { value: new Vector3(0, 1, 0) },
    sunColor: { value: new Color() },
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
        uniform mat4 projectionInverse;
        uniform mat4 cameraWorld;
        uniform vec3 viewerPosition;
        uniform float density;
        uniform vec3 fogColor;
        uniform vec3 sunDirection;
        uniform vec3 sunColor;
        varying vec2 vUv;
        void main() {
          vec4 picture = texture2D( tDiffuse, vUv );
          float depth = texture2D( tDepth, vUv ).x;
          if ( density <= 0.0 || depth >= 0.9999 ) {
            gl_FragColor = picture;
            return;
          }
          // Where this pixel is in the world, from its depth.
          vec4 inView = projectionInverse * vec4( vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0 );
          vec3 there = ( cameraWorld * vec4( inView.xyz / inView.w, 1.0 ) ).xyz;
          vec3 sight = there - viewerPosition;
          float meters = length( sight );
          vec3 along = sight / max( meters, 0.001 );
          // Fog thick at the ground, thinning with height, summed along the line of sight.
          float atCamera = density * exp( -${FOG_THINS_PER_METER.toFixed(3)} * max( viewerPosition.y, 0.0 ) );
          float climb = ${FOG_THINS_PER_METER.toFixed(3)} * along.y * meters;
          float through = abs( climb ) < 1e-4 ? meters : ( 1.0 - exp( -climb ) ) / climb * meters;
          float fog = 1.0 - exp( -atCamera * through );
          // Brighter looking towards the sun, where light scatters forward through the fog.
          float forward = pow( max( dot( along, sunDirection ), 0.0 ), 6.0 );
          vec3 colour = fogColor + sunColor * forward * 0.6;
          gl_FragColor = vec4( mix( picture.rgb, colour, fog ), picture.a );
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  /** The picture's depth this frame, and the camera it was drawn from. */
  setView(depth: DepthTexture | null, camera: PerspectiveCamera): void {
    this.uniforms.tDepth.value = depth;
    this.uniforms.projectionInverse.value.copy(camera.projectionMatrixInverse);
    this.uniforms.cameraWorld.value.copy(camera.matrixWorld);
    this.uniforms.viewerPosition.value.setFromMatrixPosition(camera.matrixWorld);
  }

  /** How thick the fog is at the ground, and how it is lit. */
  setLook(density: number, color: Color, sunDirection: Vector3, sunColor: Color): void {
    this.uniforms.density.value = density;
    this.uniforms.fogColor.value.copy(color);
    this.uniforms.sunDirection.value.copy(sunDirection).normalize();
    this.uniforms.sunColor.value.copy(sunColor);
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
