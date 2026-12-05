/**
 * Icy patches on the roads in winter: where they are, worked out the same way here, for the
 * car to slide on, and in the roads' shading (ICE_GLSL), for them to be seen. The ground is
 * cut into square cells; in a few of them there is a round patch of ice, at its own spot and
 * of its own size. Integer arithmetic gives the same answer on the graphics card as here.
 */

/** Cells are this many metres across; this share of them has a patch of ice. */
export const ICE_CELL_METERS = 7;
const ICE_SHARE = 0.16;
const SMALLEST_PATCH_METERS = 1.2;
const LARGEST_PATCH_METERS = 2.8;

/** A whole number from 0 to 65535 for a cell and a salt, the same every time. */
function cellHash(column: number, row: number, salt: number): number {
  let hash =
    (Math.imul(column, 73856093) ^ Math.imul(row, 19349663) ^ Math.imul(salt, 83492791)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return hash & 0xffff;
}

/** How icy the road is at a spot, from 0 (no ice) to 1, in metres east and north. */
export function iceAt(east: number, north: number): number {
  const column = Math.floor(east / ICE_CELL_METERS);
  const row = Math.floor(north / ICE_CELL_METERS);
  if (cellHash(column, row, 1) / 65535 > ICE_SHARE) {
    return 0;
  }
  const centreEast = (column + 0.2 + 0.6 * (cellHash(column, row, 2) / 65535)) * ICE_CELL_METERS;
  const centreNorth = (row + 0.2 + 0.6 * (cellHash(column, row, 3) / 65535)) * ICE_CELL_METERS;
  const radius =
    SMALLEST_PATCH_METERS +
    (LARGEST_PATCH_METERS - SMALLEST_PATCH_METERS) * (cellHash(column, row, 4) / 65535);
  const distance = Math.hypot(east - centreEast, north - centreNorth);
  return Math.min(1, Math.max(0, (radius - distance) / 0.4));
}

/**
 * The same, as GLSL: `iceAt( east, north )`. Needs WebGL 2, for whole-number arithmetic.
 */
export const ICE_GLSL = `
  uint iceHash( int column, int row, int salt ) {
    uint hash = uint( column ) * 73856093u ^ uint( row ) * 19349663u ^ uint( salt ) * 83492791u;
    hash = ( hash ^ ( hash >> 13u ) ) * 1274126177u;
    hash = hash ^ ( hash >> 16u );
    return hash & 65535u;
  }
  float iceAt( float east, float north ) {
    int column = int( floor( east / ${ICE_CELL_METERS.toFixed(1)} ) );
    int row = int( floor( north / ${ICE_CELL_METERS.toFixed(1)} ) );
    if ( float( iceHash( column, row, 1 ) ) / 65535.0 > ${ICE_SHARE.toFixed(3)} ) {
      return 0.0;
    }
    float centreEast = ( float( column ) + 0.2 + 0.6 * float( iceHash( column, row, 2 ) ) / 65535.0 ) * ${ICE_CELL_METERS.toFixed(1)};
    float centreNorth = ( float( row ) + 0.2 + 0.6 * float( iceHash( column, row, 3 ) ) / 65535.0 ) * ${ICE_CELL_METERS.toFixed(1)};
    float radius = ${SMALLEST_PATCH_METERS.toFixed(2)} + ${(LARGEST_PATCH_METERS - SMALLEST_PATCH_METERS).toFixed(2)} * float( iceHash( column, row, 4 ) ) / 65535.0;
    return clamp( ( radius - distance( vec2( east, north ), vec2( centreEast, centreNorth ) ) ) / 0.4, 0.0, 1.0 );
  }
`;
