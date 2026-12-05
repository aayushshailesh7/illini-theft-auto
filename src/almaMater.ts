import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  type Material,
  type MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { LngLat } from "./geo";

/**
 * Lorado Taft's Alma Mater (1929), as OpenStreetMap places it (node 634161668, "Alma Mater",
 * tourism=artwork): in Alma Mater Plaza at the south-east corner of Green and Wright Streets,
 * about 37 m north of Altgeld Hall, 40 m east of Wright Street and 44 m south of Green Street's
 * middle. She faces north, towards Green Street, with Altgeld behind her.
 */
export const ALMA_MATER = {
  location: { lng: -88.2283981, lat: 40.1099161 } satisfies LngLat,
  /** Compass heading she faces, clockwise from north. */
  facingDegrees: 0,
  /** The granite base's lower step: metres across (east to west) and deep (north to south). */
  baseWidth: 5.2,
  baseDepth: 3.8,
  /** The top of the bronze above the ground, for a helicopter coming down on it. */
  topMeters: 5.6,
};

/** The granite base's outline, as flat [east, north, ...] metres from the statue's middle. */
export function almaMaterOutline(): number[] {
  const halfWidth = ALMA_MATER.baseWidth / 2;
  const halfDepth = ALMA_MATER.baseDepth / 2;
  return [
    -halfWidth,
    -halfDepth,
    halfWidth,
    -halfDepth,
    halfWidth,
    halfDepth,
    -halfWidth,
    halfDepth,
    -halfWidth,
    -halfDepth,
  ];
}

/** How high the two granite steps are, and the bronze's footing on top of them. */
const LOWER_STEP_METERS = 0.4;
const UPPER_STEP_METERS = 0.95;
const PLINTH_TOP = LOWER_STEP_METERS + UPPER_STEP_METERS;

/** Collects shapes for one material, then makes them one mesh: one draw call for the lot. */
function createPartList() {
  const parts: BufferGeometry[] = [];
  const add = (geometry: BufferGeometry, matrix: Matrix4): void => {
    const placed = geometry.index ? geometry.toNonIndexed() : geometry;
    placed.applyMatrix4(matrix);
    // Only what every shape has, so they can be merged.
    for (const name of Object.keys(placed.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "uv") {
        placed.deleteAttribute(name);
      }
    }
    parts.push(placed);
  };
  return {
    add,
    /** A shape placed at a point, turned and stretched. */
    at(
      geometry: BufferGeometry,
      position: [number, number, number],
      rotation = new Quaternion(),
      scale: [number, number, number] = [1, 1, 1],
    ): void {
      add(
        geometry,
        new Matrix4().compose(new Vector3(...position), rotation, new Vector3(...scale)),
      );
    },
    /** A limb: a capsule running from one point to another. */
    limb(from: [number, number, number], to: [number, number, number], radius: number): void {
      const start = new Vector3(...from);
      const end = new Vector3(...to);
      const length = start.distanceTo(end);
      const turn = new Quaternion().setFromUnitVectors(
        new Vector3(0, 1, 0),
        end.clone().sub(start).normalize(),
      );
      const middle = start.add(end).multiplyScalar(0.5);
      add(
        new CapsuleGeometry(radius, Math.max(0.01, length - radius * 2), 4, 10),
        new Matrix4().compose(middle, turn, new Vector3(1, 1, 1)),
      );
    },
    merged(): BufferGeometry {
      const geometry = mergeGeometries(parts);
      if (!geometry) {
        throw new Error("The Alma Mater's parts could not be put together.");
      }
      return geometry;
    },
  };
}

type Parts = ReturnType<typeof createPartList>;

/**
 * A draped standing figure: a robe turned on a lathe from hem to shoulders, flaring at the
 * feet, with a head, a neck and hair gathered at the back. `height` is to the top of the head.
 */
function addRobedFigure(
  parts: Parts,
  at: [number, number, number],
  height: number,
  options: { hemRadius: number; shoulderRadius: number; facing?: number },
): void {
  const scale = height / 2;
  // Radius against height, from the ground to the neck, for a standing figure in a long robe.
  const profile = [
    [options.hemRadius * 1.08, 0],
    [options.hemRadius, 0.06],
    [options.hemRadius * 0.82, 0.35],
    [options.shoulderRadius * 0.95, 0.85],
    [options.shoulderRadius * 0.78, 1.05],
    [options.shoulderRadius * 0.86, 1.35],
    [options.shoulderRadius, 1.6],
    [options.shoulderRadius * 0.55, 1.68],
    [0.001, 1.7],
  ].map(([radius, up]) => new Vector2(radius, up * scale));
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), options.facing ?? 0);
  // Flattened front to back, as a body is.
  parts.at(new LatheGeometry(profile, 18), at, turn, [1, 1, 0.72]);
  const neckTop = at[1] + 1.78 * scale;
  parts.at(new CylinderGeometry(0.05 * scale, 0.06 * scale, 0.12 * scale, 10), [
    at[0],
    at[1] + 1.72 * scale,
    at[2],
  ]);
  parts.at(
    new SphereGeometry(0.11 * scale, 14, 10),
    [at[0], neckTop + 0.08 * scale, at[2]],
    turn,
    [0.9, 1.08, 1],
  );
  // Hair drawn back into a knot.
  const back = new Vector3(0, 0, 0.08 * scale).applyQuaternion(turn);
  parts.at(new SphereGeometry(0.065 * scale, 10, 8), [
    at[0] + back.x,
    neckTop + 0.1 * scale,
    at[2] + back.z,
  ]);
}

/**
 * Alma Mater herself: a robed woman risen from her chair, arms held wide in welcome, with
 * long sleeves hanging from them. `at` is the middle of her feet.
 */
function addAlma(parts: Parts, at: [number, number, number]): void {
  const height = 3.4;
  const scale = height / 2;
  addRobedFigure(parts, at, height, { hemRadius: 0.5, shoulderRadius: 0.27 });
  const shoulderY = at[1] + 1.58 * scale;
  for (const side of [-1, 1]) {
    const shoulder: [number, number, number] = [at[0] + side * 0.27, shoulderY, at[2]];
    // Upper arms out and a little forward, forearms rising, hands open towards the viewer.
    const elbow: [number, number, number] = [at[0] + side * 0.78, shoulderY + 0.05, at[2] - 0.2];
    const hand: [number, number, number] = [at[0] + side * 1.22, shoulderY + 0.22, at[2] - 0.38];
    parts.limb(shoulder, elbow, 0.075);
    parts.limb(elbow, hand, 0.06);
    parts.at(new SphereGeometry(0.075, 10, 8), hand, new Quaternion(), [1, 0.45, 1.2]);
    // The sleeve hanging in folds from the arm.
    const sleeve = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), side * -0.12);
    parts.at(
      new BoxGeometry(0.62, 0.75, 0.05),
      [at[0] + side * 0.75, shoulderY - 0.35, at[2] - 0.17],
      sleeve,
    );
  }
  // A mantle over the shoulders, falling down her back.
  parts.at(
    new BoxGeometry(0.75, 1.9, 0.12),
    [at[0], at[1] + 1.55, at[2] + 0.3],
    new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.12),
  );
}

/** The great chair Alma rises from: a seat, arms with scrolled ends, and a tall back. */
function addThrone(parts: Parts, at: [number, number, number]): void {
  const [x, y, z] = at;
  parts.at(new BoxGeometry(2.1, 0.75, 1.0), [x, y + 0.375, z]);
  parts.at(new BoxGeometry(2.3, 2.3, 0.28), [x, y + 1.15, z + 0.52]);
  // The back's top rail, rounded, which Learning and Labor reach across.
  parts.at(
    new CylinderGeometry(0.17, 0.17, 2.4, 14),
    [x, y + 2.32, z + 0.52],
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2),
  );
  for (const side of [-1, 1]) {
    parts.at(new BoxGeometry(0.22, 0.5, 1.1), [x + side * 1.0, y + 1.0, z - 0.02]);
    parts.at(
      new CylinderGeometry(0.17, 0.17, 0.26, 14),
      [x + side * 1.0, y + 1.22, z - 0.58],
      new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2),
    );
  }
}

/**
 * Learning, modelled on the Lemnia Athena: a robed woman standing behind the chair, turned
 * a little towards Labor, her near hand reaching over the chair's back to his.
 */
function addLearning(parts: Parts, at: [number, number, number], meet: [number, number, number]) {
  const height = 3.0;
  const scale = height / 2;
  addRobedFigure(parts, at, height, { hemRadius: 0.42, shoulderRadius: 0.25, facing: -0.35 });
  const shoulderY = at[1] + 1.58 * scale;
  const near: [number, number, number] = [at[0] + 0.24, shoulderY, at[2] - 0.05];
  const elbow: [number, number, number] = [at[0] + 0.55, shoulderY - 0.35, at[2] - 0.35];
  parts.limb(near, elbow, 0.07);
  parts.limb(elbow, meet, 0.058);
  // The other arm held down at her side, a fold of robe over it.
  const far: [number, number, number] = [at[0] - 0.24, shoulderY, at[2]];
  parts.limb(far, [at[0] - 0.34, shoulderY - 0.85, at[2] - 0.05], 0.07);
}

/**
 * Labor: a sturdier man in work clothes, bare-armed in a sleeveless shirt with an apron,
 * standing behind the chair on the other side, his hand clasping Learning's over its back.
 */
function addLabor(parts: Parts, at: [number, number, number], meet: [number, number, number]) {
  const [x, y, z] = at;
  const hip = y + 1.0;
  // Legs in trousers, set apart, and boots.
  for (const side of [-1, 1]) {
    parts.limb([x + side * 0.14, y + 0.12, z], [x + side * 0.12, hip, z], 0.12);
    parts.at(new BoxGeometry(0.2, 0.14, 0.34), [x + side * 0.14, y + 0.07, z - 0.06]);
  }
  // A broad chest narrowing to the waist, and the leather apron hanging in front.
  parts.at(
    new CylinderGeometry(0.33, 0.24, 0.85, 14),
    [x, hip + 0.45, z],
    new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.35),
    [1, 1, 0.68],
  );
  parts.at(new BoxGeometry(0.5, 0.9, 0.05), [x, hip + 0.05, z - 0.2]);
  const shoulderY = hip + 0.82;
  parts.at(new CylinderGeometry(0.075, 0.085, 0.14, 10), [x, shoulderY + 0.06, z]);
  parts.at(
    new SphereGeometry(0.14, 14, 10),
    [x, shoulderY + 0.25, z],
    new Quaternion(),
    [0.9, 1.05, 1],
  );
  // The near arm reaching over the chair's back; the far one resting on a sledgehammer.
  const near: [number, number, number] = [x - 0.33, shoulderY - 0.02, z - 0.02];
  const elbow: [number, number, number] = [x - 0.62, shoulderY - 0.36, z - 0.32];
  parts.limb(near, elbow, 0.085);
  parts.limb(elbow, meet, 0.07);
  const far: [number, number, number] = [x + 0.33, shoulderY - 0.02, z];
  const hand: [number, number, number] = [x + 0.48, hip - 0.05, z - 0.1];
  parts.limb(far, hand, 0.085);
  parts.limb([x + 0.5, hip - 0.1, z - 0.1], [x + 0.62, y + 0.05, z - 0.18], 0.03);
  parts.at(new BoxGeometry(0.16, 0.14, 0.3), [x + 0.63, y + 0.07, z - 0.18]);
}

/**
 * The whole group on its granite base, built round its middle on the ground and facing north
 * (towards -z in the scene). Bronze is one mesh and granite another.
 */
export function createAlmaMater(materials: { bronze: Material; granite: Material }): Group {
  const granite = createPartList();
  granite.at(new BoxGeometry(ALMA_MATER.baseWidth, LOWER_STEP_METERS, ALMA_MATER.baseDepth), [
    0,
    LOWER_STEP_METERS / 2,
    0,
  ]);
  granite.at(
    new BoxGeometry(ALMA_MATER.baseWidth - 0.6, UPPER_STEP_METERS, ALMA_MATER.baseDepth - 0.6),
    [0, LOWER_STEP_METERS + UPPER_STEP_METERS / 2, 0],
  );
  // A moulded cap round the top of the base.
  granite.at(new BoxGeometry(ALMA_MATER.baseWidth - 0.45, 0.08, ALMA_MATER.baseDepth - 0.45), [
    0,
    PLINTH_TOP - 0.04,
    0,
  ]);

  const bronze = createPartList();
  // A low bronze footing the group stands on.
  bronze.at(new BoxGeometry(3.4, 0.12, 2.3), [0, PLINTH_TOP + 0.06, 0.1]);
  const footing = PLINTH_TOP + 0.12;
  addThrone(bronze, [0, footing, 0.25]);
  addAlma(bronze, [0, footing, -0.55]);
  // Learning and Labor stand behind the chair, their hands meeting over its top rail.
  const meet: [number, number, number] = [0, footing + 2.55, 0.55];
  addLearning(bronze, [-0.75, footing, 1.15], meet);
  addLabor(bronze, [0.75, footing, 1.15], meet);
  bronze.at(new SphereGeometry(0.1, 10, 8), meet);

  const group = new Group();
  for (const [parts, material] of [
    [granite, materials.granite],
    [bronze, materials.bronze],
  ] as const) {
    const mesh = new Mesh(parts.merged(), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.name = "Alma Mater";
  return group;
}

/**
 * Weathered bronze: brown metal with verdigris gathered where rain runs and settles, on tops
 * of folds and in the hollows facing up, and patchy all over, as an outdoor bronze turns.
 */
export function weatherBronze(material: MeshStandardMaterial): void {
  const previous = material.onBeforeCompile;
  // Its own compiled program, not one shared with stone that has the same night lighting.
  material.customProgramCacheKey = () => "weathered-bronze";
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vBronzeWorld;\nvarying vec3 vBronzeNormal;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vBronzeWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vBronzeNormal = normalize( mat3( modelMatrix ) * objectNormal );`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vBronzeWorld;
        varying vec3 vBronzeNormal;
        float bronzeNoise( vec3 p ) {
          return fract( sin( dot( floor( p ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
        }
        float smoothBronzeNoise( vec3 p ) {
          vec3 f = fract( p );
          f = f * f * ( 3.0 - 2.0 * f );
          float a = mix( bronzeNoise( p ), bronzeNoise( p + vec3( 1.0, 0.0, 0.0 ) ), f.x );
          float b = mix( bronzeNoise( p + vec3( 0.0, 1.0, 0.0 ) ), bronzeNoise( p + vec3( 1.0, 1.0, 0.0 ) ), f.x );
          float c = mix( bronzeNoise( p + vec3( 0.0, 0.0, 1.0 ) ), bronzeNoise( p + vec3( 1.0, 0.0, 1.0 ) ), f.x );
          float d = mix( bronzeNoise( p + vec3( 0.0, 1.0, 1.0 ) ), bronzeNoise( p + vec3( 1.0, 1.0, 1.0 ) ), f.x );
          return mix( mix( a, b, f.y ), mix( c, d, f.y ), f.z );
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float rainward = smoothstep( 0.15, 0.85, vBronzeNormal.y );
        float patches = smoothBronzeNoise( vBronzeWorld * 3.1 ) * 0.6
          + smoothBronzeNoise( vBronzeWorld * 9.0 ) * 0.4;
        // Streaks running down from where water gathers.
        float streaks = smoothstep( 0.55, 0.9, smoothBronzeNoise( vec3( vBronzeWorld.x * 14.0, vBronzeWorld.y * 1.2, vBronzeWorld.z * 14.0 ) ) );
        float verdigris = clamp( rainward * 0.8 + patches * 0.5 + streaks * 0.4 - 0.3, 0.0, 1.0 );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.29, 0.47, 0.40 ), verdigris );`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor = mix( roughnessFactor, 0.85, verdigris );`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>
        metalnessFactor = mix( metalnessFactor, 0.15, verdigris );`,
      );
  };
}
