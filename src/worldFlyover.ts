import { CatmullRomCurve3, Vector3 } from "three";
import type { LngLat } from "./geo";

/** One stop on the flyover: where the camera is, how high, and what it looks at. */
export interface FlyoverStop {
  from: LngLat;
  height: number;
  lookAt: LngLat;
  lookHeight: number;
}

/**
 * The menu's flight round campus: south of the Main Quad, up it past Altgeld Hall's clock
 * tower, down Green Street, round Memorial Stadium and back. Heights in metres.
 */
export const FLYOVER_STOPS: FlyoverStop[] = [
  {
    from: { lng: -88.2272, lat: 40.1052 },
    height: 55,
    lookAt: { lng: -88.2272, lat: 40.1078 },
    lookHeight: 5,
  },
  {
    from: { lng: -88.2266, lat: 40.1074 },
    height: 34,
    lookAt: { lng: -88.2281, lat: 40.1092 },
    lookHeight: 30,
  },
  {
    from: { lng: -88.2271, lat: 40.1091 },
    height: 38,
    lookAt: { lng: -88.2284, lat: 40.1093 },
    lookHeight: 34,
  },
  // Down Green Street, above the shops and between the towers.
  {
    from: { lng: -88.2262, lat: 40.11036 },
    height: 42,
    lookAt: { lng: -88.23, lat: 40.11034 },
    lookHeight: 8,
  },
  {
    from: { lng: -88.23, lat: 40.11036 },
    height: 40,
    lookAt: { lng: -88.2335, lat: 40.11034 },
    lookHeight: 8,
  },
  {
    from: { lng: -88.2332, lat: 40.11036 },
    height: 40,
    lookAt: { lng: -88.2345, lat: 40.106 },
    lookHeight: 10,
  },
  // Up over the rooftops before turning south, clear of the tallest towers.
  {
    from: { lng: -88.2345, lat: 40.1075 },
    height: 95,
    lookAt: { lng: -88.236, lat: 40.0993 },
    lookHeight: 10,
  },
  {
    from: { lng: -88.2325, lat: 40.0988 },
    height: 58,
    lookAt: { lng: -88.236, lat: 40.0993 },
    lookHeight: 8,
  },
  {
    from: { lng: -88.2378, lat: 40.0972 },
    height: 52,
    lookAt: { lng: -88.236, lat: 40.0993 },
    lookHeight: 8,
  },
  {
    from: { lng: -88.2318, lat: 40.1028 },
    height: 80,
    lookAt: { lng: -88.2272, lat: 40.1068 },
    lookHeight: 0,
  },
];

/** A full loop of the flyover takes this long. */
export const LOOP_SECONDS = 140;

export interface Flyover {
  /** Where the camera is and what it looks at, a number of seconds into the flight. */
  poseAt(seconds: number, position: Vector3, target: Vector3): void;
}

/**
 * A slow cinematic flight round campus for the menu: a smooth loop through the stops, at an
 * even speed, the camera turning gently from one sight to the next. `toScene` turns a map
 * position and a height into the scene's coordinates.
 */
export function createFlyover(
  stops: FlyoverStop[],
  toScene: (point: LngLat, height: number) => Vector3,
): Flyover {
  const path = new CatmullRomCurve3(
    stops.map((stop) => toScene(stop.from, stop.height)),
    true,
    "centripetal",
  );
  const sights = new CatmullRomCurve3(
    stops.map((stop) => toScene(stop.lookAt, stop.lookHeight)),
    true,
    "centripetal",
  );
  return {
    poseAt(seconds, position, target) {
      const share = (((seconds / LOOP_SECONDS) % 1) + 1) % 1;
      path.getPointAt(share, position);
      sights.getPointAt(share, target);
    },
  };
}
