import {
  Box3,
  BufferGeometry,
  Mesh,
  Sphere,
  Uint32BufferAttribute,
  Vector3,
  type Object3D,
} from "three";

/** Meshes with fewer triangles than this are cheap to draw whole and are left as they are. */
const SMALLEST_SPLIT_TRIANGLES = 4000;

/**
 * Splits big meshes that cover the whole map into pieces, one per square of the map, so the
 * pieces off screen or past the furthest distance drawn are skipped, by the camera and by the
 * shadows and reflections alike. Each piece shares its mesh's vertices and material (nothing
 * is copied to the graphics card twice) and draws only its own square's triangles.
 *
 * The pieces become children of the original mesh, which stops being drawn itself but stays
 * where it was, so whatever shows, hides or moves it still does the same to its pieces.
 * Squares are measured in the mesh's own coordinates.
 */
export function splitIntoChunks(root: Object3D, cellMeters: number): Chunks {
  const reachable: { piece: Mesh; centre: Vector3; radius: number; reach: number }[] = [];
  const meshes: Mesh[] = [];
  root.traverse((part) => {
    if (
      part instanceof Mesh &&
      !("isInstancedMesh" in part) &&
      !("isSkinnedMesh" in part) &&
      !Array.isArray(part.material) &&
      part.geometry.groups.length === 0 &&
      Object.keys(part.geometry.morphAttributes).length === 0
    ) {
      meshes.push(part);
    }
  });
  for (const mesh of meshes) {
    // Details only drawn near the camera are cut finer, so the near ones can be told apart.
    const reach = mesh.userData.reachMeters as number | undefined;
    const pieces = chunkGeometry(mesh.geometry, reach === undefined ? cellMeters : reach / 2);
    if (pieces.length < 2) {
      continue;
    }
    for (const geometry of pieces) {
      const piece = new Mesh(geometry, mesh.material);
      piece.castShadow = mesh.castShadow;
      piece.receiveShadow = mesh.receiveShadow;
      piece.renderOrder = mesh.renderOrder;
      piece.layers.mask = mesh.layers.mask;
      piece.userData = mesh.userData;
      mesh.add(piece);
      if (reach !== undefined && geometry.boundingSphere) {
        const { center, radius } = geometry.boundingSphere;
        reachable.push({ piece, centre: center, radius, reach });
      }
    }
    // The whole mesh is no longer drawn by any camera; its pieces are.
    mesh.layers.disableAll();
  }
  return {
    showNear(camera) {
      for (const { piece, centre, radius, reach } of reachable) {
        piece.visible = centre.distanceTo(camera) - radius < reach;
      }
    },
  };
}

export interface Chunks {
  /** Shows the pieces of near-only details within their reach of the camera, hiding the rest. */
  showNear(camera: Vector3): void;
}

/**
 * The pieces of a geometry, one per square of the map that its triangles' middles fall in,
 * each sharing the geometry's vertices with an index of its own triangles and bounds of its
 * own. A geometry in fewer than two squares, or too small to be worth it, gives no pieces.
 */
export function chunkGeometry(geometry: BufferGeometry, cellMeters: number): BufferGeometry[] {
  const position = geometry.getAttribute("position");
  if (!position) {
    return [];
  }
  const index = geometry.getIndex();
  const triangles = (index ? index.count : position.count) / 3;
  if (triangles < SMALLEST_SPLIT_TRIANGLES) {
    return [];
  }
  const vertexAt = (corner: number): number => (index ? index.getX(corner) : corner);
  const byCell = new Map<string, number[]>();
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const [a, b, c] = [
      vertexAt(triangle * 3),
      vertexAt(triangle * 3 + 1),
      vertexAt(triangle * 3 + 2),
    ];
    const x = (position.getX(a) + position.getX(b) + position.getX(c)) / 3;
    const z = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
    const key = `${Math.floor(x / cellMeters)},${Math.floor(z / cellMeters)}`;
    let corners = byCell.get(key);
    if (!corners) {
      corners = [];
      byCell.set(key, corners);
    }
    corners.push(a, b, c);
  }
  if (byCell.size < 2) {
    return [];
  }
  const corner = new Vector3();
  return [...byCell.values()].map((corners) => {
    const piece = new BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      piece.setAttribute(name, attribute);
    }
    piece.setIndex(new Uint32BufferAttribute(corners, 1));
    // Bounds of this piece's own triangles: the shared vertices span the whole map.
    const box = new Box3();
    for (const vertex of corners) {
      box.expandByPoint(corner.fromBufferAttribute(position, vertex));
    }
    piece.boundingBox = box;
    piece.boundingSphere = box.getBoundingSphere(new Sphere());
    return piece;
  });
}
