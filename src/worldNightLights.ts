import type { MeshStandardMaterial } from "three";
import { TUNABLES } from "./tunables";

/**
 * How a building is lit at night, which gives each part of town its own character: homes
 * with warm, mixed lights; campus halls dim and warm, floodlit from below; Green Street loud
 * and colourful; towers with whole office floors lit or dark.
 */
export const LIGHTING = { home: 0, campus: 1, street: 2, tower: 3 } as const;
export type Lighting = (typeof LIGHTING)[keyof typeof LIGHTING];

/** Values shared by every night-lit material: how dark it is, and the time for flickers. */
export interface NightUniforms {
  night: { value: number };
  time: { value: number };
  /** How much frost there is round the edges of windows, from 0 to 1, in winter. */
  frost: { value: number };
}

export function createNightUniforms(): NightUniforms {
  return { night: { value: 0 }, time: { value: 0 }, frost: { value: 0 } };
}

const HASH_GLSL = `
  float nightHash( float n ) {
    return fract( sin( n * 12.9898 ) * 43758.5453 );
  }
`;

/**
 * The room behind a window pane at night, as GLSL. `paneUv` runs from 0 to 1 across the pane
 * and up it; `paneInfo` is the building's random number, its lighting, the pane's own random
 * number, and 1 for a shop window. Returns the light the window gives out.
 */
const WINDOW_ROOM_GLSL = `
  ${HASH_GLSL}
  vec3 windowRoom( vec2 uv, vec4 info, float worldHeight, float time ) {
    float building = info.x;
    float lighting = info.y;
    float pane = info.z;
    float floorNumber = floor( worldHeight / 3.4 );
    float floorRoll = nightHash( building * 311.0 + floorNumber * 17.3 );
    float roomRoll = nightHash( pane * 97.1 + building * 13.7 );

    vec3 warm = vec3( 1.0, 0.76, 0.48 );
    vec3 amber = vec3( 1.0, 0.6, 0.3 );
    vec3 white = vec3( 1.0, 0.92, 0.8 );
    vec3 fluorescent = vec3( 0.8, 0.92, 1.0 );
    float toneRoll = nightHash( pane * 23.9 + floorNumber * 5.1 );

    // A shop window: a lit shop inside, mostly warm white, now and then a coloured one.
    if ( info.w > 0.5 ) {
      vec3 display = toneRoll < 0.4 ? white
        : ( toneRoll < 0.62 ? vec3( 1.0, 0.66, 0.34 )
        : ( toneRoll < 0.8 ? vec3( 1.0, 0.32, 0.62 ) : vec3( 0.3, 0.8, 1.0 ) ) );
      float light = mix( 0.55, 0.9, uv.y );
      // A row of ceiling lights along the top.
      light += 0.6 * smoothstep( 0.35, 0.0, abs( fract( uv.x * 5.0 ) - 0.5 ) ) * smoothstep( 0.86, 0.95, uv.y );
      // Shelves of goods, in many colours, along the back wall.
      float shelf = step( 0.3, uv.y ) * step( uv.y, 0.8 );
      float goods = nightHash( floor( uv.x * 26.0 ) + floor( uv.y * 6.0 ) * 31.0 + pane * 7.0 );
      vec3 goodsColour = mix( vec3( 0.9, 0.5, 0.3 ), vec3( 0.4, 0.6, 1.0 ), goods );
      vec3 colour = mix( display, display * goodsColour * 1.4, shelf * 0.55 );
      colour *= 1.0 - 0.45 * shelf * step( 0.85, fract( uv.y * 6.0 ) );
      // A counter across the bottom, darker.
      colour *= mix( 0.45, 1.0, smoothstep( 0.18, 0.22, uv.y ) );
      // A shopper now and then.
      if ( nightHash( pane * 13.1 ) < 0.35 ) {
        float across = 0.2 + 0.6 * nightHash( pane * 4.7 );
        float head = 1.0 - smoothstep( 0.035, 0.045, length( ( uv - vec2( across, 0.58 ) ) * vec2( 1.0, 0.5 ) ) );
        float body = ( 1.0 - smoothstep( 0.05, 0.07, abs( uv.x - across ) ) ) * ( 1.0 - smoothstep( 0.5, 0.53, uv.y ) );
        colour *= 1.0 - 0.8 * max( head, body );
      }
      return colour * light * 1.45;
    }

    // How many rooms on this floor have a light on, and what the lights are like.
    float lit;
    vec3 colour;
    if ( lighting < 0.5 ) {
      // Homes: warm lamps, a few cooler kitchens.
      lit = 0.22 + 0.4 * floorRoll;
      colour = toneRoll < 0.55 ? warm : ( toneRoll < 0.85 ? amber : white );
    } else if ( lighting < 1.5 ) {
      // Campus halls at night: a few late offices and the corridors.
      lit = ${TUNABLES.night.campusWindowsLit.toFixed(2)} + 0.35 * floorRoll;
      colour = toneRoll < 0.6 ? warm : white;
    } else if ( lighting < 2.5 ) {
      // Green Street: flats over the shops, busy, with now and then a coloured room.
      lit = 0.4 + 0.45 * floorRoll;
      colour = toneRoll < 0.45 ? warm : ( toneRoll < 0.75 ? white : ( toneRoll < 0.88 ? vec3( 1.0, 0.3, 0.65 ) : vec3( 0.35, 0.8, 1.0 ) ) );
    } else {
      // Towers: whole office floors lit or dark, each floor its own kind of light.
      lit = floorRoll < 0.55 ? 0.75 + 0.4 * floorRoll : 0.05;
      float floorTone = nightHash( building * 53.0 + floorNumber * 3.7 );
      colour = floorTone < 0.35 ? fluorescent : ( floorTone < 0.7 ? white : ( floorTone < 0.9 ? warm : amber * 0.6 ) );
    }

    if ( roomRoll > lit ) {
      // A dark room, though now and then a television flickers blue in one.
      if ( lighting < 0.5 && roomRoll < lit + 0.06 ) {
        float flicker = 0.5 + 0.5 * sin( time * 9.0 + pane * 40.0 ) * sin( time * 3.7 + pane );
        return vec3( 0.25, 0.4, 0.9 ) * 0.35 * flicker;
      }
      return vec3( 0.0 );
    }

    // The light falls from the ceiling, so a room is brighter at the top, and the window's
    // reveal shades its edges.
    float light = mix( 0.55, 1.0, smoothstep( 0.0, 1.0, uv.y ) );
    light *= 0.7 + 0.3 * smoothstep( 0.0, 0.15, uv.x ) * smoothstep( 1.0, 0.85, uv.x );
    light *= 0.75 + 0.5 * nightHash( pane * 3.3 + 1.0 );

    float dressing = nightHash( pane * 7.7 + 2.0 );
    if ( dressing < 0.28 ) {
      // Blinds, let part of the way down: slats across the top, open below.
      float down = 0.35 + 0.6 * nightHash( pane * 5.1 );
      float slats = mix( 0.3, 1.0, step( 0.45, fract( uv.y * 16.0 ) ) );
      light *= uv.y > 1.0 - down ? slats : 1.0;
    } else if ( dressing < 0.48 ) {
      // Curtains drawn to either side, glowing warmer where the light comes through.
      float open = smoothstep( 0.1, 0.24, uv.x ) * smoothstep( 0.9, 0.76, uv.x );
      light *= mix( 0.35, 1.0, open );
      colour = mix( colour * vec3( 1.0, 0.75, 0.55 ), colour, open );
    }

    // Someone standing in the room, a dark shape against the light.
    if ( nightHash( pane * 11.3 + 4.0 ) < 0.1 ) {
      float across = 0.25 + 0.5 * nightHash( pane * 2.9 );
      vec2 toHead = ( uv - vec2( across, 0.62 ) ) * vec2( 1.0, 1.7 );
      float head = 1.0 - smoothstep( 0.075, 0.09, length( toHead ) );
      float body = ( 1.0 - smoothstep( 0.11, 0.14, abs( uv.x - across ) ) ) * ( 1.0 - smoothstep( 0.5, 0.53, uv.y ) );
      light *= 1.0 - 0.85 * max( head, body );
    }

    // A few strip lights on the blink.
    if ( nightHash( pane * 5.9 + 3.0 ) < 0.025 ) {
      light *= step( 0.3, nightHash( floor( time * 11.0 ) + pane * 31.0 ) );
    }
    return colour * light;
  }
`;

/**
 * Lights each window pane from inside at night with a room of its own. The geometry must
 * have `paneUv` and `paneInfo` attributes (see `windowRoom` above).
 */
export function lightWindowRooms(
  material: MeshStandardMaterial,
  uniforms: NightUniforms,
  strength: { value: number },
  shopStrength: { value: number },
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windowStrength = strength;
    shader.uniforms.shopWindowStrength = shopStrength;
    shader.uniforms.nightTime = uniforms.time;
    shader.uniforms.windowFrost = uniforms.frost;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec2 paneUv;
        attribute vec4 paneInfo;
        varying vec2 vPaneUv;
        varying vec4 vPaneInfo;
        varying float vPaneHeight;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vPaneUv = paneUv;
        vPaneInfo = paneInfo;
        vPaneHeight = position.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float windowStrength;
        uniform float shopWindowStrength;
        uniform float nightTime;
        uniform float windowFrost;
        varying vec2 vPaneUv;
        varying vec4 vPaneInfo;
        varying float vPaneHeight;
        ${WINDOW_ROOM_GLSL}`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        if ( windowFrost > 0.01 ) {
          // Frost creeps in from the edges of each pane, in feathery crystals.
          float fromEdge = min( min( vPaneUv.x, 1.0 - vPaneUv.x ), min( vPaneUv.y, 1.0 - vPaneUv.y ) );
          // Fine crystals, and a feathery edge from a coarser pattern.
          float crystals = nightHash( floor( vPaneUv.x * 140.0 ) + floor( vPaneUv.y * 140.0 ) * 57.0 + vPaneInfo.z * 13.0 );
          float feathers = nightHash( floor( vPaneUv.x * 18.0 ) * 7.0 + floor( vPaneUv.y * 18.0 ) * 31.0 + vPaneInfo.z );
          float frost = windowFrost * 0.85 * smoothstep( 0.12, 0.0, fromEdge + ( feathers - 0.5 ) * 0.05 + ( crystals - 0.5 ) * 0.03 );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.9, 0.94, 0.98 ), frost );
          roughnessFactor = mix( roughnessFactor, 0.7, frost );
          metalnessFactor = mix( metalnessFactor, 0.0, frost );
        }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        // Shops keep their lights on by day, so their windows show the shop inside.
        float roomStrength = vPaneInfo.w > 0.5 ? max( windowStrength, shopWindowStrength ) : windowStrength;
        if ( roomStrength > 0.001 ) {
          totalEmissiveRadiance += windowRoom( vPaneUv, vPaneInfo, vPaneHeight, nightTime ) * roomStrength;
        }`,
      );
  };
}

/**
 * The light falling on walls at night, as GLSL: a dim fill everywhere so no wall is black,
 * street lamps and shop light along the foot, and by kind of building, floodlights on campus,
 * the glow of coloured signs on Green Street, or a cool wash on towers.
 */
const FACADE_LIGHT_GLSL = `
  vec3 facadeLight( float lighting, float height, vec2 ground ) {
    vec3 light = vec3( 0.08, 0.07, 0.12 );
    light += vec3( 1.0, 0.72, 0.45 ) * 0.5 * exp( -height / 4.0 );
    if ( lighting > 0.5 && lighting < 1.5 ) {
      // Floodlights in the grass, throwing warm pools up the walls.
      float pools = 0.55 + 0.45 * cos( ( ground.x + ground.y ) * 0.45 );
      light += vec3( 1.0, 0.82, 0.6 ) * 0.85 * pools * exp( -height / 9.0 );
    } else if ( lighting > 1.5 && lighting < 2.5 ) {
      // Signs washing the walls in magenta and cyan, strongest near the street.
      float hue = 0.5 + 0.5 * sin( ground.x * 0.11 + ground.y * 0.07 );
      vec3 neon = mix( vec3( 1.0, 0.18, 0.55 ), vec3( 0.15, 0.75, 1.0 ), hue );
      light += neon * ( 1.0 * exp( -height / 6.0 ) + 0.1 );
    } else if ( lighting > 2.5 ) {
      // Towers: a cool wash from the city all the way up.
      light += vec3( 0.55, 0.65, 1.0 ) * 0.2;
    }
    return light;
  }
`;

/**
 * Lights walls at night by their building's kind. The geometry must have a `lighting`
 * attribute holding each vertex's building lighting (see LIGHTING) in its first value.
 */
export function lightFacadesAtNight(material: MeshStandardMaterial, uniforms: NightUniforms): void {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.nightLight = uniforms.night;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec3 lighting;
        varying float vLighting;
        varying vec3 vFacadePosition;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vLighting = lighting.x;
        vFacadePosition = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float nightLight;
        varying float vLighting;
        varying vec3 vFacadePosition;
        ${FACADE_LIGHT_GLSL}`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        if ( nightLight > 0.001 ) {
          vec3 light = facadeLight( vLighting, vFacadePosition.y, vFacadePosition.xz );
          totalEmissiveRadiance += diffuseColor.rgb * light * nightLight;
        }`,
      );
  };
}

/**
 * Floodlights a landmark's stone at night: warm light all the way up, strongest near the
 * ground, as campus towers and domes are lit.
 */
export function floodlightAtNight(material: MeshStandardMaterial, uniforms: NightUniforms): void {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.nightLight = uniforms.night;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vFloodHeight;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFloodHeight = ( modelMatrix * vec4( transformed, 1.0 ) ).y;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float nightLight;\nvarying float vFloodHeight;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        if ( nightLight > 0.001 ) {
          vec3 flood = vec3( 1.0, 0.84, 0.62 ) * ( 0.38 + 0.5 * exp( -vFloodHeight / 14.0 ) );
          totalEmissiveRadiance += diffuseColor.rgb * flood * nightLight;
        }`,
      );
  };
}
