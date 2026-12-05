import {
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three";

/** How dark the middle of a shadow is, from 0 (none) to 1 (black). */
const DARKEST = 0.55;
/** A draw order later than every layer of the streets (see worldStreets.ts). */
const AFTER_STREET_LAYERS = 100;

/**
 * How dark a soft round shadow is at a point, from its middle (0) to its edge (1 and beyond):
 * darkest in the middle, fading smoothly to nothing at the edge, as light creeps in under
 * someone standing.
 */
export function shadowDarkness(fromMiddle: number): number {
  const fade = Math.min(1, Math.max(0, fromMiddle));
  return 1 - fade * fade * (3 - 2 * fade);
}

export interface FootShadows {
  /** One mesh drawing every shadow, to add to the scene. */
  mesh: InstancedMesh;
  /**
   * Puts shadow `index` on the ground at a spot, `width` across and `length` long, turned to
   * a heading in degrees; or hides it, when `spot` is null.
   */
  place(index: number, spot: Vector3 | null, heading: number, width: number, length: number): void;
  /** Call once after placing them all in a frame. */
  update(): void;
}

/**
 * Soft dark patches on the ground under people, where the sky's light cannot reach: contact
 * shadows. They stop people looking as if they float, whatever the sun's shadows are doing,
 * and cost one draw call for all of them.
 */
export function createFootShadows(count: number): FootShadows {
  const material = new MeshBasicMaterial({
    color: "#000000",
    transparent: true,
    opacity: DARKEST,
    depthWrite: false,
    // Drawn just in front of the ground it lies on, without flickering into it.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  // The soft round edge is worked out where it is drawn, the same fade as shadowDarkness:
  // the flat square's corners are at ±0.5, so twice that is 1 at its edge.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFromMiddle;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFromMiddle = position.xz * 2.0;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vFromMiddle;")
      .replace(
        "#include <alphamap_fragment>",
        `#include <alphamap_fragment>
        float fade = clamp( length( vFromMiddle ), 0.0, 1.0 );
        diffuseColor.a *= 1.0 - fade * fade * ( 3.0 - 2.0 * fade );`,
      );
  };
  const mesh = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, count);
  // Shadows lie under people all over the map, so the batch is never skipped as out of view.
  mesh.frustumCulled = false;
  // The streets are layers of see-through surfaces drawn in order, lowest first, without
  // depth; shadows drawn before them would be painted over, so they come after them all.
  mesh.renderOrder = AFTER_STREET_LAYERS;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const size = new Vector3();
  const lifted = new Vector3();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  for (let index = 0; index < count; index += 1) {
    mesh.setMatrixAt(index, hidden);
  }
  return {
    mesh,
    place(index, spot, heading, width, length) {
      if (!spot) {
        mesh.setMatrixAt(index, hidden);
        return;
      }
      turn.setFromAxisAngle(up, (-heading * Math.PI) / 180);
      lifted.copy(spot).setY(spot.y + 0.02);
      mesh.setMatrixAt(index, matrix.compose(lifted, turn, size.set(width, 1, length)));
    },
    update() {
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
