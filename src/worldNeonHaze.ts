import {
  AdditiveBlending,
  Color,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
} from "three";

/** A halo this wide, in metres, round each sign. */
const HALO_METERS = 7;
/** Halos fade out with distance, gone by this far away, so far-off ones do not pile up. */
const FADE_BEYOND_METERS = 260;
const HALO_STRENGTH = 0.55;

/** A glowing sign, for a halo round it: where it is, in metres, and its colour. */
export interface GlowingSign {
  east: number;
  north: number;
  height: number;
  color: string;
}

export interface NeonHaze {
  mesh: InstancedMesh;
  /** How strong the halos are, from 0 (none, by day) to 1 (a clear night). */
  setStrength(amount: number): void;
}

/**
 * Soft coloured halos round the neon signs, as their light scatters in the night air: one
 * flat glow per sign, always turned to face the camera, all drawn together in one batch.
 */
export function createNeonHaze(signs: GlowingSign[]): NeonHaze {
  const geometry = new PlaneGeometry(1, 1);
  const material = new ShaderMaterial({
    uniforms: {
      strength: { value: 0 },
      size: { value: HALO_METERS },
      fadeBeyond: { value: FADE_BEYOND_METERS },
    },
    vertexShader: `
      attribute vec3 haloColor;
      uniform float size;
      uniform float fadeBeyond;
      varying vec2 vOffset;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        // The halo's middle, then its corners spread out flat to the screen.
        vec4 middle = modelViewMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
        vOffset = position.xy * 2.0;
        vColor = haloColor;
        vFade = 1.0 - smoothstep( fadeBeyond * 0.5, fadeBeyond, -middle.z );
        middle.xy += position.xy * size;
        gl_Position = projectionMatrix * middle;
      }`,
    fragmentShader: `
      uniform float strength;
      varying vec2 vOffset;
      varying vec3 vColor;
      varying float vFade;
      void main() {
        float fromMiddle = dot( vOffset, vOffset );
        float glow = exp( -fromMiddle * 4.0 ) * ( 1.0 - smoothstep( 0.7, 1.0, fromMiddle ) );
        gl_FragColor = vec4( vColor * glow * strength * vFade, 1.0 );
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const mesh = new InstancedMesh(geometry, material, Math.max(1, signs.length));
  const colors = new Float32Array(Math.max(1, signs.length) * 3);
  const placement = new Matrix4();
  const color = new Color();
  signs.forEach((sign, index) => {
    mesh.setMatrixAt(index, placement.makeTranslation(sign.east, sign.height, -sign.north));
    color.set(sign.color).toArray(colors, index * 3);
  });
  mesh.count = signs.length;
  geometry.setAttribute("haloColor", new InstancedBufferAttribute(colors, 3));
  // Signs are all over town, so the batch is never skipped as out of view.
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    setStrength(amount) {
      material.uniforms.strength.value = amount * HALO_STRENGTH;
      mesh.visible = amount > 0.01;
    },
  };
}
