import type { LngLat } from "./geo";

/** A named part of campus or town, as a box of longitude and latitude. */
export interface Zone {
  name: string;
  west: number;
  east: number;
  south: number;
  north: number;
}

/**
 * The parts of campus and town whose names pop up as the player arrives in them. They are
 * checked in order, so a small zone inside a larger one comes first.
 */
export const ZONES: Zone[] = [
  { name: "Main Quad", west: -88.2286, east: -88.2258, south: 40.1059, north: 40.1094 },
  { name: "Green Street", west: -88.242, east: -88.2265, south: 40.1097, north: 40.1109 },
  { name: "Engineering Quad", west: -88.23, east: -88.222, south: 40.1112, north: 40.1165 },
  { name: "South Quad", west: -88.23, east: -88.2248, south: 40.1025, north: 40.1059 },
  { name: "Memorial Stadium", west: -88.2385, east: -88.2335, south: 40.0975, north: 40.101 },
  { name: "Krannert Center", west: -88.224, east: -88.2205, south: 40.1068, north: 40.1092 },
  { name: "Campustown", west: -88.242, east: -88.2286, south: 40.104, north: 40.1135 },
  { name: "Downtown Champaign", west: -88.25, east: -88.242, south: 40.111, north: 40.125 },
  { name: "Urbana", west: -88.2205, east: -88.2, south: 40.08, north: 40.14 },
];

/** Where the player is when they are in none of the named parts. */
export const ANYWHERE_ELSE = "Champaign-Urbana";

/** The name of the part of campus or town a point is in. */
export function zoneAt(point: LngLat): string {
  const zone = ZONES.find(
    (candidate) =>
      point.lng >= candidate.west &&
      point.lng <= candidate.east &&
      point.lat >= candidate.south &&
      point.lat <= candidate.north,
  );
  return zone?.name ?? ANYWHERE_ELSE;
}
