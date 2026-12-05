import "maplibre-gl/dist/maplibre-gl.css";
import { createDevProfiler } from "./devProfiler";
import { createElement, requireElement } from "./dom";
import { createGame, type PlayEnd, type PlayMode, type WantedView } from "./game";
import type { VehiclePose, ViewCenter } from "./gameStage";
import { createFrameMeter, rateFrames } from "./frameMeter";
import { createBigMap } from "./bigMap";
import { distanceMeters, type LngLat } from "./geo";
import { createMinimap, type Minimap } from "./minimap";
import { multiplayerUrl } from "./multiplayer";
import { createOnlinePlay, type OnlinePage } from "./onlinePlay";
import { createPauseMenu, readSettings, type Settings } from "./pauseMenu";
import { CAMPUS_PLACES, STARTING_HEADING, STARTING_SPOT, type Place } from "./places";
import { createSounds } from "./sounds";
import { parkedSpotsAlong } from "./traffic";
import { movePosition } from "./walk";
import { clockText, isWeather, nextWeather, weatherInfo, type Weather } from "./weather";
import { loadWorld, type World } from "./worldData";
import { createWorldStage, type RenderStats } from "./worldStage";
import { steadyRandom } from "./worldTrees";
import { zoneAt } from "./zones";
import "./style.css";

/** Between the Illini Union and Green St, so the opening view takes in the heart of campus. */
const OPENING_CENTER: LngLat = { lng: -88.2285, lat: 40.1085 };
const OPENING_HEADING = 340;
/** A waypoint is reached, and cleared, this near its landmark. */
const WAYPOINT_REACHED_METERS = 35;
const READY_NOTE = "Built from open map data, aerial photos and photo-scanned materials.";
/** Behind the menu the weather changes every so often, round all four, to show them off. */
const MENU_WEATHERS: Weather[] = ["sunny", "rainy", "winter", "neon"];
const MENU_WEATHER_SECONDS = 20;
/** After being wasted or busted, the player is back on their feet on Green Street's pavement. */
const RESPAWN_SPOT = movePosition(STARTING_SPOT, STARTING_HEADING, 0, 8);
/** What the screen says when play ends, and where the player gets up again. */
const END_TEXT: Record<PlayEnd, { title: string; note: string }> = {
  wasted: { title: "Wasted", note: "You come round on Green Street." },
  busted: { title: "Busted", note: "Released on Green Street. Your wanted level is cleared." },
};
/** Where the chosen weather and the settings are kept in this browser between visits. */
const WEATHER_KEY = "illini-theft-auto-weather";
const SETTINGS_KEY = "illini-theft-auto-settings";
/** The key art takes this long to fade into the live flight (see .start-backdrop in style.css). */
const BACKDROP_FADE_MS = 2200;
/** The game's clock runs a minute for every real second. */
const GAME_MINUTES_PER_SECOND = 1;

const worldStatus = requireElement("world-status");
const startScreen = requireElement("start-screen");
const startBackdrop = requireElement("start-backdrop");
const startNote = requireElement("start-note");
const startButtons = [
  requireElement<HTMLButtonElement>("start-driving"),
  requireElement<HTMLButtonElement>("start-walking"),
  requireElement<HTMLButtonElement>("start-explore"),
  requireElement<HTMLButtonElement>("start-flying"),
];
/** "explore" is the free camera that the player has when not driving or walking. */
const modeButtons = {
  explore: requireElement<HTMLButtonElement>("mode-explore"),
  driving: requireElement<HTMLButtonElement>("mode-driving"),
  walking: requireElement<HTMLButtonElement>("mode-walking"),
  flying: requireElement<HTMLButtonElement>("mode-flying"),
};
const areaBanner = requireElement("area-banner");
const hitFlash = requireElement("hit-flash");
const wantedStars = requireElement("wanted-stars");
const fpsCounter = requireElement("fps-counter");
const fpsRate = requireElement("fps-rate");
const fpsDetail = requireElement("fps-detail");
const endScreen = requireElement("end-screen");
const endTitle = requireElement("end-title");
const endNote = requireElement("end-note");

function showLoadFailure(): void {
  startScreen.hidden = true;
  worldStatus.hidden = false;
  const retryButton = createElement("button", {
    text: "Try again",
    attributes: { type: "button" },
  });
  retryButton.addEventListener("click", () => window.location.reload());
  worldStatus.replaceChildren(
    createElement("p", {
      text: "The campus could not load. Check your internet connection, then try again.",
    }),
    retryButton,
  );
}

/** Reads a value saved in this browser, or null. Never fails: storage can be blocked. */
function readSaved(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Saves a value in this browser, if it can; remembering choices is only a convenience. */
function save(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked, as in a private window.
  }
}

/** Replays a CSS animation on an element by taking its class off and putting it back. */
function replay(element: HTMLElement, className: string): void {
  element.classList.remove(className);
  // Reading the layout makes the browser notice the class came off before it goes back on.
  void element.offsetWidth;
  element.classList.add(className);
}

/** Lights up one star for each level the player is wanted at; they flash as they are about to go. */
function showWantedStars(wanted: WantedView | null): void {
  const stars = wanted?.stars ?? 0;
  wantedStars.hidden = stars === 0;
  wantedStars.classList.toggle("is-losing", wanted?.isLosingStars ?? false);
  wantedStars.setAttribute("aria-label", `Wanted: ${stars} of 5 stars`);
  wantedStars.querySelectorAll(".wanted-star").forEach((star, index) => {
    star.classList.toggle("is-lit", index < stars);
  });
}

/** Shows WASTED or BUSTED over the frozen game, or takes it away (null). */
function showEnd(end: PlayEnd | null): void {
  endScreen.hidden = end === null;
  if (end) {
    endScreen.dataset.end = end;
    endTitle.textContent = END_TEXT[end].title;
    endNote.textContent = END_TEXT[end].note;
  }
}

/**
 * The frame rate counter: counts frames all the time, and when it is showing, puts up the
 * frames a second and the time each frame takes, coloured green, yellow or red, and under
 * them what the frame cost: draw calls, triangles and lights.
 */
function startFrameCounter(renderStats: () => RenderStats): void {
  const meter = createFrameMeter();
  const tick = (now: number): void => {
    const reading = meter.frame(now);
    if (reading && !fpsCounter.hidden) {
      const { drawCalls, triangles, lights } = renderStats();
      fpsRate.textContent = `${Math.round(reading.framesPerSecond)} FPS · ${reading.frameMs.toFixed(1)} ms`;
      fpsDetail.textContent = `${drawCalls} draws · ${(triangles / 1e6).toFixed(2)}M tris · ${lights} lights`;
      fpsCounter.dataset.rating = rateFrames(reading.framesPerSecond);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Cars parked along the streets, the same ones on every visit. */
function parkedCarsOn(world: World): VehiclePose[] {
  let draws = 0;
  return parkedSpotsAlong(world.roads, () => steadyRandom(11, (draws += 1))).map((spot) => ({
    position: world.toLngLat(spot),
    heading: spot.heading,
    color: spot.color,
  }));
}

async function startApp(): Promise<void> {
  // First of all: a player back from a refresh must reclaim their place in the online world
  // quickly, and the campus can take longer to load than that place is kept.
  const online = createOnlinePlay(
    multiplayerUrl(import.meta.env.VITE_MULTIPLAYER_URL, window.location, import.meta.env.DEV),
  );
  const sounds = createSounds();
  // Browsers only allow sound after a click or a key press, so sound waits for the first one;
  // everything you see starts straight away.
  window.addEventListener("pointerdown", () => sounds.wake(), { once: true });
  window.addEventListener("keydown", () => sounds.wake(), { once: true });
  const baseUrl = import.meta.env.BASE_URL;
  const world = await loadWorld(baseUrl);
  const stage = await createWorldStage(requireElement("world"), world, baseUrl, (loaded, total) => {
    startNote.textContent = `Loading the campus: ${loaded} of ${total} photos…`;
  });
  stage.lookAround(OPENING_CENTER, OPENING_HEADING);
  // The flight behind the menu starts as soon as there is a campus to fly over, without a
  // click, while the rest of the game is set up.
  startFlight();

  /** Flies the camera round campus behind the menu (carrying on if it already is). */
  function startFlight(): void {
    stage.startFlyover();
    if (!startScreen.classList.contains("is-live")) {
      // The key art shown while loading crossfades into the live flight, then is put away,
      // so its animations stop costing anything.
      startScreen.classList.add("is-live");
      window.setTimeout(() => startBackdrop.remove(), BACKDROP_FADE_MS);
    }
  }

  /** The first time, play starts on Green St; after that, wherever the view is looking. */
  let hasPlayed = false;
  /** Made the first time it is needed, because a map cannot be built in a hidden box. */
  let minimap: Minimap | null = null;
  const placeLabels = CAMPUS_PLACES.map((place) => {
    const label = createElement("div", { className: "place-label", text: place.name });
    stage.addLabel(place.location, label);
    return { place, label };
  });
  /** The part of campus the player was last told they are in. */
  let shownZone: string | null = null;

  function showBanner(text: string): void {
    areaBanner.textContent = text;
    replay(areaBanner, "is-showing");
  }

  // The weather and the time of day, shown at the top right and changed from the menu or with T.
  const savedWeather = readSaved(WEATHER_KEY);
  let weather: Weather = isWeather(savedWeather) ? savedWeather : "neon";
  let clockMinutes = weatherInfo(weather).startsAtMinutes;
  const weatherIcon = requireElement("weather-icon");
  const weatherName = requireElement("weather-name");
  const weatherClock = requireElement("weather-clock");

  // The waypoint: one landmark picked on the full-screen map (M), marked by a beam of light,
  // a label with how far it is, and a dot on the minimap.
  let waypoint: Place | null = null;
  const waypointLabel = createElement("div", { className: "place-label waypoint-label" });
  const bigMapHint = requireElement("big-map-hint");
  const bigMapClear = requireElement<HTMLButtonElement>("big-map-clear");
  const bigMap = createBigMap(
    requireElement("big-map"),
    requireElement("big-map-view"),
    CAMPUS_PLACES,
    // Clicking the marked landmark again clears it.
    (place) => setWaypoint(waypoint?.id === place.id ? null : place),
  );

  function showWaypointDistance(from: LngLat | null): void {
    if (waypoint) {
      const meters = from ? Math.round(distanceMeters(from, waypoint.location) / 5) * 5 : null;
      waypointLabel.textContent =
        meters === null ? waypoint.name : `${waypoint.name} · ${meters} m`;
    }
  }

  function setWaypoint(place: Place | null): void {
    waypoint = place;
    stage.showWaypoint(place?.location ?? null, place ? waypointLabel : null);
    minimap?.showWaypoint(place?.location ?? null);
    bigMap.showWaypoint(place?.id ?? null);
    bigMapClear.hidden = place === null;
    bigMapHint.textContent = place
      ? `Waypoint: ${place.name}. Click it again, or press Backspace in the game, to clear it.`
      : "Click a landmark to set a waypoint: a beam of light will mark it in the world.";
    showWaypointDistance(game.whereabouts()?.position ?? null);
  }

  function openMap(): void {
    game.pause();
    bigMap.open(game.whereabouts(), waypoint?.id ?? null);
  }

  function closeMap(): void {
    bigMap.close();
    game.resume();
  }

  function applySettings(settings: Settings): void {
    stage.setQuality(settings.quality);
    stage.setGlowAllowed(settings.glow);
    stage.setSharpness(settings.sharpness);
    sounds.setEnabled(settings.sound);
    fpsCounter.hidden = !settings.showFps;
    document.querySelector(".world-labels")?.classList.toggle("is-hidden", !settings.labels);
    save(SETTINGS_KEY, JSON.stringify(settings));
  }

  function handleModeChange(mode: PlayMode | null): void {
    for (const [name, button] of Object.entries(modeButtons)) {
      button.setAttribute("aria-pressed", String(name === (mode ?? "explore")));
    }
    if (mode) {
      if (!minimap) {
        minimap = createMinimap(requireElement("minimap"), STARTING_SPOT);
        minimap.showWaypoint(waypoint?.location ?? null);
      }
      minimap.refit();
    } else {
      shownZone = null;
    }
  }

  /** Keeps the minimap on the player, shows nearby labels, and names each part of campus. */
  function handlePlayerMoved(player: ViewCenter | null): void {
    // While playing, landmarks carry no floating names: only other players do, and the
    // waypoint. Looking around from above, every landmark is named.
    for (const { label } of placeLabels) {
      label.hidden = player !== null;
    }
    if (player) {
      showWaypointDistance(player.position);
      if (
        waypoint &&
        distanceMeters(player.position, waypoint.location) < WAYPOINT_REACHED_METERS
      ) {
        showBanner(`Arrived: ${waypoint.name}`);
        setWaypoint(null);
      }
      minimap?.follow(player.position, player.heading);
      const zone = zoneAt(player.position);
      if (zone !== shownZone) {
        shownZone = zone;
        showBanner(zone);
      }
    }
  }

  const game = createGame({
    stage,
    places: CAMPUS_PLACES,
    footprintsNear: world.footprintsNear,
    isOutsideWorld: world.isOutside,
    onModeChange: handleModeChange,
    onPlayerMoved: handlePlayerMoved,
    onDeliveryTarget: (spot) => minimap?.showTarget(spot),
    parkedCars: parkedCarsOn(world),
    onPause: () => openMenu(),
    onHit: () => replay(hitFlash, "is-flashing"),
    onEnd(end) {
      showEnd(end);
      if (end === null) {
        // Back on their feet: online, the server is told, and gives them their health back.
        online.backOnFeet();
      }
    },
    onWantedChange: (wanted) => {
      showWantedStars(wanted);
      minimap?.showWanted(wanted);
    },
    respawnAt: { position: RESPAWN_SPOT, heading: STARTING_HEADING },
    sounds,
  });
  if (import.meta.env.DEV || import.meta.env.MODE === "e2e") {
    // Only while developing, and in the build the browser tests use: lets the view and the
    // player be moved from the browser console, and the game's speed be measured at fixed
    // spots (`npm run measure`). The game as hosted never has this.
    Object.assign(window, {
      illiniTheftAutoStage: stage,
      illiniTheftAutoGame: game,
      illiniTheftAutoProfiler: createDevProfiler({
        renderStats: () => stage.renderStats(),
        frameWorkMs: () => stage.frameWorkMs(),
        standAt: (at) => {
          startScreen.hidden = true;
          stopMenuShow();
          hasPlayed = true;
          game.start("walking", at);
        },
        setWeather: (next) => showWeather(next),
      }),
    });
  }

  function showWeather(next: Weather): void {
    weather = next;
    clockMinutes = weatherInfo(next).startsAtMinutes;
    stage.setWeather(next);
    weatherIcon.className = `weather-icon weather-icon-${next}`;
    weatherName.textContent = weatherInfo(next).name;
    weatherClock.textContent = clockText(clockMinutes);
    menu.showWeather(next);
    save(WEATHER_KEY, next);
  }

  const menu = createPauseMenu({
    settings: readSettings(readSaved(SETTINGS_KEY)),
    onClose() {
      if (startScreen.classList.contains("is-away")) {
        // Back from Settings or Controls opened on the start screen: the start screen returns.
        startScreen.classList.remove("is-away");
        startScreen.querySelector<HTMLElement>(".start-item:not(:disabled)")?.focus();
      } else {
        game.resume();
      }
    },
    onQuit: returnToStart,
    onWeather: showWeather,
    onSettings: applySettings,
    onPage: (page) => online.pageShown(page),
  });

  /** Opens the pause menu, freezing play underneath it. */
  function openMenu(page: "main" | "weather" = "main"): void {
    game.pause();
    menu.open(page);
  }

  /** Opens a page from the start screen, which steps aside until Back. */
  function openFromStart(page: "settings" | "controls" | OnlinePage): void {
    startScreen.classList.add("is-away");
    menu.open(page, true);
  }

  online.attach({
    menu,
    snapshot: () => game.snapshot(),
    openPage(page) {
      if (menu.isOpen()) {
        menu.showPage(page);
      } else if (!startScreen.hidden) {
        openFromStart(page);
      } else {
        game.pause();
        menu.open(page);
      }
    },
    play(mode) {
      menu.close();
      play(mode);
    },
    resume: () => menu.close(),
    aimedPlayer: () => stage.playerAimedAt(),
    onStrike: (handler) => stage.onPlayerStruck(handler),
    syncHealth: (health) => game.syncHealth(health),
    setRespawnSpot: (spot) => game.setRespawnSpot(spot),
    whereabouts: () => game.whereabouts(),
    correctPosition: (pose) => game.correctPosition({ lng: pose.lng, lat: pose.lat }),
  });
  stage.followOtherPlayers(online.otherPlayers);

  showWeather(weather);
  applySettings(readSettings(readSaved(SETTINGS_KEY)));
  window.setInterval(() => {
    clockMinutes += GAME_MINUTES_PER_SECOND;
    weatherClock.textContent = clockText(clockMinutes);
  }, 1000);

  /** Starts driving or walking, or switches between them if the player is already playing. */
  function play(mode: PlayMode): void {
    // Players joining the online world start together, the first time they come from the menu.
    const meetingSpot = startScreen.hidden ? null : online.takeMeetingSpot();
    if (!startScreen.hidden) {
      stopMenuShow();
    }
    startScreen.hidden = true;
    const isFirstTime = !hasPlayed && game.mode() === null;
    hasPlayed = true;
    game.start(
      mode,
      meetingSpot ??
        (isFirstTime ? { position: STARTING_SPOT, heading: STARTING_HEADING } : undefined),
    );
  }

  /** Quits the game for the start screen, without reloading: the flight takes up again. */
  function returnToStart(): void {
    game.stop();
    startScreen.hidden = false;
    requireElement("game-area").classList.add("is-menu");
    startMenuShow();
    startScreen.querySelector<HTMLElement>(".start-item:not(:disabled)")?.focus();
  }

  // Behind the menu: the slow flight round campus, with the weather changing as it goes.
  let menuWeather = 0;
  let menuWeatherTimer: number | null = null;
  function startMenuShow(): void {
    startFlight();
    menuWeather = Math.max(0, MENU_WEATHERS.indexOf(weather));
    menuWeatherTimer = window.setInterval(() => {
      menuWeather = (menuWeather + 1) % MENU_WEATHERS.length;
      stage.setWeather(MENU_WEATHERS[menuWeather]);
    }, MENU_WEATHER_SECONDS * 1000);
  }
  /** Ends the flight, and puts back the weather the player chose. */
  function stopMenuShow(): void {
    requireElement("game-area").classList.remove("is-menu");
    if (menuWeatherTimer !== null) {
      window.clearInterval(menuWeatherTimer);
      menuWeatherTimer = null;
    }
    stage.stopFlyover();
    stage.setWeather(weather);
  }

  modeButtons.explore.addEventListener("click", () => game.stop());
  modeButtons.driving.addEventListener("click", () => play("driving"));
  modeButtons.walking.addEventListener("click", () => play("walking"));
  modeButtons.flying.addEventListener("click", () => play("flying"));
  startButtons[0].addEventListener("click", () => play("driving"));
  startButtons[1].addEventListener("click", () => play("walking"));
  startButtons[3].addEventListener("click", () => play("flying"));
  startButtons[2].addEventListener("click", () => {
    stopMenuShow();
    stage.lookAround(OPENING_CENTER, OPENING_HEADING);
    startScreen.hidden = true;
  });
  requireElement("start-settings").addEventListener("click", () => openFromStart("settings"));
  requireElement("start-controls").addEventListener("click", () => openFromStart("controls"));
  requireElement("menu-button").addEventListener("click", () => openMenu());
  requireElement("big-map-close").addEventListener("click", closeMap);
  bigMapClear.addEventListener("click", () => setWaypoint(null));
  setWaypoint(null);
  requireElement("weather-indicator").addEventListener("click", () => openMenu("weather"));
  startFrameCounter(() => stage.renderStats());
  window.addEventListener("keydown", (event) => {
    // F3 shows or hides the frame rate anywhere, even with a menu open.
    if (event.code === "F3") {
      event.preventDefault();
      menu.changeSettings({ showFps: !menu.settings().showFps });
      return;
    }
    if (bigMap.isOpen()) {
      // M or Esc closes the map.
      if (event.code === "KeyM" || event.code === "Escape") {
        event.preventDefault();
        // The game must not also take this Esc as "pause".
        event.stopImmediatePropagation();
        closeMap();
      }
      return;
    }
    if (menu.isOpen() || !startScreen.hidden) {
      return;
    }
    const isTyping =
      event.target instanceof HTMLElement &&
      ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName);
    if (event.code === "KeyM" && game.mode() !== null && !isTyping) {
      openMap();
    } else if (event.code === "Backspace" && waypoint && game.mode() !== null && !isTyping) {
      setWaypoint(null);
    } else if (event.code === "KeyT") {
      showWeather(nextWeather(weather));
    } else if (event.code === "Escape" && game.mode() === null) {
      // While playing, the game opens the menu itself; on the map, Esc opens it here.
      openMenu();
    }
  });

  for (const button of [
    ...startButtons,
    modeButtons.driving,
    modeButtons.walking,
    modeButtons.flying,
  ]) {
    button.disabled = false;
  }
  startNote.textContent = READY_NOTE;
  startMenuShow();
}

startApp().catch((error: unknown) => {
  console.error("The campus failed to load", error);
  showLoadFailure();
});
