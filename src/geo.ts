export interface LngLat {
  lng: number;
  lat: number;
}

/** A polygon ring as GeoJSON stores it: a list of [lng, lat] positions. */
export type Ring = number[][];

const EARTH_RADIUS_METERS = 6_371_000;
const WALKING_METERS_PER_MINUTE = 80;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Straight-line distance between two points, using the haversine formula. */
export function distanceMeters(from: LngLat, to: LngLat): number {
  const latDelta = toRadians(to.lat - from.lat);
  const lngDelta = toRadians(to.lng - from.lng);
  const a =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(lngDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
}

/** Minutes a person takes to walk a distance, rounded up and never less than one. */
export function minutesToWalk(meters: number): number {
  return Math.max(1, Math.ceil(meters / WALKING_METERS_PER_MINUTE));
}

/** The compass direction from one point to another, in degrees clockwise from north. */
export function bearingBetween(from: LngLat, to: LngLat): number {
  const north = to.lat - from.lat;
  const east = (to.lng - from.lng) * Math.cos(toRadians(from.lat));
  const degrees = (Math.atan2(east, north) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

function isInsideRing(point: LngLat, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crossesLatitude = yi > point.lat !== yj > point.lat;
    if (crossesLatitude && point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** True if the point is inside the polygon's outer ring and not inside one of its holes. */
export function isPointInPolygon(point: LngLat, rings: Ring[]): boolean {
  if (rings.length === 0) {
    return false;
  }
  const [outerRing, ...holes] = rings;
  return isInsideRing(point, outerRing) && !holes.some((hole) => isInsideRing(point, hole));
}
