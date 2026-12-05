import { bearingBetween, distanceMeters, isPointInPolygon, type LngLat, type Ring } from "./geo";
import type { Place } from "./places";

const METERS_PER_DEGREE_LATITUDE = 111_320;
/** How far out from a blocked starting point to look for somewhere to stand. */
const OPEN_SPOT_SEARCH_METERS = 100;
const OPEN_SPOT_STEP_METERS = 5;
const OPEN_SPOT_TURN_DEGREES = 30;

/** A building's outline with its bounding box, so most buildings can be ruled out cheaply. */
export interface Footprint {
  rings: Ring[];
  west: number;
  east: number;
  south: number;
  north: number;
}

export type RelativeDirection = "ahead" | "to your right" | "behind you" | "to your left";

export interface NearbyPlace {
  place: Place;
  distanceMeters: number;
  direction: RelativeDirection;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function metersPerDegreeLongitude(latitude: number): number {
  return METERS_PER_DEGREE_LATITUDE * Math.cos(toRadians(latitude));
}

/** Moves a point by metres ahead of and to the right of the direction it is facing. */
export function movePosition(
  position: LngLat,
  headingDegrees: number,
  forwardMeters: number,
  rightMeters: number,
): LngLat {
  const heading = toRadians(headingDegrees);
  const northMeters = forwardMeters * Math.cos(heading) - rightMeters * Math.sin(heading);
  const eastMeters = forwardMeters * Math.sin(heading) + rightMeters * Math.cos(heading);
  return {
    lat: position.lat + northMeters / METERS_PER_DEGREE_LATITUDE,
    lng: position.lng + eastMeters / metersPerDegreeLongitude(position.lat),
  };
}

/** A closed ring of points around a centre, close enough to a circle to draw as one. */
export function circleAround(center: LngLat, radiusMeters: number, sides: number): Ring {
  const ring: Ring = [];
  for (let side = 0; side <= sides; side += 1) {
    const point = movePosition(center, (360 * (side % sides)) / sides, radiusMeters, 0);
    ring.push([point.lng, point.lat]);
  }
  return ring;
}

function toFootprint(rings: Ring[]): Footprint | null {
  const outerRing = rings[0];
  if (!outerRing || outerRing.length < 3) {
    return null;
  }
  const lngs = outerRing.map(([lng]) => lng);
  const lats = outerRing.map(([, lat]) => lat);
  return {
    rings,
    west: Math.min(...lngs),
    east: Math.max(...lngs),
    south: Math.min(...lats),
    north: Math.max(...lats),
  };
}

/** Splits a building shape from the map into one footprint per separate outline. */
export function toFootprints(geometry: { type: string; coordinates?: unknown }): Footprint[] {
  let polygons: Ring[][] = [];
  if (geometry.type === "Polygon") {
    polygons = [geometry.coordinates as Ring[]];
  } else if (geometry.type === "MultiPolygon") {
    polygons = geometry.coordinates as Ring[][];
  }
  return polygons.map(toFootprint).filter((footprint) => footprint !== null);
}

export function isInsideAnyFootprint(point: LngLat, footprints: Footprint[]): boolean {
  return footprints.some(
    (footprint) =>
      point.lng >= footprint.west &&
      point.lng <= footprint.east &&
      point.lat >= footprint.south &&
      point.lat <= footprint.north &&
      isPointInPolygon(point, footprint.rings),
  );
}

/** True if a footprint's bounding box comes within the given distance of the point. */
export function isFootprintNear(footprint: Footprint, point: LngLat, meters: number): boolean {
  const latMargin = meters / METERS_PER_DEGREE_LATITUDE;
  const lngMargin = meters / metersPerDegreeLongitude(point.lat);
  return (
    point.lng >= footprint.west - lngMargin &&
    point.lng <= footprint.east + lngMargin &&
    point.lat >= footprint.south - latMargin &&
    point.lat <= footprint.north + latMargin
  );
}

/**
 * True if a person standing at the point would be inside a building or brushing its wall.
 * The clearance keeps the camera from ending up so close that it sees through the wall.
 */
export function isBlockedByBuildings(
  point: LngLat,
  footprints: Footprint[],
  clearanceMeters: number,
): boolean {
  const probes = [
    point,
    movePosition(point, 0, clearanceMeters, 0),
    movePosition(point, 90, clearanceMeters, 0),
    movePosition(point, 180, clearanceMeters, 0),
    movePosition(point, 270, clearanceMeters, 0),
  ];
  return probes.some((probe) => isInsideAnyFootprint(probe, footprints));
}

/** On a roof, a walker can step up or down this much (a ledge, a lower wing) but no more. */
export const ROOF_STEP_METERS = 1.5;

/**
 * True if a person whose feet are `feetMeters` high, on a roof or falling past one, would at
 * the point walk into something much taller, such as a tower beside the roof. The clearance
 * keeps them back from its wall. Walking off a roof's edge is not stopped: they fall.
 */
export function isWalledAbove(
  point: LngLat,
  feetMeters: number,
  surfaceHeightAt: (point: LngLat) => number,
  clearanceMeters: number,
): boolean {
  const probes = [
    point,
    movePosition(point, 0, clearanceMeters, 0),
    movePosition(point, 90, clearanceMeters, 0),
    movePosition(point, 180, clearanceMeters, 0),
    movePosition(point, 270, clearanceMeters, 0),
  ];
  return probes.some((probe) => surfaceHeightAt(probe) - feetMeters > ROOF_STEP_METERS);
}

/** A car in play, seen as three circles along its length, for bumping into others. */
const CAR_BODY_SPACING_METERS = 1.5;
const CAR_BODY_RADIUS_METERS = 0.95;

function carBodyCircles(position: LngLat, headingDegrees: number): LngLat[] {
  return [-1, 0, 1].map((step) =>
    movePosition(position, headingDegrees, step * CAR_BODY_SPACING_METERS, 0),
  );
}

/** A parked car, as far as bumping into it goes. */
export interface ParkedBody {
  position: LngLat;
  heading: number;
}

/**
 * True if a car going from one spot to another, facing a heading, would run further into a
 * parked car: its body would touch it there, and it would be closer than it was. A car that is
 * already touching one can always back or turn away, but never carry on through.
 */
export function isStoppedByParkedCar(
  from: LngLat,
  to: LngLat,
  headingDegrees: number,
  parkedCars: ParkedBody[],
): boolean {
  const body = carBodyCircles(to, headingDegrees);
  return parkedCars.some(
    (parked) =>
      distanceMeters(to, parked.position) < distanceMeters(from, parked.position) &&
      carBodyCircles(parked.position, parked.heading).some((circle) =>
        body.some((part) => distanceMeters(part, circle) < CAR_BODY_RADIUS_METERS * 2),
      ),
  );
}

/**
 * Where a step ends up. A clear step goes the whole way; a step into a wall slides along
 * it if either the north-south or the east-west part of the step is free.
 */
export function stepWithCollisions(
  position: LngLat,
  headingDegrees: number,
  forwardMeters: number,
  rightMeters: number,
  isBlocked: (point: LngLat) => boolean,
): LngLat {
  const target = movePosition(position, headingDegrees, forwardMeters, rightMeters);
  // Someone who is somehow already inside a building must be able to walk back out.
  if (!isBlocked(target) || isBlocked(position)) {
    return target;
  }
  const northSouthOnly = { lng: position.lng, lat: target.lat };
  if (!isBlocked(northSouthOnly)) {
    return northSouthOnly;
  }
  const eastWestOnly = { lng: target.lng, lat: position.lat };
  if (!isBlocked(eastWestOnly)) {
    return eastWestOnly;
  }
  return position;
}

/** True if every step along a straight line, between two distances from a point, is free. */
function isClearRun(
  start: LngLat,
  headingDegrees: number,
  fromMeters: number,
  toMeters: number,
  isBlocked: (point: LngLat) => boolean,
): boolean {
  for (let distance = fromMeters; distance <= toMeters; distance += OPEN_SPOT_STEP_METERS) {
    if (isBlocked(movePosition(start, headingDegrees, distance, 0))) {
      return false;
    }
  }
  return true;
}

/**
 * A place to stand near a point that may be inside a building, such as a landmark's own
 * location. It looks for a stretch of open ground long enough to stand well back from the
 * building, so the building can be seen instead of filling the view, and so a small
 * courtyard is not mistaken for the street. If there is no such stretch nearby, it settles
 * for a shorter one.
 */
export function findOpenSpot(
  start: LngLat,
  preferredHeading: number,
  standBackMeters: number,
  isBlocked: (point: LngLat) => boolean,
): LngLat {
  if (!isBlocked(start)) {
    return start;
  }
  for (let clearRun = standBackMeters; clearRun >= 0; clearRun -= OPEN_SPOT_STEP_METERS) {
    for (
      let distance = OPEN_SPOT_STEP_METERS;
      distance <= OPEN_SPOT_SEARCH_METERS;
      distance += OPEN_SPOT_STEP_METERS
    ) {
      for (let turn = 0; turn < 360; turn += OPEN_SPOT_TURN_DEGREES) {
        const heading = preferredHeading + turn;
        if (isClearRun(start, heading, distance, distance + clearRun, isBlocked)) {
          return movePosition(start, heading, distance + clearRun, 0);
        }
      }
    }
  }
  return start;
}

/** Where something is relative to the way a person is facing. */
export function relativeDirection(
  headingDegrees: number,
  bearingToTarget: number,
): RelativeDirection {
  const turn = (((bearingToTarget - headingDegrees) % 360) + 360) % 360;
  if (turn <= 45 || turn >= 315) {
    return "ahead";
  }
  if (turn < 135) {
    return "to your right";
  }
  if (turn <= 225) {
    return "behind you";
  }
  return "to your left";
}

/** The closest place within range, or null if there is none. */
export function findNearbyPlace(
  position: LngLat,
  headingDegrees: number,
  places: Place[],
  withinMeters: number,
): NearbyPlace | null {
  let nearest: NearbyPlace | null = null;
  for (const place of places) {
    const distance = distanceMeters(position, place.location);
    if (distance <= withinMeters && (nearest === null || distance < nearest.distanceMeters)) {
      nearest = {
        place,
        distanceMeters: distance,
        direction: relativeDirection(headingDegrees, bearingBetween(position, place.location)),
      };
    }
  }
  return nearest;
}
