import { Map as MapLibreMap, Marker, setWorkerUrl } from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { createElement } from "./dom";
import type { ViewCenter } from "./gameStage";
import { MAP_STYLE_URL } from "./minimap";
import type { Place } from "./places";

export interface BigMap {
  isOpen(): boolean;
  /** Opens the map over the game, showing where the player is and which landmark is marked. */
  open(player: ViewCenter | null, waypointId: string | null): void;
  close(): void;
  /** Marks a landmark as the waypoint, or none. */
  showWaypoint(waypointId: string | null): void;
}

/**
 * The full-screen map, opened with M: the whole campus, with a pin on every landmark and an
 * arrow where the player is. Clicking a landmark's pin sets it as the waypoint; clicking it
 * again clears it. It is made the first time it is opened, since a map cannot be built in a
 * hidden box.
 */
export function createBigMap(
  box: HTMLElement,
  view: HTMLElement,
  places: Place[],
  onPick: (place: Place) => void,
): BigMap {
  let map: MapLibreMap | null = null;
  let playerMarker: Marker | null = null;
  // The arrow turns inside a holder: the map moves the holder about, and turning the holder
  // itself would swing it away from where the player is.
  const playerArrow = createElement("div", { className: "big-map-player" });
  const playerHolder = createElement("div", { className: "big-map-player-holder" }, [playerArrow]);
  const pins = new Map<string, HTMLButtonElement>();
  let marked: string | null = null;

  function showMarked(): void {
    for (const [id, pin] of pins) {
      pin.classList.toggle("is-waypoint", id === marked);
      pin.setAttribute("aria-pressed", String(id === marked));
    }
  }

  function build(): MapLibreMap {
    // The bundler moves the map library, so it cannot find its own background worker file.
    setWorkerUrl(mapWorkerUrl);
    const built = new MapLibreMap({
      container: view,
      style: MAP_STYLE_URL,
      attributionControl: false,
      dragRotate: false,
      bounds: [
        [
          Math.min(...places.map((place) => place.location.lng)) - 0.004,
          Math.min(...places.map((place) => place.location.lat)) - 0.003,
        ],
        [
          Math.max(...places.map((place) => place.location.lng)) + 0.004,
          Math.max(...places.map((place) => place.location.lat)) + 0.003,
        ],
      ],
    });
    places.forEach((place, index) => {
      const pin = createElement("button", {
        className: "big-map-pin",
        text: place.name,
        attributes: { type: "button", "aria-pressed": "false" },
      });
      pin.addEventListener("click", () => onPick(place));
      pins.set(place.id, pin);
      // Pins alternate above and below their landmarks, so neighbours (the Union and Altgeld
      // Hall are a hundred metres apart) do not cover each other and can both be clicked.
      new Marker({ element: pin, anchor: index % 2 === 0 ? "bottom" : "top" })
        .setLngLat([place.location.lng, place.location.lat])
        .addTo(built);
    });
    playerMarker = new Marker({ element: playerHolder });
    showMarked();
    return built;
  }

  return {
    isOpen: () => !box.hidden,
    open(player, waypointId) {
      box.hidden = false;
      marked = waypointId;
      map ??= build();
      map.resize();
      showMarked();
      if (player && playerMarker) {
        playerMarker.setLngLat([player.position.lng, player.position.lat]).addTo(map);
        playerArrow.style.setProperty("--heading", `${player.heading}deg`);
      } else {
        playerMarker?.remove();
      }
    },
    close() {
      box.hidden = true;
    },
    showWaypoint(waypointId) {
      marked = waypointId;
      showMarked();
    },
  };
}
