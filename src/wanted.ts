/**
 * The wanted level: trouble the police hear about earns stars, from one to five, and the
 * police search round where the player was last seen. Staying out of sight, best of all
 * outside the search zone, makes the stars go one at a time.
 */

import { distanceMeters, type LngLat } from "./geo";

/** Something the police would hear about. */
export type Incident =
  "assault" | "knockout" | "policeCalled" | "hitByCar" | "officerAssault" | "officerKnockout";

export const MOST_STARS = 5;

/**
 * How much each kind of trouble counts towards the stars. A witness phoning the police adds
 * nothing of its own, since many may phone about the same fight; it makes sure of one star.
 */
const HEAT: Record<Exclude<Incident, "policeCalled">, number> = {
  assault: 1,
  knockout: 3,
  hitByCar: 3,
  officerAssault: 5,
  officerKnockout: 8,
};
/** The heat it takes for one star, two stars and so on up to five. */
const STAR_HEAT = [2, 6, 12, 20, 30];
/** How far the search zone reaches from where the player was last seen, by stars. */
const SEARCH_RADIUS_METERS = [0, 90, 120, 150, 180, 210];
/** Out of sight and outside the zone this long, the player loses a star. */
const OUTSIDE_SECONDS_PER_STAR = 8;
/** Out of sight this long even inside the zone, the police lose track and drop a star. */
const UNSEEN_SECONDS_PER_STAR = 30;

export interface Wanted {
  heat: number;
  /** Where the police search: round where the player was last seen, or null if not wanted. */
  searchCentre: LngLat | null;
  /** Seconds the player has been out of the police's sight, and outside the zone. */
  unseenFor: number;
  outsideFor: number;
}

export const NOT_WANTED: Wanted = {
  heat: 0,
  searchCentre: null,
  unseenFor: 0,
  outsideFor: 0,
};

/** How many stars a wanted level shows, from 0 to 5. */
export function starsOf(wanted: Wanted): number {
  return STAR_HEAT.filter((heat) => wanted.heat >= heat).length;
}

export function searchRadiusMeters(wanted: Wanted): number {
  return SEARCH_RADIUS_METERS[starsOf(wanted)];
}

/** Trouble the police hear about at a spot: more heat, and the search moves there. */
export function reportIncident(wanted: Wanted, incident: Incident, at: LngLat): Wanted {
  const heat =
    incident === "policeCalled"
      ? Math.max(wanted.heat, STAR_HEAT[0])
      : Math.min(STAR_HEAT[MOST_STARS - 1], wanted.heat + HEAT[incident]);
  return {
    heat,
    searchCentre: at,
    unseenFor: 0,
    outsideFor: 0,
  };
}

/** Whether a spot is outside the search zone. */
export function isOutsideSearch(wanted: Wanted, spot: LngLat): boolean {
  return (
    wanted.searchCentre !== null &&
    distanceMeters(spot, wanted.searchCentre) > searchRadiusMeters(wanted)
  );
}

/** Whether the stars are about to drop: the player is out of sight and outside the zone. */
export function isLosingStars(wanted: Wanted): boolean {
  return wanted.outsideFor > 0;
}

/**
 * Moves the wanted level on by a moment. Seen by the police, the search follows the player;
 * out of sight, the stars go one at a time, faster outside the search zone.
 */
export function stepWanted(
  wanted: Wanted,
  seconds: number,
  player: LngLat,
  isSeen: boolean,
): Wanted {
  const stars = starsOf(wanted);
  if (stars === 0) {
    return wanted.heat === 0 ? wanted : NOT_WANTED;
  }
  if (isSeen) {
    return {
      ...wanted,
      searchCentre: player,
      unseenFor: 0,
      outsideFor: 0,
    };
  }
  const isOutside = isOutsideSearch(wanted, player);
  const next = {
    ...wanted,
    unseenFor: wanted.unseenFor + seconds,
    outsideFor: isOutside ? wanted.outsideFor + seconds : 0,
  };
  if (next.outsideFor >= OUTSIDE_SECONDS_PER_STAR || next.unseenFor >= UNSEEN_SECONDS_PER_STAR) {
    // One star fewer, with the search where it was, so the next star takes as long again.
    return {
      ...next,
      heat: stars > 1 ? STAR_HEAT[stars - 2] : 0,
      unseenFor: 0,
      outsideFor: 0,
    };
  }
  return next;
}

/** How many officers on foot and police cars come after the player at each wanted level. */
export function policeFor(stars: number): { officers: number; cars: number; helicopters: number } {
  const officers = [0, 2, 2, 3, 4, 4][stars] ?? 0;
  const cars = [0, 0, 1, 2, 3, 4][stars] ?? 0;
  // Helicopters with searchlights join the chase at four stars.
  const helicopters = [0, 0, 0, 0, 1, 2][stars] ?? 0;
  return { officers, cars, helicopters };
}
