/**
 * Adds a triangle of a flat, upward-facing surface, with its corners in the order that makes
 * its front face point up. The graphics card works out which side of a triangle is the front
 * from the order of its corners, and lights the surface as if seen from that side, so a
 * triangle given the wrong way round would be lit as though it were the underside.
 *
 * `positions` holds [x, y, z] for every corner, with y up.
 */
export function pushUpwardTriangle(
  positions: number[],
  indices: number[],
  a: number,
  b: number,
  c: number,
): void {
  const abX = positions[b * 3] - positions[a * 3];
  const abZ = positions[b * 3 + 2] - positions[a * 3 + 2];
  const acX = positions[c * 3] - positions[a * 3];
  const acZ = positions[c * 3 + 2] - positions[a * 3 + 2];
  // The upward part of the direction the triangle faces, by the right-hand rule.
  const facesUp = abZ * acX - abX * acZ > 0;
  if (facesUp) {
    indices.push(a, b, c);
  } else {
    indices.push(a, c, b);
  }
}
