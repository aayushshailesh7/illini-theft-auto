import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Object3D,
  type Texture,
} from "three";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import type { WeatherLook } from "./weatherLooks";
import { createStars, MILKY_WAY_POLE, MOON_DIRECTION, NIGHT_SKY_GLSL } from "./worldNightSky";
import { steadyRandom } from "./worldTrees";

const SKY_RADIUS_METERS = 6000;
/** Rain and snow fill a box round the camera, wrapping round as it moves. */
const RAIN_DROPS = 6000;
const RAIN_BOX = [70, 36, 70];
const RAIN_FALL_METERS_PER_SECOND = 22;
const SPLASHES = 700;
const SPLASH_REACH_METERS = 22;
const SNOWFLAKES = 7000;
const SNOW_BOX = [60, 30, 60];
const SNOW_FALL_METERS_PER_SECOND = 1.3;
const SNOW_COLOR = "0.92, 0.94, 0.98";
/** Near the horizon on a clear night, the sky is this much brighter than the haze colour. */
const CITY_GLOW_OVER_HAZE = 1.4;
/** Kinds of surface snow lies differently on; set on a material as `userData.snowKind`. */
export type SnowKind = "plain" | "lawn" | "road" | "path";
/** How patchy snow is, from 0 (an even coat) to 1 (patches with ground between), by kind. */
const SNOW_PATCHINESS: Record<SnowKind, number> = { plain: 0.35, lawn: 0.5, road: 0, path: 0 };

/** Noise for snow, and the colour of fresh and dirty snow. */
const SNOW_GLSL = `
  float snowHash( vec3 p ) {
    p = fract( p * 0.3183099 + 0.1 );
    p *= 17.0;
    return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
  }
  float snowNoise( vec2 p ) {
    vec2 i = floor( p );
    vec2 f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( snowHash( vec3( i, 0.0 ) ), snowHash( vec3( i + vec2( 1, 0 ), 0.0 ) ), f.x ),
                mix( snowHash( vec3( i + vec2( 0, 1 ), 0.0 ) ), snowHash( vec3( i + vec2( 1, 1 ), 0.0 ) ), f.x ), f.y );
  }
`;

/**
 * GLSL for how snow lies on a surface: settling on whatever faces up, in patches with the
 * ground showing through on lawns and roofs, piled in drifts against the foot of walls,
 * ploughed off roads into banks at the edges with grey slush and dark tyre tracks, and
 * shovelled off paths into banks at the sides with footprints trodden down the middle.
 * Fresh snow sparkles here and there.
 */
function snowShading(kind: SnowKind, share: number, patchiness: number, hasDrift: boolean): string {
  const fresh = `vec3( ${SNOW_COLOR} )`;
  let shading = `
    vec3 upInView = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
    float facingUp = smoothstep( 0.45, 0.85, dot( normal, upInView ) );
    vec2 ground = vSnowWorld.xz;
    // Patches: deep in some places, thin or gone in others, with a ragged edge.
    float depth = snowNoise( ground * 0.22 ) * 0.7 + snowNoise( ground * 1.4 ) * 0.3;
    float patches = smoothstep( 0.32, 0.55, depth );
    float cover = snowCover * ${share.toFixed(2)} * facingUp * mix( 1.0, patches, ${patchiness.toFixed(2)} );
    // A little shading in the snow itself, so it is not one flat white.
    vec3 snow = ${fresh} * ( 0.93 + 0.07 * snowNoise( ground * 3.1 ) );`;
  if (kind === "road") {
    shading += `
    float edge = min( vSnowAcross, 1.0 - vSnowAcross );
    float bank = 1.0 - smoothstep( 0.03, 0.1, edge + ( snowNoise( ground * 0.9 ) - 0.5 ) * 0.04 );
    float wheel = 0.0;
    for ( int track = 0; track < 4; track++ ) {
      float middle = float[4]( 0.2, 0.34, 0.66, 0.8 )[ track ];
      wheel = max( wheel, 1.0 - smoothstep( 0.015, 0.05, abs( vSnowAcross - middle ) ) );
    }
    // Grey-brown slush between the tracks, the tracks dark and wet, dirty banks at the kerbs.
    float slush = ( 1.0 - wheel ) * ( 1.0 - bank ) * smoothstep( 0.25, 0.7, snowNoise( ground * 0.45 ) );
    #ifdef WET_ICE
      // Icy patches stay clear of slush, so they can be seen and avoided.
      slush *= 1.0 - ice;
    #endif
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.34, 0.31, 0.28 ), slush * 0.6 * snowCover );
    diffuseColor.rgb *= mix( 1.0, 0.62, wheel * snowCover );
    cover = bank * snowCover * facingUp;
    snow = mix( snow, vec3( 0.78, 0.77, 0.74 ), 0.4 );`;
  } else if (kind === "path") {
    shading += `
    float edge = min( vSnowAcross, 1.0 - vSnowAcross );
    float bank = 1.0 - smoothstep( 0.1, 0.22, edge + ( snowNoise( ground * 1.1 ) - 0.5 ) * 0.08 );
    // Footprints, left and right in turn, down the middle of the shovelled path.
    float stride = vSnowAlong / 0.72;
    float side = mod( floor( stride ), 2.0 ) * 2.0 - 1.0;
    vec2 foot = vec2( ( vSnowAcross - 0.5 - side * 0.07 ) * 7.0, fract( stride ) - 0.5 );
    float print = 1.0 - smoothstep( 0.18, 0.26, length( foot * vec2( 1.0, 2.6 ) ) );
    float thin = 0.45 * ( 1.0 - print ) * smoothstep( 0.3, 0.6, snowNoise( ground * 2.0 ) );
    cover = max( bank, thin ) * snowCover * facingUp;`;
  }
  if (kind === "lawn") {
    shading += `
    #ifdef GROUND_LAWN
      // On the ground photo, paving has been shovelled: only a thin, broken cover is left.
      cover *= mix( 0.2, 1.0, lawnShare );
    #endif`;
  }
  if (hasDrift) {
    shading += `
    // Snow piled against the foot of the wall, deeper in some places than others.
    float driftTop = 0.25 + 0.55 * snowNoise( ground * 0.6 );
    cover = max( cover, snowCover * ( 1.0 - smoothstep( driftTop - 0.08, driftTop, vSnowWorld.y ) ) );`;
  }
  shading += `
    diffuseColor.rgb = mix( diffuseColor.rgb, snow, cover );
    // Fresh snow catches the light in tiny sparkles that come and go.
    float sparkle = step( 0.9975, snowHash( floor( vSnowWorld * 28.0 ) + floor( snowTime * 4.0 ) * 0.37 ) );
    totalEmissiveRadiance += vec3( 1.4 ) * sparkle * cover * facingUp;`;
  return shading;
}

/** How much darker the corners of the picture are, from 0 to 1. */
const VIGNETTE_STRENGTH = 0.28;

export interface WorldWeather {
  /** The sky dome, drawn behind everything and kept centred on the camera. */
  sky: Mesh;
  /** Rain, splashes and snow, kept round the camera. */
  particles: Group;
  /** The colour grading step, drawn last over the finished picture. */
  grading: ShaderPass;
  /** Lets snow settle on the upward faces of everything under a part of the scene. */
  addSnowTo(root: Object3D): void;
  /**
   * Shows a weather look: sky, stars, grading, rain, snow and snow cover. `pixelRatio` is how
   * many pixels the picture has for each screen point, which sets how big stars are drawn.
   */
  apply(look: WeatherLook, time: number, cameraPosition: Vector3, pixelRatio: number): void;
}

/**
 * The sky: the photographed sky, turned to match the sun, blended towards a plain colour,
 * with the night sky (city glow, Milky Way and moon) over it on a clear night.
 */
function createSky(photo: Texture, turn: number): Mesh {
  const material = new ShaderMaterial({
    uniforms: {
      skyPhoto: { value: photo },
      turn: { value: turn },
      skyColor: { value: new Color() },
      photoShare: { value: 1 },
      nightSky: { value: 0 },
      cityGlow: { value: new Color() },
      moonDirection: { value: MOON_DIRECTION },
      milkyWayPole: { value: MILKY_WAY_POLE },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        // Always at the far end of the view, behind everything.
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      uniform sampler2D skyPhoto;
      uniform float turn;
      uniform vec3 skyColor;
      uniform float photoShare;
      varying vec3 vDirection;
      ${NIGHT_SKY_GLSL}
      void main() {
        vec3 direction = normalize( vDirection );
        // The photo is turned so its sun matches the scene's: look it up the other way round.
        float c = cos( -turn );
        float s = sin( -turn );
        vec3 turned = vec3( c * direction.x + s * direction.z, direction.y, -s * direction.x + c * direction.z );
        vec2 uv = vec2(
          atan( turned.z, turned.x ) / ( 2.0 * 3.14159265 ) + 0.5,
          asin( clamp( turned.y, -1.0, 1.0 ) ) / 3.14159265 + 0.5 );
        vec3 photo = texture2D( skyPhoto, uv ).rgb;
        vec3 colour = mix( skyColor, photo, photoShare );
        if ( nightSky > 0.001 ) {
          colour += drawNightSky( direction );
        }
        gl_FragColor = vec4( colour, 1.0 );
      }`,
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new Mesh(new SphereGeometry(SKY_RADIUS_METERS, 32, 16), material);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

/** A random number for each particle and each of its values, the same on every visit. */
function seeds(count: number, perParticle: number, verticesEach: number): Float32Array {
  const values = new Float32Array(count * verticesEach * perParticle);
  for (let particle = 0; particle < count; particle += 1) {
    for (let value = 0; value < perParticle; value += 1) {
      const random = steadyRandom(particle, 200 + value);
      for (let vertex = 0; vertex < verticesEach; vertex += 1) {
        values[(particle * verticesEach + vertex) * perParticle + value] = random;
      }
    }
  }
  return values;
}

/**
 * Wraps a seed into a box round the camera, so particles stay put in the world as the camera
 * moves and the ones left behind come back in front.
 */
const WRAP_ROUND_CAMERA = `
  vec3 wrapRoundCamera( vec3 inBox, vec3 box ) {
    return vec3(
      cameraPosition.x + mod( inBox.x - cameraPosition.x, box.x ) - box.x * 0.5,
      inBox.y,
      cameraPosition.z + mod( inBox.z - cameraPosition.z, box.z ) - box.z * 0.5 );
  }`;

/** Rain: streaks falling through a box round the camera, fewer of them in lighter rain. */
function createRain(): LineSegments {
  const geometry = new BufferGeometry();
  // Each drop is a short line: a top and a bottom end.
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(new Float32Array(RAIN_DROPS * 2 * 3), 3),
  );
  geometry.setAttribute("seed", new Float32BufferAttribute(seeds(RAIN_DROPS, 4, 2), 4));
  const ends = new Float32Array(RAIN_DROPS * 2);
  for (let drop = 0; drop < RAIN_DROPS; drop += 1) {
    ends[drop * 2 + 1] = 1;
  }
  geometry.setAttribute("end", new Float32BufferAttribute(ends, 1));
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: 0 } },
    vertexShader: `
      attribute vec4 seed;
      attribute float end;
      uniform float time;
      uniform float amount;
      varying float vShown;
      ${WRAP_ROUND_CAMERA}
      void main() {
        vec3 box = vec3( ${RAIN_BOX.join(".0, ")}.0 );
        vec3 inBox = seed.xyz * box;
        inBox.y = cameraPosition.y - 12.0 + mod( inBox.y - time * ${RAIN_FALL_METERS_PER_SECOND}.0, box.y );
        vec3 world = wrapRoundCamera( inBox, box );
        // A streak, leaning a little with the wind.
        world += vec3( 0.06, 0.75, 0.0 ) * end;
        vShown = step( seed.w, amount );
        gl_Position = projectionMatrix * viewMatrix * vec4( world, 1.0 );
      }`,
    fragmentShader: `
      varying float vShown;
      void main() {
        if ( vShown < 0.5 ) discard;
        gl_FragColor = vec4( 0.75, 0.8, 0.88, 0.32 );
      }`,
    transparent: true,
    depthWrite: false,
  });
  const rain = new LineSegments(geometry, material);
  rain.frustumCulled = false;
  return rain;
}

/** Splashes: little rings flicking up off the ground round the camera while it rains. */
function createSplashes(): Points {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(SPLASHES * 3), 3));
  geometry.setAttribute("seed", new Float32BufferAttribute(seeds(SPLASHES, 4, 1), 4));
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: 0 } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time;
      uniform float amount;
      varying float vLife;
      ${WRAP_ROUND_CAMERA}
      void main() {
        vec3 box = vec3( ${SPLASH_REACH_METERS * 2}.0, 1.0, ${SPLASH_REACH_METERS * 2}.0 );
        vec3 world = wrapRoundCamera( vec3( seed.x * box.x, 0.18, seed.z * box.z ), box );
        // Each splash lives for a quarter of its cycle, at its own time.
        float phase = fract( time * 1.6 + seed.y );
        vLife = phase < 0.25 ? phase * 4.0 : -1.0;
        vLife *= step( seed.w, amount );
        vec4 inView = viewMatrix * vec4( world, 1.0 );
        gl_PointSize = vLife > 0.0 ? ( 10.0 + 22.0 * vLife ) / max( 1.0, -inView.z ) * 6.0 : 0.0;
        gl_Position = projectionMatrix * inView;
      }`,
    fragmentShader: `
      varying float vLife;
      void main() {
        if ( vLife <= 0.0 ) discard;
        float reach = length( gl_PointCoord - 0.5 );
        if ( reach > 0.5 || reach < 0.32 ) discard;
        gl_FragColor = vec4( 0.8, 0.85, 0.92, 0.5 * ( 1.0 - vLife ) );
      }`,
    transparent: true,
    depthWrite: false,
  });
  const splashes = new Points(geometry, material);
  splashes.frustumCulled = false;
  return splashes;
}

/** Snow: soft flakes drifting down through a box round the camera. */
function createSnow(): Points {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(new Float32Array(SNOWFLAKES * 3), 3),
  );
  geometry.setAttribute("seed", new Float32BufferAttribute(seeds(SNOWFLAKES, 4, 1), 4));
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, amount: { value: 0 } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time;
      uniform float amount;
      varying float vShown;
      ${WRAP_ROUND_CAMERA}
      void main() {
        vec3 box = vec3( ${SNOW_BOX.join(".0, ")}.0 );
        vec3 inBox = seed.xyz * box;
        inBox.y = cameraPosition.y - 8.0 + mod( inBox.y - time * ${SNOW_FALL_METERS_PER_SECOND}, box.y );
        // Each flake sways from side to side as it falls.
        inBox.x += sin( time * 0.7 + seed.w * 40.0 ) * 0.8;
        inBox.z += cos( time * 0.5 + seed.y * 40.0 ) * 0.8;
        vec3 world = wrapRoundCamera( inBox, box );
        vShown = step( seed.w, amount );
        vec4 inView = viewMatrix * vec4( world, 1.0 );
        gl_PointSize = vShown * ( 2.0 + seed.y * 3.0 ) * 24.0 / max( 1.0, -inView.z );
        gl_Position = projectionMatrix * inView;
      }`,
    fragmentShader: `
      varying float vShown;
      void main() {
        if ( vShown < 0.5 ) discard;
        float reach = length( gl_PointCoord - 0.5 );
        if ( reach > 0.5 ) discard;
        gl_FragColor = vec4( ${SNOW_COLOR}, 0.9 * ( 1.0 - reach * 2.0 ) );
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const snow = new Points(geometry, material);
  snow.frustumCulled = false;
  return snow;
}

/** Colour grading over the finished picture: a tint, how colourful, how contrasty. */
function createGrading(): ShaderPass {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      tint: { value: new Color(1, 1, 1) },
      saturation: { value: 1 },
      contrast: { value: 1 },
      vignette: { value: VIGNETTE_STRENGTH },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec3 tint;
      uniform float saturation;
      uniform float contrast;
      uniform float vignette;
      varying vec2 vUv;
      void main() {
        vec4 picture = texture2D( tDiffuse, vUv );
        vec3 color = picture.rgb * tint;
        float grey = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
        color = mix( vec3( grey ), color, saturation );
        color = ( color - 0.5 ) * contrast + 0.5;
        // A light vignette: the corners a little darker, as through a camera lens.
        float fromMiddle = length( ( vUv - 0.5 ) * vec2( 1.3, 1.0 ) );
        color *= 1.0 - vignette * smoothstep( 0.35, 0.85, fromMiddle );
        gl_FragColor = vec4( clamp( color, 0.0, 1.0 ), picture.a );
      }`,
  });
}

export function createWorldWeather(skyPhoto: Texture, skyTurn: number): WorldWeather {
  const sky = createSky(skyPhoto, skyTurn);
  const rain = createRain();
  const splashes = createSplashes();
  const snow = createSnow();
  const stars = createStars();
  const particles = new Group();
  particles.add(rain, splashes, snow, stars.points);
  const grading = createGrading();
  const snowCover = { value: 0 };
  const snowTime = { value: 0 };
  const skyMaterial = sky.material as ShaderMaterial;
  const rainMaterials = [rain.material, splashes.material] as ShaderMaterial[];
  const snowMaterial = snow.material as ShaderMaterial;

  return {
    sky,
    particles,
    grading,

    addSnowTo(root) {
      root.traverse((part) => {
        if (!(part instanceof Mesh) || !(part.material instanceof MeshStandardMaterial)) {
          return;
        }
        const material = part.material;
        if (material.userData.hasSnow) {
          return;
        }
        material.userData.hasSnow = true;
        // Roads are kept clearer, as ploughs and traffic keep them.
        const share = (material.userData.snowShare as number | undefined) ?? 1;
        const kind = (material.userData.snowKind as SnowKind | undefined) ?? "plain";
        const hasDrift = material.userData.snowDrift === true;
        const patchiness = SNOW_PATCHINESS[kind];
        const previous = material.onBeforeCompile;
        const previousKey = material.customProgramCacheKey.bind(material);
        material.onBeforeCompile = (shader, renderer) => {
          previous.call(material, shader, renderer);
          shader.uniforms.snowCover = snowCover;
          shader.uniforms.snowTime = snowTime;
          const isStreet = kind === "road" || kind === "path";
          shader.vertexShader = shader.vertexShader
            .replace(
              "#include <common>",
              `#include <common>
              varying vec3 vSnowWorld;
              ${isStreet ? "attribute float snowAcross;\nattribute float snowAlong;\nvarying float vSnowAcross;\nvarying float vSnowAlong;" : ""}`,
            )
            .replace(
              "#include <begin_vertex>",
              `#include <begin_vertex>
              {
                vec4 snowWorld = vec4( transformed, 1.0 );
                #ifdef USE_INSTANCING
                  snowWorld = instanceMatrix * snowWorld;
                #endif
                vSnowWorld = ( modelMatrix * snowWorld ).xyz;
                ${isStreet ? "vSnowAcross = snowAcross;\nvSnowAlong = snowAlong;" : ""}
              }`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              "#include <common>",
              `#include <common>
              uniform float snowCover;
              uniform float snowTime;
              varying vec3 vSnowWorld;
              ${isStreet ? "varying float vSnowAcross;\nvarying float vSnowAlong;" : ""}
              ${SNOW_GLSL}`,
            )
            .replace(
              "#include <emissivemap_fragment>",
              `#include <emissivemap_fragment>
              if ( snowCover > 0.01 ) {
                ${snowShading(kind, share, patchiness, hasDrift)}
              }`,
            );
        };
        material.customProgramCacheKey = () =>
          `${previousKey()}|snow ${share} ${kind} ${hasDrift}|${previous.toString()}`;
        material.needsUpdate = true;
      });
    },

    apply(look, time, cameraPosition, pixelRatio) {
      sky.position.copy(cameraPosition);
      (skyMaterial.uniforms.skyColor.value as Color).setRGB(...look.skyColor);
      skyMaterial.uniforms.photoShare.value = look.skyPhoto;
      // The night sky only comes out once the day sky has nearly gone, not over a blue sky.
      const starsShowing = look.stars ** 3;
      skyMaterial.uniforms.nightSky.value = starsShowing;
      // The city's glow is the haze lit from below, so near the horizon the sky meets the haze.
      (skyMaterial.uniforms.cityGlow.value as Color)
        .setRGB(...look.hazeColor)
        .multiplyScalar(CITY_GLOW_OVER_HAZE);
      const seconds = time / 1000;
      stars.update(cameraPosition, seconds, starsShowing, pixelRatio);
      for (const material of rainMaterials) {
        material.uniforms.time.value = seconds;
        material.uniforms.amount.value = look.rain;
      }
      snowMaterial.uniforms.time.value = seconds;
      snowMaterial.uniforms.amount.value = look.snowfall;
      rain.visible = look.rain > 0.01;
      splashes.visible = look.rain > 0.01;
      snow.visible = look.snowfall > 0.01;
      snowCover.value = look.snowCover;
      snowTime.value = seconds;
      (grading.uniforms.tint.value as Color).setRGB(...look.gradeTint);
      grading.uniforms.saturation.value = look.saturation;
      grading.uniforms.contrast.value = look.contrast;
    },
  };
}
