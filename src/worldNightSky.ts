import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import { TUNABLES } from "./tunables";
import { steadyRandom } from "./worldTrees";

/** Stars sit on a sphere this far out, beyond everything on the map but nearer than the sky. */
const STAR_RADIUS_METERS = 5000;
const STARS = TUNABLES.stars.count;
/** More stars crowd along the Milky Way. */
const MILKY_WAY_STARS = TUNABLES.stars.milkyWayCount;
const TWINKLING_SHARE = 0.08;
/**
 * The Milky Way runs round the sky square to this: an arc across the southern sky, rising
 * from the east-south-east to about 30 degrees up in the south-south-west, and down again in
 * the west-north-west, so it is in view from the ground.
 */
export const MILKY_WAY_POLE = new Vector3(0.25, 0.86, -0.44).normalize();
/** The moon: low in the west-north-west, where it is in view from Green Street. */
export const MOON_DIRECTION = new Vector3(-0.83, 0.42, -0.36).normalize();
/** Star colours from hot blue to cool orange, mostly white. */
const STAR_TINTS = ["#a9c4ff", "#cad8ff", "#ffffff", "#ffffff", "#fff4e8", "#ffe2b8", "#ffc796"];

/**
 * The night sky drawn on the sky dome, as GLSL: city glow near the horizon fading upwards,
 * the Milky Way's soft band with dark dust lanes, and the moon with its glow. `nightSky` is
 * how much of it shows, from 0 to 1. Directions are unit vectors in the scene, y up.
 */
export const NIGHT_SKY_GLSL = `
  uniform float nightSky;
  uniform vec3 cityGlow;
  uniform vec3 moonDirection;
  uniform vec3 milkyWayPole;

  float skyHash( vec3 p ) {
    p = fract( p * 0.3183099 + 0.1 );
    p *= 17.0;
    return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
  }

  float skyNoise( vec3 p ) {
    vec3 i = floor( p );
    vec3 f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix(
      mix( mix( skyHash( i ), skyHash( i + vec3( 1, 0, 0 ) ), f.x ),
           mix( skyHash( i + vec3( 0, 1, 0 ) ), skyHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( skyHash( i + vec3( 0, 0, 1 ) ), skyHash( i + vec3( 1, 0, 1 ) ), f.x ),
           mix( skyHash( i + vec3( 0, 1, 1 ) ), skyHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }

  float skyClouds( vec3 p ) {
    float total = 0.0;
    float size = 0.5;
    for ( int octave = 0; octave < 5; octave++ ) {
      total += size * skyNoise( p );
      p *= 2.03;
      size *= 0.5;
    }
    return total;
  }

  vec3 drawNightSky( vec3 direction ) {
    float up = max( direction.y, 0.0 );
    // The city lights up the haze near the horizon, fading quickly upwards.
    float glow = exp( -up * 9.0 ) * 0.9 + exp( -up * 2.5 ) * 0.12;
    vec3 colour = cityGlow * glow;

    // The Milky Way: a soft band, brightest along its middle, broken up by clouds of stars
    // and split by dark lanes of dust. It fades into the city glow near the horizon.
    float across = dot( direction, milkyWayPole );
    float band = exp( -across * across / 0.018 );
    float stars = skyClouds( direction * 5.0 );
    float dust = smoothstep( 0.42, 0.68, skyClouds( direction * 11.0 + 3.7 ) );
    float lane = exp( -pow( across + 0.03 * sin( direction.x * 9.0 ), 2.0 ) / 0.0016 );
    float milky = band * ( 0.35 + stars * 0.9 ) * ( 1.0 - 0.75 * dust * band ) * ( 1.0 - 0.6 * lane );
    float clear = smoothstep( 0.02, 0.3, up ) * ( 1.0 - min( glow, 1.0 ) * 0.8 );
    colour += vec3( 0.55, 0.6, 0.78 ) * milky * ${(0.32 * TUNABLES.stars.milkyWayBand).toFixed(3)} * clear;
    // A warmer glow where the band is thickest, towards the middle of the galaxy.
    colour += vec3( 0.65, 0.5, 0.35 ) * milky * band * ${(0.13 * TUNABLES.stars.milkyWayBand).toFixed(3)} * clear * smoothstep( 0.2, -0.6, direction.x );

    // The moon: a lit disc, a little blotchy like its seas, in a soft glow.
    float toMoon = acos( clamp( dot( direction, moonDirection ), -1.0, 1.0 ) );
    float disc = 1.0 - smoothstep( 0.0155, 0.0175, toMoon );
    float seas = 0.8 + 0.2 * skyClouds( direction * 420.0 );
    colour += vec3( 1.35, 1.32, 1.22 ) * 2.0 * disc * seas;
    colour += vec3( 0.55, 0.6, 0.75 ) * ( exp( -toMoon * 45.0 ) * 0.22 + exp( -toMoon * 6.0 ) * 0.05 );
    return colour * nightSky;
  }
`;

export interface Stars {
  points: Points;
  /**
   * Keeps the stars round the camera and twinkling. `amount` is how much they show, from 0
   * to 1, and `pixelRatio` how many pixels the picture has for each screen point.
   */
  update(cameraPosition: Vector3, seconds: number, amount: number, pixelRatio: number): void;
}

/** A random direction in the sky, above or just below the horizon. */
function directionAt(star: number, salt: number): Vector3 {
  const height = steadyRandom(star, salt) * 1.08 - 0.08;
  const around = steadyRandom(star, salt + 1) * Math.PI * 2;
  const flat = Math.sqrt(1 - height * height);
  return new Vector3(Math.cos(around) * flat, height, Math.sin(around) * flat);
}

/** A direction near the Milky Way's middle, for the stars crowding along it. */
function milkyWayDirection(star: number): Vector3 {
  const side = new Vector3(0, 1, 0).cross(MILKY_WAY_POLE).normalize();
  const other = MILKY_WAY_POLE.clone().cross(side);
  const around = steadyRandom(star, 31) * Math.PI * 2;
  // Spread either side of the band's middle, thickest in the middle.
  const offset = (steadyRandom(star, 32) + steadyRandom(star, 33) - 1) * 0.16;
  return side
    .multiplyScalar(Math.cos(around))
    .add(other.multiplyScalar(Math.sin(around)))
    .addScaledVector(MILKY_WAY_POLE, offset)
    .normalize();
}

/**
 * Thousands of stars: most faint, a few bright, mostly white with some blue and orange, a
 * few twinkling. They fade out towards the horizon, where the city's glow drowns them.
 */
export function createStars(): Stars {
  const count = STARS + MILKY_WAY_STARS;
  const positions: number[] = [];
  const colors: number[] = [];
  const sizes: number[] = [];
  const twinkles: number[] = [];
  const tint = new Color();
  for (let star = 0; star < count; star += 1) {
    const direction = star < STARS ? directionAt(star, 11) : milkyWayDirection(star);
    positions.push(...direction.multiplyScalar(STAR_RADIUS_METERS).toArray());
    // Brightness falls off steeply, as real star magnitudes do: a few bright, many faint.
    const brightness = (0.5 + 3.2 * steadyRandom(star, 14) ** 7) * TUNABLES.stars.brightness;
    tint.set(STAR_TINTS[Math.floor(steadyRandom(star, 15) * STAR_TINTS.length)]);
    colors.push(tint.r * brightness, tint.g * brightness, tint.b * brightness);
    sizes.push(1.1 + 2.4 * steadyRandom(star, 16) ** 5 + brightness * 0.35);
    // Twinkling stars have a speed and a starting point; the rest have speed 0.
    const isTwinkling = steadyRandom(star, 17) < TWINKLING_SHARE;
    twinkles.push(
      isTwinkling ? 1.5 + steadyRandom(star, 18) * 3 : 0,
      steadyRandom(star, 19) * 6.28,
    );
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("size", new Float32BufferAttribute(sizes, 1));
  geometry.setAttribute("twinkle", new Float32BufferAttribute(twinkles, 2));
  const material = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      amount: { value: 0 },
      pixelRatio: { value: 1 },
    },
    vertexShader: `
      attribute vec3 color;
      attribute float size;
      attribute vec2 twinkle;
      uniform float time;
      uniform float amount;
      uniform float pixelRatio;
      varying vec3 vColor;
      void main() {
        vec3 direction = normalize( position );
        // Faint near the horizon, where the haze and the city's glow wash them out.
        float clear = smoothstep( -0.02, 0.35, direction.y );
        float shimmer = twinkle.x > 0.0 ? 0.55 + 0.45 * sin( time * twinkle.x + twinkle.y ) : 1.0;
        vColor = color * clear * shimmer * amount;
        gl_PointSize = size * pixelRatio * ( 0.6 + 0.4 * clear );
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        // At the far end of the view, behind everything, like the sky: never cut off by how
        // far the camera draws.
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        // A soft round point, brightest in the middle.
        float fromMiddle = length( gl_PointCoord - 0.5 ) * 2.0;
        float light = exp( -fromMiddle * fromMiddle * 4.0 );
        gl_FragColor = vec4( vColor * light, 1.0 );
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    update(cameraPosition, seconds, amount, pixelRatio) {
      points.position.copy(cameraPosition);
      points.visible = amount > 0.01;
      material.uniforms.time.value = seconds;
      material.uniforms.amount.value = amount;
      material.uniforms.pixelRatio.value = pixelRatio;
    },
  };
}
