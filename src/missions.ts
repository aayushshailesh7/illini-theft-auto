import { distanceMeters, type LngLat } from "./geo";
import type { Place } from "./places";

/** How close the car has to get to the drop-off point for a delivery to count. */
export const ARRIVAL_RADIUS_METERS = 14;
/** Deliveries to somewhere closer than this would be over before they began. */
const SHORTEST_TRIP_METERS = 350;
/** Streets are a grid, so the drive is longer than the straight line to the drop-off. */
const STREET_DETOUR_FACTOR = 1.4;
/** The average speed a delivery is timed for, corners included: about 20 mph. */
const FAIR_PACE_METERS_PER_SECOND = 9;
/** Time to get going and to find the way, added to every delivery. */
const HEAD_START_SECONDS = 20;

export type DeliveryStatus = "underway" | "delivered" | "outOfTime";

/** How long the player gets for a delivery that starts this far, in a straight line, from the drop-off. */
export function timeLimitSeconds(straightLineMeters: number): number {
  const drivingMeters = straightLineMeters * STREET_DETOUR_FACTOR;
  return Math.round(HEAD_START_SECONDS + drivingMeters / FAIR_PACE_METERS_PER_SECOND);
}

/**
 * Picks where the next delivery goes: a random place that is far enough away to be a drive,
 * and not the place the last delivery went to. Null if there is nowhere suitable.
 * `random` returns a number from 0 up to but not including 1, as Math.random does.
 */
export function pickDestination(
  from: LngLat,
  places: Place[],
  previousDestinationId: string | null,
  random: () => number,
): Place | null {
  const candidates = places.filter(
    (place) =>
      place.id !== previousDestinationId &&
      distanceMeters(from, place.dropOff) >= SHORTEST_TRIP_METERS,
  );
  if (candidates.length === 0) {
    return null;
  }
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
}

/** Arriving counts even on the last tick of the clock. */
export function deliveryStatus(metersToDropOff: number, secondsLeft: number): DeliveryStatus {
  if (metersToDropOff <= ARRIVAL_RADIUS_METERS) {
    return "delivered";
  }
  return secondsLeft <= 0 ? "outOfTime" : "underway";
}

/** Seconds written as a clock, such as "1:05". Never shows less than zero. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * The Grainger Dash: a set timed drive that always starts at the Illini Union's drop-off on
 * Green Street, facing west towards Wright Street, and ends at Grainger Library's drop-off on
 * Springfield Avenue. Running out of time puts the car back at the start with a full clock.
 */
export const GRAINGER_DASH = {
  fromPlaceId: "illini-union",
  toPlaceId: "grainger-library",
  /** Degrees clockwise from north. */
  startHeading: 270,
  timeLimitSeconds: 75,
} as const;
