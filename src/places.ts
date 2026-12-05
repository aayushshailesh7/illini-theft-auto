import type { LngLat } from "./geo";

/** A named spot on campus that the player can see a label for, be told they are near, and deliver to. */
export interface Place {
  id: string;
  name: string;
  /** The middle of the building, which is where its label goes. */
  location: LngLat;
  /** A point on a public street beside it that a car can reach, for missions. */
  dropOff: LngLat;
  /** The street the drop-off point is on. */
  street: string;
}

/**
 * Names and locations come from OpenStreetMap, and each drop-off is the nearest point on a
 * named street according to its road network (both looked up 2026-10-13).
 */
export const CAMPUS_PLACES: Place[] = [
  {
    id: "illini-union",
    name: "Illini Union",
    location: { lng: -88.2272207, lat: 40.1093924 },
    dropOff: { lng: -88.227193, lat: 40.110382 },
    street: "West Green Street",
  },
  {
    id: "altgeld-hall",
    name: "Altgeld Hall",
    location: { lng: -88.2283953, lat: 40.1093345 },
    dropOff: { lng: -88.228865, lat: 40.108935 },
    street: "South Wright Street",
  },
  {
    id: "foellinger-auditorium",
    name: "Foellinger Auditorium",
    location: { lng: -88.2271848, lat: 40.1059551 },
    dropOff: { lng: -88.227199, lat: 40.10417 },
    street: "West Gregory Drive",
  },
  {
    id: "grainger-library",
    name: "Grainger Engineering Library",
    location: { lng: -88.22686, lat: 40.1124737 },
    dropOff: { lng: -88.226862, lat: 40.11276 },
    street: "Springfield Avenue",
  },
  {
    id: "siebel-center",
    name: "Siebel Center",
    location: { lng: -88.2244319, lat: 40.1140246 },
    dropOff: { lng: -88.224017, lat: 40.114026 },
    street: "North Goodwin Avenue",
  },
  {
    id: "beckman-institute",
    name: "Beckman Institute",
    location: { lng: -88.2275074, lat: 40.1156996 },
    dropOff: { lng: -88.227512, lat: 40.116381 },
    street: "West University Avenue",
  },
  {
    id: "krannert-center",
    name: "Krannert Center",
    location: { lng: -88.2225363, lat: 40.1080219 },
    dropOff: { lng: -88.221561, lat: 40.108029 },
    street: "South Gregory Street",
  },
  {
    id: "arc",
    name: "ARC",
    location: { lng: -88.2360503, lat: 40.100637 },
    dropOff: { lng: -88.236058, lat: 40.10145 },
    street: "East Peabody Drive",
  },
  {
    id: "memorial-stadium",
    name: "Memorial Stadium",
    location: { lng: -88.2359605, lat: 40.0992862 },
    dropOff: { lng: -88.235769, lat: 40.098079 },
    street: "East Kirby Avenue",
  },
  {
    id: "state-farm-center",
    name: "State Farm Center",
    location: { lng: -88.2358969, lat: 40.0962914 },
    dropOff: { lng: -88.23855, lat: 40.0963 },
    street: "South First Street",
  },
];

/** Green St just west of Wright St, the edge of Campustown, facing into it. */
export const STARTING_SPOT: LngLat = { lng: -88.2297, lat: 40.1103 };
export const STARTING_HEADING = 270;
/** The player's helicopter waits on a helipad in the car park south of the Main Quad. */
export const HELIPAD: LngLat = { lng: -88.22989, lat: 40.10483 };
export const HELIPAD_HEADING = 0;
export const HELIPAD_RADIUS_METERS = 9;
