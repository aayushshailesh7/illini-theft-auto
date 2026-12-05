import { BufferGeometry, Float32BufferAttribute, type Color } from "three";

/** The numbers that make up one mesh, gathered before it is handed to the graphics card. */
export interface MeshData {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
  /** A colour for every vertex, if the mesh's parts differ in colour; empty otherwise. */
  colors: number[];
}

export function emptyMeshData(): MeshData {
  return { positions: [], normals: [], uvs: [], indices: [], colors: [] };
}

/** Colours every vertex added since `firstVertex`, so one mesh can hold parts of many colours. */
export function paintFrom(data: MeshData, firstVertex: number, color: Color): void {
  for (let vertex = firstVertex; vertex < data.positions.length / 3; vertex += 1) {
    data.colors.push(color.r, color.g, color.b);
  }
}

export function toGeometry(data: MeshData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(data.normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(data.uvs, 2));
  geometry.setIndex(data.indices);
  if (data.colors.length > 0 && data.colors.length === data.positions.length) {
    geometry.setAttribute("color", new Float32BufferAttribute(data.colors, 3));
  }
  return geometry;
}

/**
 * Adds an upright rectangle facing a given way. `from` and `to` are its bottom corners on the
 * ground plan; `outward` is the way it faces, as [east, north]. Texture coordinates are in
 * metres, so photo-scanned surfaces appear at their real size.
 */
export function addPanel(
  data: MeshData,
  from: [number, number],
  to: [number, number],
  bottom: number,
  top: number,
  outward: [number, number],
  alongStart = 0,
): void {
  const [east0, north0] = from;
  const [east1, north1] = to;
  const length = Math.hypot(east1 - east0, north1 - north0);
  const firstVertex = data.positions.length / 3;
  // The scene's x axis points east and its z axis points south, so north is minus z.
  data.positions.push(
    east0,
    bottom,
    -north0,
    east1,
    bottom,
    -north1,
    east1,
    top,
    -north1,
    east0,
    top,
    -north0,
  );
  for (let corner = 0; corner < 4; corner += 1) {
    data.normals.push(outward[0], 0, -outward[1]);
  }
  data.uvs.push(
    alongStart,
    bottom,
    alongStart + length,
    bottom,
    alongStart + length,
    top,
    alongStart,
    top,
  );
  // Corners in the order that makes the front face point outward.
  const facesOutward = (east1 - east0) * outward[1] - (north1 - north0) * outward[0] < 0;
  if (facesOutward) {
    data.indices.push(
      firstVertex,
      firstVertex + 1,
      firstVertex + 2,
      firstVertex,
      firstVertex + 2,
      firstVertex + 3,
    );
  } else {
    data.indices.push(
      firstVertex,
      firstVertex + 2,
      firstVertex + 1,
      firstVertex,
      firstVertex + 3,
      firstVertex + 2,
    );
  }
}

/**
 * Points the last upright rectangle added by `addPanel` at an area of a picture, so the
 * picture reads the right way round from outside, whichever way the wall was walked.
 */
export function showPictureOnPanel(
  data: MeshData,
  area: { left: number; right: number; bottom: number; top: number },
  along: number[],
  outward: [number, number],
): void {
  // addPanel's first corner is on a viewer's left when outward is to the right of the way along.
  const isOutwardOnRight = along[1] * outward[0] - along[0] * outward[1] > 0;
  const [first, second] = isOutwardOnRight ? [area.left, area.right] : [area.right, area.left];
  data.uvs.splice(
    -8,
    8,
    first,
    area.bottom,
    second,
    area.bottom,
    second,
    area.top,
    first,
    area.top,
  );
}

/**
 * Adds a flat four-sided face through four corners given in order round it, each as
 * [east, height, north]. It is lit from whichever side faces more upward, or outward for an
 * upright face, which is the side `facing` (as [east, up, north]) points to.
 */
export function addQuad(
  data: MeshData,
  corners: [number, number, number][],
  facing: [number, number, number],
): void {
  const [a, b, , d] = corners;
  // The face's normal from two of its edges, in scene terms: x east, y up, z south.
  const edge1 = [b[0] - a[0], b[1] - a[1], -(b[2] - a[2])];
  const edge2 = [d[0] - a[0], d[1] - a[1], -(d[2] - a[2])];
  let normal = [
    edge1[1] * edge2[2] - edge1[2] * edge2[1],
    edge1[2] * edge2[0] - edge1[0] * edge2[2],
    edge1[0] * edge2[1] - edge1[1] * edge2[0],
  ];
  const wanted = [facing[0], facing[1], -facing[2]];
  const isReversed = normal[0] * wanted[0] + normal[1] * wanted[1] + normal[2] * wanted[2] < 0;
  if (isReversed) {
    normal = normal.map((value) => -value);
  }
  const length = Math.hypot(normal[0], normal[1], normal[2]) || 1;
  const firstVertex = data.positions.length / 3;
  const width = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const depth = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
  const uvs = [0, 0, width, 0, width, depth, 0, depth];
  corners.forEach(([east, height, north], corner) => {
    data.positions.push(east, height, -north);
    data.normals.push(normal[0] / length, normal[1] / length, normal[2] / length);
    data.uvs.push(uvs[corner * 2], uvs[corner * 2 + 1]);
  });
  if (isReversed) {
    data.indices.push(
      firstVertex,
      firstVertex + 2,
      firstVertex + 1,
      firstVertex,
      firstVertex + 3,
      firstVertex + 2,
    );
  } else {
    data.indices.push(
      firstVertex,
      firstVertex + 1,
      firstVertex + 2,
      firstVertex,
      firstVertex + 2,
      firstVertex + 3,
    );
  }
}

/** Adds a flat triangle through three corners, each [east, height, north], lit on its `facing` side. */
export function addTriangle(
  data: MeshData,
  corners: [number, number, number][],
  facing: [number, number, number],
): void {
  // A triangle is a four-sided face with its last two corners in the same place.
  addQuad(data, [corners[0], corners[1], corners[2], corners[2]], facing);
}

/**
 * Adds a solid block standing on a four-cornered outline (given in order round it, each
 * [east, north]), from one height to another: its four sides and its top.
 */
export function addBlock(
  data: MeshData,
  outline: [number, number][],
  bottom: number,
  top: number,
): void {
  const middle = [
    outline.reduce((sum, [east]) => sum + east, 0) / outline.length,
    outline.reduce((sum, [, north]) => sum + north, 0) / outline.length,
  ];
  outline.forEach((from, side) => {
    const to = outline[(side + 1) % outline.length];
    const edgeMiddle = [(from[0] + to[0]) / 2 - middle[0], (from[1] + to[1]) / 2 - middle[1]];
    const length = Math.hypot(edgeMiddle[0], edgeMiddle[1]) || 1;
    addPanel(data, from, to, bottom, top, [edgeMiddle[0] / length, edgeMiddle[1] / length]);
  });
  addQuad(
    data,
    outline.map(([east, north]) => [east, top, north]),
    [0, 1, 0],
  );
}

/**
 * Adds a ledge standing out from a wall: a box with a front, a top, an underside and two
 * ends (its back is against the wall, so it has none). `pointAlong(distance, offset)` gives a
 * point on the ground plan that far along the wall and that far out from it; the ledge runs
 * from `start` to `end` along the wall, from `bottom` to `top`, and stands `depth` out.
 * `faces` leaves out faces nobody sees, as there are thousands of these on screen.
 */
export function addLedge(
  data: MeshData,
  pointAlong: (distance: number, offset: number) => [number, number],
  outward: [number, number],
  start: number,
  end: number,
  bottom: number,
  top: number,
  depth: number,
  faces: { top?: boolean; bottom?: boolean; startEnd?: boolean; endEnd?: boolean } = {},
): void {
  const has = { top: true, bottom: true, startEnd: true, endEnd: true, ...faces };
  addPanel(data, pointAlong(start, depth), pointAlong(end, depth), bottom, top, outward);
  const corner = (distance: number, offset: number, height: number): [number, number, number] => {
    const [east, north] = pointAlong(distance, offset);
    return [east, height, north];
  };
  for (const [height, facing] of [
    [top, 1],
    [bottom, -1],
  ] as const) {
    if (!(facing > 0 ? has.top : has.bottom)) {
      continue;
    }
    addQuad(
      data,
      [
        corner(start, 0, height),
        corner(end, 0, height),
        corner(end, depth, height),
        corner(start, depth, height),
      ],
      [0, facing, 0],
    );
  }
  // The ends face along the wall, away from the ledge's middle.
  const [startEast, startNorth] = pointAlong(start, 0);
  const [endEast, endNorth] = pointAlong(end, 0);
  const length = Math.hypot(endEast - startEast, endNorth - startNorth) || 1;
  const along: [number, number] = [
    (endEast - startEast) / length,
    (endNorth - startNorth) / length,
  ];
  for (const [distance, sign] of [
    [start, -1],
    [end, 1],
  ] as const) {
    if (!(sign < 0 ? has.startEnd : has.endEnd)) {
      continue;
    }
    addQuad(
      data,
      [
        corner(distance, 0, bottom),
        corner(distance, depth, bottom),
        corner(distance, depth, top),
        corner(distance, 0, top),
      ],
      [along[0] * sign, 0, along[1] * sign],
    );
  }
}
