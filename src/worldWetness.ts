import type { MeshStandardMaterial, Vector3 } from "three";
import { ICE_GLSL } from "./ice";
import type { MirrorUniforms } from "./worldMirror";

/** How wet the ground is, and how hard it is raining, shared by every wet surface. */
export interface WetUniforms extends MirrorUniforms {
  wetness: { value: number };
  /** How much of the hard ground is standing water, from 0 to 1. */
  puddles: { value: number };
  rain: { value: number };
  time: { value: number };
  /** How frozen it is, from 0 to 1: in winter, roads have icy patches. */
  frozen: { value: number };
  /**
   * A helicopter's rotor wash rippling puddles: x and z of the spot under the rotor, and how
   * strong it is, from 0 (none) to 1 (hovering low).
   */
  wash: { value: Vector3 };
}

/**
 * What kind of surface gets wet: puddles on hard ground, and on roads icy patches too in
 * winter; paint only shines; lawns stay matte.
 */
export type WetSurface = "road" | "puddles" | "sheen";

const WET_GLSL = `
  float wetHash( vec2 p ) {
    return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
  }
  float wetNoise( vec2 p ) {
    vec2 i = floor( p );
    vec2 f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( wetHash( i ), wetHash( i + vec2( 1, 0 ) ), f.x ),
                mix( wetHash( i + vec2( 0, 1 ) ), wetHash( i + vec2( 1, 1 ) ), f.x ), f.y );
  }
  float wetClouds( vec2 p ) {
    return 0.5 * wetNoise( p ) + 0.25 * wetNoise( p * 2.1 + 3.1 ) + 0.125 * wetNoise( p * 4.3 + 7.7 );
  }
  /**
   * Standing water: blotches of every size and shape, bent by a slower pattern so they are
   * not round, and more of them in the hollows, which a much larger pattern stands for.
   */
  float puddleAt( vec2 ground, float cover ) {
    vec2 bend = vec2( wetNoise( ground * 0.04 ), wetNoise( ground * 0.04 + 17.0 ) ) * 6.0;
    float blotches = wetClouds( ground * 0.16 + bend );
    float hollows = wetNoise( ground * 0.012 + 4.0 );
    // Less cover raises the waterline: only the deepest hollows hold water, in small puddles.
    float waterline = mix( 0.92, 0.6, cover );
    return smoothstep( waterline, waterline + 0.06, blotches + hollows * 0.32 );
  }
  /**
   * Rings spreading from raindrops on standing water: in each cell of a grid a drop lands
   * every so often, at its own spot and time. Returns how the surface tilts there.
   */
  vec2 ripplesAt( vec2 ground, float time ) {
    vec2 tilt = vec2( 0.0 );
    vec2 cell = floor( ground * 1.6 );
    for ( int dx = -1; dx <= 1; dx++ ) {
      for ( int dy = -1; dy <= 1; dy++ ) {
        vec2 here = cell + vec2( float( dx ), float( dy ) );
        float seed = wetHash( here );
        vec2 drop = ( here + vec2( wetHash( here + 3.1 ), wetHash( here + 7.7 ) ) ) / 1.6;
        float age = fract( time * 0.9 + seed );
        vec2 away = ground - drop;
        float distance = length( away );
        float ring = sin( ( distance - age * 0.6 ) * 45.0 ) * ( 1.0 - age ) * smoothstep( age * 0.6 + 0.1, age * 0.6, distance );
        tilt += away / max( distance, 0.001 ) * ring;
      }
    }
    return tilt;
  }
  /** Rings of ripples blown outwards across standing water from under a low rotor. */
  vec2 washAt( vec2 ground, vec3 wash, float time ) {
    vec2 away = ground - wash.xy;
    float distance = length( away );
    float rings = sin( distance * 2.4 - time * 18.0 ) * smoothstep( 24.0, 2.0, distance );
    return away / max( distance, 0.001 ) * rings * wash.z * 2.5;
  }
`;

/**
 * Makes a ground surface look wet: darker and glossier, reflecting the scene softly, and on
 * hard ground, puddles of standing water that mirror it sharply and ripple in the rain. The
 * mirror picture comes from worldMirror.ts. `isLawn`, if given, is GLSL for how much of a
 * spot is lawn, which keeps its puddles off the grass (for the ground photo's own shader).
 * Surfaces up off the ground, such as roofs, pass `mirrors` false: the mirror is drawn for
 * the ground, so they show only the sky, through their glossiness.
 */
export function wetSurface(
  material: MeshStandardMaterial,
  uniforms: WetUniforms,
  surface: WetSurface,
  isLawn = "0.0",
  mirrors = true,
): void {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey.bind(material);
  const hasPuddles = surface !== "sheen";
  const hasIce = surface === "road";
  if (hasIce) {
    // Tells the snow shading (worldWeather.ts) that this surface has ice to keep clear.
    material.defines = { ...material.defines, WET_ICE: "" };
  }
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    Object.assign(shader.uniforms, {
      mirrorMap: uniforms.mirrorMap,
      mirrorMatrix: uniforms.mirrorMatrix,
      mirrorStrength: uniforms.mirrorStrength,
      wetness: uniforms.wetness,
      puddleCover: uniforms.puddles,
      rainFall: uniforms.rain,
      wetTime: uniforms.time,
      frozen: uniforms.frozen,
      rotorWash: uniforms.wash,
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform mat4 mirrorMatrix;
        varying vec4 vMirrorCoord;
        varying vec3 vWetGround;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec4 wetWorld = modelMatrix * vec4( transformed, 1.0 );
          vMirrorCoord = mirrorMatrix * wetWorld;
          vWetGround = wetWorld.xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D mirrorMap;
        uniform float mirrorStrength;
        uniform float wetness;
        uniform float puddleCover;
        uniform float rainFall;
        uniform float wetTime;
        uniform float frozen;
        uniform vec3 rotorWash;
        varying vec4 vMirrorCoord;
        varying vec3 vWetGround;
        ${WET_GLSL}
        ${hasIce ? ICE_GLSL : ""}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float puddle = ${hasPuddles ? `puddleCover > 0.001 ? puddleAt( vWetGround.xz, puddleCover ) : 0.0` : "0.0"};
        // Icy patches in winter: the scene's z runs south, so north is minus z.
        float ice = ${hasIce ? "frozen > 0.01 ? frozen * iceAt( vWetGround.x, -vWetGround.z ) : 0.0" : "0.0"};`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        // Puddles are kept off lawns, which the ground's own shading has worked out by now.
        puddle *= 1.0 - ( ${isLawn} );
        float wetHere = max( wetness * ( 1.0 - 0.7 * ( ${isLawn} ) ), puddle );
        diffuseColor.rgb *= mix( 1.0, 0.6, wetHere ) * mix( 1.0, 0.35, puddle );
        roughnessFactor = mix( roughnessFactor, 0.3, wetHere );
        roughnessFactor = mix( roughnessFactor, 0.02, puddle );
        // Ice: pale blue-grey and smooth as glass, so it mirrors the lights like a puddle.
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.7, 0.78 ), ice * 0.6 );
        roughnessFactor = mix( roughnessFactor, 0.03, ice );
        puddle = max( puddle, ice * 0.85 );
        wetHere = max( wetHere, ice );`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        if ( ${mirrors ? "mirrorStrength > 0.0 &&" : "false &&"} wetHere > 0.01 ) {
          // Rain rings bend what the puddles show; the ground's bumps blur the wet sheen.
          vec2 ripple = rainFall > 0.01 ? ripplesAt( vWetGround.xz, wetTime ) * rainFall : vec2( 0.0 );
          if ( rotorWash.z > 0.01 ) {
            ripple += washAt( vWetGround.xz, rotorWash, wetTime );
          }
          vec2 seen = vMirrorCoord.xy / vMirrorCoord.w + ripple * 0.006 * puddle;
          float softness = mix( 4.5, 0.0, puddle );
          vec3 mirrored = texture2D( mirrorMap, seen, softness ).rgb;
          // More is mirrored at a low angle, as on any wet road.
          float glancing = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
          float fresnel = 0.04 + 0.96 * pow( glancing, 5.0 );
          float strength = mix( wetHere * mix( 0.12, 0.55, fresnel ), mix( 0.45, 1.0, fresnel ), puddle );
          totalEmissiveRadiance += mirrored * strength * mirrorStrength;
        }`,
      );
  };
  material.customProgramCacheKey = () => `${previousKey()}|wet ${surface} ${isLawn} ${mirrors}`;
}
