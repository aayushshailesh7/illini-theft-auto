// The map library's own types come with these GeoJSON ones.
import type { Feature, FeatureCollection } from "geojson";
import { type GeoJSONSource, Map as MapLibreMap, setWorkerUrl } from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { LngLat } from "./geo";
import { circleAround } from "./walk";

/** A free street map of the world, drawn from OpenStreetMap. It needs no account or key. */
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
/** Close enough to read the street layout a few blocks around the player. */
const MINIMAP_ZOOM = 15.3;
const TARGET_SOURCE = "target";
const TARGET_COLOR = "#ffd21f";
const WANTED_SOURCE = "wanted";
const WAYPOINT_SOURCE = "waypoint";
const WAYPOINT_COLOR = "#2fd4ff";
const POLICE_COLOR = "#2f6bff";
const SEARCH_COLOR = "#ff3b4a";
const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

/** Where the police are searching, and where they are, for the minimap. */
export interface WantedOnMap {
  searchCentre: LngLat;
  searchRadiusMeters: number;
  /** True while the player is out of sight outside the zone, and the stars are going. */
  isLosingStars: boolean;
  police: LngLat[];
}

export interface Minimap {
  /** Centres the minimap on the player and turns it so the way they face is up. */
  follow(position: LngLat, heading: number): void;
  /** Marks a spot to head for, with a line to it from the player. Null removes the mark. */
  showTarget(spot: LngLat | null): void;
  /** Marks the waypoint set on the full-screen map, with a line to it. Null removes it. */
  showWaypoint(spot: LngLat | null): void;
  /** Shades the police's search zone and dots where the police are. Null clears them. */
  showWanted(wanted: WantedOnMap | null): void;
  /** Call after the minimap's box has been shown or resized, so the map fills it again. */
  refit(): void;
}

/**
 * A small street map that follows the player, like the radar in the corner of a driving
 * game. It is flat and cannot be dragged.
 */
export function createMinimap(container: HTMLElement, start: LngLat): Minimap {
  // The bundler moves the map library, so it cannot find its own background worker file.
  setWorkerUrl(mapWorkerUrl);
  const map = new MapLibreMap({
    container,
    style: MAP_STYLE_URL,
    center: [start.lng, start.lat],
    zoom: MINIMAP_ZOOM,
    interactive: false,
    // The box is too small for the map's credit, so it is in the credit line along the
    // bottom of the page instead.
    attributionControl: false,
  });
  let player = start;
  let target: LngLat | null = null;
  let wantedShown: WantedOnMap | null = null;
  let waypoint: LngLat | null = null;

  /** The waypoint as a blue dot, with a line to it from the player. */
  function drawWaypoint(): void {
    const spot = waypoint;
    map.getSource<GeoJSONSource>(WAYPOINT_SOURCE)?.setData({
      type: "FeatureCollection",
      features: spot
        ? [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: [
                  [player.lng, player.lat],
                  [spot.lng, spot.lat],
                ],
              },
              properties: {},
            },
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [spot.lng, spot.lat] },
              properties: {},
            },
          ]
        : [],
    });
  }

  /** The search zone as a red circle, blue while the police are losing track, and police dots. */
  function drawWanted(): void {
    const source = map.getSource<GeoJSONSource>(WANTED_SOURCE);
    if (!source) {
      return;
    }
    if (!wantedShown) {
      source.setData(EMPTY);
      return;
    }
    const { searchCentre, searchRadiusMeters, isLosingStars, police } = wantedShown;
    source.setData({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [circleAround(searchCentre, searchRadiusMeters, 48)],
          },
          properties: { color: isLosingStars ? POLICE_COLOR : SEARCH_COLOR },
        },
        ...police.map((spot): Feature => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [spot.lng, spot.lat] },
          properties: {},
        })),
      ],
    });
  }

  /** Draws the target and a straight line to it, which shows the way even when it is off the map. */
  function drawTarget(): void {
    const source = map.getSource<GeoJSONSource>(TARGET_SOURCE);
    if (!source) {
      return;
    }
    source.setData({
      type: "FeatureCollection",
      features: target
        ? [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: [
                  [player.lng, player.lat],
                  [target.lng, target.lat],
                ],
              },
              properties: {},
            },
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [target.lng, target.lat] },
              properties: {},
            },
          ]
        : [],
    });
  }

  map.on("load", () => {
    map.addSource(TARGET_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
    map.addLayer({
      id: "target-line",
      type: "line",
      source: TARGET_SOURCE,
      filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": "#13294b", "line-width": 3, "line-dasharray": [1, 1.5] },
    });
    map.addLayer({
      id: "target-spot",
      type: "circle",
      source: TARGET_SOURCE,
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": 7,
        "circle-color": TARGET_COLOR,
        "circle-stroke-color": "#13294b",
        "circle-stroke-width": 3,
      },
    });
    map.addSource(WANTED_SOURCE, { type: "geojson", data: EMPTY });
    map.addLayer({
      id: "search-zone",
      type: "fill",
      source: WANTED_SOURCE,
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: { "fill-color": ["get", "color"], "fill-opacity": 0.22 },
    });
    map.addLayer({
      id: "search-edge",
      type: "line",
      source: WANTED_SOURCE,
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: { "line-color": ["get", "color"], "line-width": 2 },
    });
    map.addLayer({
      id: "police",
      type: "circle",
      source: WANTED_SOURCE,
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": 4.5,
        "circle-color": POLICE_COLOR,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1.5,
      },
    });
    map.addSource(WAYPOINT_SOURCE, { type: "geojson", data: EMPTY });
    map.addLayer({
      id: "waypoint-line",
      type: "line",
      source: WAYPOINT_SOURCE,
      filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": WAYPOINT_COLOR, "line-width": 3, "line-dasharray": [1, 1.5] },
    });
    map.addLayer({
      id: "waypoint-spot",
      type: "circle",
      source: WAYPOINT_SOURCE,
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": 7,
        "circle-color": WAYPOINT_COLOR,
        "circle-stroke-color": "#13294b",
        "circle-stroke-width": 3,
      },
    });
    // Shows a target, a waypoint and a wanted level that came while the map was still loading.
    drawWaypoint();
    drawTarget();
    drawWanted();
  });

  return {
    follow(position, heading) {
      player = position;
      map.jumpTo({ center: [position.lng, position.lat], bearing: heading });
      if (target) {
        drawTarget();
      }
      if (waypoint) {
        drawWaypoint();
      }
    },
    showWaypoint(spot) {
      waypoint = spot;
      drawWaypoint();
    },
    showTarget(spot) {
      target = spot;
      drawTarget();
    },
    showWanted(wanted) {
      wantedShown = wanted;
      drawWanted();
    },
    refit() {
      map.resize();
    },
  };
}
