import { nextSpeed, shortestTurn, TOP_SPEED_METERS_PER_SECOND, turnRateDegrees } from "./car";
import {
  boxOverlap,
  exchangeMomentum,
  VEHICLE_SIZES,
  velocityOf,
  type CarBox,
} from "./carCollisions";
import {
  crashInto,
  damageFrom,
  HARDEST_CRASH_METERS_PER_SECOND,
  handlingOf,
  isUnderCar,
} from "./crash";
import { createElement, requireElement } from "./dom";
import {
  HIGHEST_EYE_HEIGHT_METERS,
  HIGHEST_LOOK_PITCH,
  LEVEL_LOOK_PITCH,
  LOWEST_EYE_HEIGHT_METERS,
  LOWEST_LOOK_PITCH,
  type AircraftPose,
  type GameStage,
  type Obstacle,
  type TrafficBody,
  type VehiclePose,
  type ViewCenter,
} from "./gameStage";
import { bearingBetween, distanceMeters, minutesToWalk, type LngLat } from "./geo";
import { createCampaignPanel } from "./campaignPanel";
import { createFlightInstruments, createGaugeCluster } from "./gauges";
import {
  groundSpeed,
  hitWall,
  MOST_PITCH_DEGREES,
  parkedHeli,
  stepHeli,
  touchDown,
  type HeliControls,
  type HeliState,
  type Impact,
} from "./heli";
import { gearLabel, IDLING, nextDrivetrain, type Drivetrain } from "./gearbox";
import {
  canSprint,
  FULL_STAMINA,
  nextSprintAmount,
  nextStamina,
  SPRINT_MULTIPLIER,
  type Stamina,
} from "./sprint";
import { INVENTORY, itemForKey, type Item } from "./combat";
import { fallDamage, nextFall, SAFE_FALL_METERS, startFall, type Fall } from "./fall";
import {
  deliveryStatus,
  formatClock,
  GRAINGER_DASH,
  pickDestination,
  timeLimitSeconds,
} from "./missions";
import type { NetPose } from "./netSync";
import { HELIPAD, HELIPAD_HEADING, type Place } from "./places";
import type { Sounds } from "./sounds";
import {
  isLosingStars,
  NOT_WANTED,
  reportIncident,
  searchRadiusMeters,
  starsOf,
  stepWanted,
  type Wanted,
} from "./wanted";
import {
  findNearbyPlace,
  findOpenSpot,
  isBlockedByBuildings,
  isInsideAnyFootprint,
  isStoppedByParkedCar,
  isWalledAbove,
  movePosition,
  relativeDirection,
  ROOF_STEP_METERS,
  stepWithCollisions,
  type Footprint,
} from "./walk";

/** Faster than a real walk (about 1.4 m/s) so crossing campus does not take ten minutes. */
const WALK_METERS_PER_SECOND = 7;
/**
 * Health: the most there is, what a drone's zap and a punch take, and how it comes back after
 * a rest. One person fighting back gives up before they could knock the player out alone.
 */
const FULL_HEALTH = 100;
const DAMAGE_PER_ZAP = 12;
const DAMAGE_PER_PUNCH = 6;
const HEALTH_REST_MS = 3000;
const HEALTH_BACK_PER_SECOND = 8;
/** Fists: the shortest time between jabs, and how long and hard the view jolts on one. */
const PUNCH_PAUSE_MS = 380;
const PUNCH_JOLT_MS = 220;
const PUNCH_JOLT_DEGREES = 2.2;
/** How long WASTED or BUSTED shows before the player is back on their feet. */
const END_SCREEN_MS = 3800;
/** A police car ramming the player: the least damage, more for each m/s between them, the most. */
const RAM_DAMAGE = 5;
const RAM_DAMAGE_PER_METER_PER_SECOND = 1.1;
const MOST_RAM_DAMAGE = 35;
/** Rammed, the player's car keeps this share of its speed. */
const SPEED_KEPT_WHEN_RAMMED = 0.55;
/** A siren is heard from this far away, and is loudest close by. */
const SIREN_REACH_METERS = 240;
/** Sprinting widens the view by this much, for a sense of speed. */
const SPRINT_EXTRA_FIELD_OF_VIEW_DEGREES = 8;
/** Head bob: how far through a step the walker gets per metre, and how far the view bobs. */
const BOB_RADIANS_PER_METER = 0.9;
const BOB_WALKING_METERS = 0.025;
const BOB_SPRINTING_METERS = 0.07;
/** A sprint's slight camera shake, in degrees. */
const SPRINT_SHAKE_DEGREES = 0.45;
const TURN_DEGREES_PER_SECOND = 100;
const RISE_METERS_PER_SECOND = 8;
/** How fast a jump leaves the ground, and how hard it is pulled back: about a metre high. */
const JUMP_SPEED_METERS_PER_SECOND = 5;
const GRAVITY_METERS_PER_SECOND_SQUARED = 14;
/** Feet higher than this off the ground are on a roof (or falling); lower is the ground. */
const ABOVE_GROUND_METERS = 0.5;
/**
 * A hard landing: the view drops and nods, then comes back up, and walking is slow meanwhile.
 * Falls this far or further land as hard as it gets.
 */
const STAGGER_MS = 900;
const STAGGER_DIP_METERS = 0.9;
const STAGGER_NOD_DEGREES = 14;
const STAGGER_SHAKE_DEGREES = 3;
const STAGGER_SLOWS_BY = 0.75;
const HARDEST_LANDING_METERS = 20;
const LOOK_DEGREES_PER_PIXEL = 0.25;
/** With the pointer locked, how far the view turns for each pixel the mouse moves. */
const MOUSE_DEGREES_PER_PIXEL = 0.12;
/** How far the crosshair's lines spread, in pixels: walking, at a full sprint, and in the air. */
const CROSSHAIR_SPREAD = { walking: 4, sprinting: 12, jumping: 9 };
/** How often the crosshair checks whether it is on a person. */
const AIM_CHECK_MS = 100;
/** How close a walker and a car may come to a wall. A car needs more room for its corners. */
const WALKER_CLEARANCE_METERS = 2;
/** On a roof, a walker stays this far back from the edge. */
const ROOF_EDGE_CLEARANCE_METERS = 1.2;
const CAR_CLEARANCE_METERS = 2.4;
/** Buildings further away than this cannot be bumped into before the next refresh. */
const COLLISION_RANGE_METERS = 250;
/** How near a parked car the player has to stand to get into it. */
const ENTER_CAR_METERS = 5;
/** A press on the view that moves less than this is a click, not a drag. */
const CLICK_SLOP_PIXELS = 6;
/** Getting out puts the player this far to the left of the car, on the driver's side. */
const STEP_OUT_METERS = 2.4;
/** The car can only be got out of when it is going slower than this. */
const SLOWEST_TO_GET_OUT = 3;
/** Parked cars are treated as round, this far across from their middle, for walking into. */
const PARKED_CAR_WALKER_RADIUS_METERS = 1.5;
const FOOTPRINT_REFRESH_MS = 1500;
const HUD_REFRESH_MS = 150;
const PLAYER_REPORT_MS = 66;
/** The camera that follows the car: this far behind it and above it, looking slightly down. */
const CHASE_DISTANCES_METERS = [8.5, 7, 5.5, 4, 2.5];
const CHASE_HEIGHT_METERS = 3.2;
const CHASE_LOOK_PITCH = 81;
/** How quickly the camera swings round behind the car after a turn. Higher is snappier. */
const CHASE_CATCH_UP_PER_SECOND = 3.5;
/** Losing more than this share of a step to a wall counts as hitting it head-on. */
/** The player can go in at a door this near, and walks this much slower indoors. */
const DOOR_REACH_METERS = 2.6;
const INDOOR_PACE = 0.55;
/** Going in or out fades the picture to black and back over this long. */
const FADE_MS = 260;
/** Indoors, the view stays this far under the ceiling. */
const CEILING_CLEARANCE_METERS = 0.3;
/** Trees, posts and props this near the player are what they can bump into. */
const OBSTACLE_RANGE_METERS = 150;
const CLOSE_OBSTACLE_METERS = 12;
/** The car is checked against posts and trees as three circles along its length. */
const CAR_CIRCLE_SPACING_METERS = 1.5;
const CAR_CIRCLE_RADIUS_METERS = 0.95;
const CAR_HALF_LENGTH_METERS = 2.3;
/** How close a walker can get to a tree trunk or a post. */
const WALKER_RADIUS_METERS = 0.35;
/** A crash this hard rattles the camera fully; the rattle dies away at this rate. */
const SHAKE_FADE_PER_SECOND = 2.5;
const SHAKE_DEGREES = 3;
/** Crashes harder than this hurt the player too, more the harder they are. */
const HURTS_FROM_CRASH_STRENGTH = 0.5;
const CRASH_DAMAGE = 50;
/** On ice the car keeps only this share less of its steering, and of its speeding up and braking. */
const ICE_STEER_LOSS = 0.6;
const ICE_GRIP_LOSS = 0.75;
/** Hitting a person or knocking over a prop keeps this share of the car's speed. */
const SPEED_KEPT_HITTING_PERSON = 0.8;
const SPEED_KEPT_PUSHING_PERSON = 0.97;
const SPEED_KEPT_HITTING_PROP = 0.9;
/** Traffic this near the player is what they can run into this frame. */
const TRAFFIC_RANGE_METERS = 22;
/** A crash that knocks the car sideways turns it, this many degrees for each m/s, at most so far. */
const KNOCK_TURN_DEGREES_PER_METER_PER_SECOND = 2.2;
const MOST_KNOCK_TURN_DEGREES = 16;
/** A car in traffic that drives into the player on foot hurts this much for each m/s, at most so much. */
const BUMP_HURT_PER_METER_PER_SECOND = 2.5;
const MOST_BUMP_HURT = 35;
const METERS_PER_DEGREE_LATITUDE = 111_320;
const METERS_PER_SECOND_TO_MPH = 2.237;
const METERS_PER_SECOND_TO_KNOTS = 1.944;
const METERS_TO_FEET = 3.281;
/** Flying: the camera follows behind and above the helicopter, closer if a building is in the way. */
const HELI_CHASE = { distances: [17, 12, 8, 5], above: 5.5, lookPitch: 80 };
/** Get into the helicopter from this close; step out this far to its left. */
const ENTER_HELI_METERS = 7;
const STEP_OUT_OF_HELI_METERS = 3.5;
/** The rotor strikes trees below their tops, and lower things below this. */
const TREE_TOP_METERS = 11;
const LOW_OBSTACLE_TOP_METERS = 3;
const ROTOR_CLEARANCE_METERS = 4.5;
/** A crash in the helicopter hurts the pilot this much for each share of damage it does. */
const HELI_CRASH_HURT = 70;
/** Close to the ground, the rotor's buffeting shakes the view a little. */
const BUFFET_BELOW_METERS = 25;
/** A helicopter winding down is heard from this far away. */
const ROTOR_HEARD_WITHIN_METERS = 140;

const ACTIONS = [
  "forward",
  "back",
  "left",
  "right",
  "turnLeft",
  "turnRight",
  "rise",
  "lower",
  "handbrake",
  "yawLeft",
  "yawRight",
  "horn",
] as const;
type Action = (typeof ACTIONS)[number];
export type PlayMode = "driving" | "walking" | "flying";

/** Keyboard keys by physical position, so W A S D works on any keyboard layout. */
const KEY_ACTIONS: Record<string, Action> = {
  KeyW: "forward",
  ArrowUp: "forward",
  KeyS: "back",
  ArrowDown: "back",
  KeyA: "left",
  KeyD: "right",
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
  KeyR: "rise",
  KeyF: "lower",
  // The handbrake in the car; on foot, the same key jumps.
  Space: "handbrake",
  KeyH: "horn",
};

export interface GameOptions {
  places: Place[];
  /** The outlines of the buildings within a distance of a point, which stop the player. */
  footprintsNear(point: LngLat, meters: number): Footprint[];
  /** True if a point is off the edge of the map. */
  isOutsideWorld(point: LngLat): boolean;
  /** The 3D view the game is played in. */
  stage: GameStage;
  /** Play started, changed between driving and walking, or stopped (null). */
  onModeChange(mode: PlayMode | null): void;
  /** Where the player now is and which way they face, or null once play has stopped. */
  onPlayerMoved(player: ViewCenter | null): void;
  /** The drop-off of the delivery now underway, or null when there is none. */
  onDeliveryTarget(spot: LngLat | null): void;
  /** Cars parked around the map when the game starts, which the player can get into. */
  parkedCars: VehiclePose[];
  /** The player pressed Esc to pause. */
  onPause(): void;
  /** A zap, a punch or a ram landed on the player. */
  onHit(): void;
  /** The player was wasted or busted; null once they are back on their feet. */
  onEnd(end: PlayEnd | null): void;
  /** How wanted the player is and where the police are, or null when not wanted. */
  onWantedChange(wanted: WantedView | null): void;
  /** Where the player gets up again after being wasted or busted. */
  respawnAt: ViewCenter;
  sounds: Sounds;
  /** The player threw a punch from a spot, facing a way: for hitting other players online. */
  onPunch?(from: ViewCenter): void;
}

/** How play ended: health ran out (wasted), or the police caught the player (busted). */
export type PlayEnd = "wasted" | "busted";

/** The wanted level as the HUD and the minimap show it. */
export interface WantedView {
  stars: number;
  /** Out of sight outside the search zone, so a star is about to go. */
  isLosingStars: boolean;
  searchCentre: LngLat;
  searchRadiusMeters: number;
  police: LngLat[];
}

/** A timed delivery: get the car to a landmark's drop-off before the clock runs out. */
interface Delivery {
  destination: Place;
  timeLimitSeconds: number;
  startedAt: number;
  /** Set for the Grainger Dash, which puts the car back here when time runs out. */
  restartFrom?: Place;
}

export interface Game {
  mode(): PlayMode | null;
  /**
   * Starts driving or walking at the given spot, or where the view is looking if none is
   * given, or flying, in the player's helicopter wherever it stands. While already playing,
   * it changes how the player gets around without moving them (but flying takes them to
   * the helicopter, and they can only leave it once it has landed).
   */
  start(mode: PlayMode, at?: ViewCenter): void;
  /** Stops play and says where the player was, so play can pick up there again. */
  stop(): ViewCenter | null;
  /** Freezes play, as while the pause menu is open, and carries on from where it was. */
  pause(): void;
  resume(): void;
  /**
   * Where the player is and what they are doing, for other players online to see, or null
   * when not playing. Indoors, the player is not shown to others.
   */
  snapshot(): NetPose | null;
  /** Another player landed a hit: health drops, as from any other hit. */
  takeHit(damage: number): void;
  /**
   * Online, the server keeps the player's health in fights with other players: this sets it
   * to what the server says, and at none the player is knocked out.
   */
  syncHealth(health: number): void;
  /** Where the player next gets up after being knocked out, or null for the usual place. */
  setRespawnSpot(spot: ViewCenter | null): void;
  /** Where the player is and which way they face, or null when not playing. */
  whereabouts(): ViewCenter | null;
  /**
   * Online, the server refused a move as too fast to be real: the player (or their car or
   * helicopter) is put back where the server last accepted them, stopped.
   */
  correctPosition(spot: LngLat): void;
}

function isAction(value: string | undefined): value is Action {
  return ACTIONS.some((action) => action === value);
}

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/** Runs the game: the player drives or walks around campus in whichever view is showing. */
export function createGame(options: GameOptions): Game {
  const { places, stage } = options;
  const gameArea = requireElement("game-area");
  const hud = requireElement("game-hud");
  const nearbyPanel = requireElement("hud-nearby");
  const statusReadout = requireElement("hud-status");
  const missionPanel = requireElement("hud-mission");
  const pad = requireElement("game-pad");
  const lookHint = requireElement("look-hint");

  let playMode: PlayMode | null = null;
  /** The player: the walker, or the middle of the car. */
  let position: LngLat = { lng: 0, lat: 0 };
  let heading = 0;
  /** The car's speed in metres a second. Negative is reversing. */
  let speed = 0;
  /** The way the camera behind the car faces, which trails the car's own heading. */
  let chaseHeading = 0;
  let lookPitch = LEVEL_LOOK_PITCH;
  /** How far above the ground a walker's view is. Raising it lets them see over things. */
  let eyeHeight = stage.startingEyeHeightMeters;
  /** How high the roof a walker stands on is, having got out of the helicopter there; 0 on the ground. */
  let roofMeters = 0;
  let metersTravelled = 0;
  /** How far a jumping walker is off the ground, and how fast they are going up (or down). */
  let jumpHeight = 0;
  let jumpSpeed = 0;
  /** A fall under way, off a roof or out of the helicopter, while its feet are in the air. */
  let fall: Fall | null = null;
  /** The last hard landing, for the stagger after it: when, and from 0 (soft) to 1 (hardest). */
  let landing = { at: -Infinity, strength: 0 };
  let footprints: Footprint[] = [];
  let animationFrame = 0;
  let lastFrameAt = 0;
  let lastFootprintRefreshAt = 0;
  let lastHudRefreshAt = 0;
  let lastPlayerReportAt = 0;
  /** What the nearby panel currently shows, so it is only rebuilt when that changes. */
  let shownNearby = "";
  let isPaused = false;
  /** When the last jab was thrown, and whether it hit someone, for the jolt of the view. */
  let lastPunchAt = -Infinity;
  let didPunchLand = false;
  /** The simulated gearbox, and the dashboard dials that show it while driving. */
  let drivetrain: Drivetrain = IDLING;
  const gauges = createGaugeCluster(requireElement("gauges"));
  /** From 0 to the most there is; drones' zaps take it away and it comes back with rest. */
  let health = FULL_HEALTH;
  let lastHitAt = -Infinity;
  /** How many times the player has been back on their feet, for others to see a teleport. */
  let spawns = 0;
  let lastHealthCheckAt = 0;
  let wanted: Wanted = NOT_WANTED;
  let lastWantedCheckAt = 0;
  /** While WASTED or BUSTED is showing: which, and when it started. */
  let ending: { end: PlayEnd; at: number } | null = null;
  /** Where the player gets up after a knockout, when not the usual place: as in a duel. */
  let respawnSpot: ViewCenter | null = null;
  const healthFill = requireElement("health-fill");
  const honkIndicator = requireElement("honk-indicator");
  /** True while Shift is held: the walker wants to sprint. */
  let isRunning = false;
  let stamina: Stamina = FULL_STAMINA;
  /** How far into a sprint the walker is, from 0 to 1; it builds up and dies away smoothly. */
  let sprintAmount = 0;
  /** Where in their stride the walker is, for head bob. */
  let stridePhase = 0;
  let isStriding = false;
  const staminaFill = requireElement("stamina-fill");
  let lookPointerId: number | null = null;
  let lastLookX = 0;
  let lastLookY = 0;
  let delivery: Delivery | null = null;
  /** How the last delivery ended, shown until the next one starts. */
  let deliveryResult = "";
  /** Where the last successful delivery went, so the next one goes somewhere else. */
  let lastDestination: Place | null = null;
  /** Where a delivery that ran out of time was going, so it can be tried again. */
  let missedDestination: Place | null = null;
  let deliveriesMade = 0;
  /** The parts of the delivery panel that change while a delivery is underway. */
  let clockReadout: HTMLElement | null = null;
  let distanceReadout: HTMLElement | null = null;
  /** Every parked car, including the player's own sports car once they have got out of it. */
  const parkedCars: VehiclePose[] = [...options.parkedCars];
  /** The parked cars near enough to bump into before the next refresh. */
  let nearbyParkedCars: VehiclePose[] = [];
  let nearbyObstacles: Obstacle[] = [];
  /** The cars and buses in traffic round the player, and the spot their places are measured from. */
  let nearbyTraffic: TrafficBody[] = [];
  let trafficOrigin: LngLat = position;
  /** The solid obstacles and the light props right round the player, found each frame. */
  let closeSolids: Obstacle[] = [];
  let closeProps: Obstacle[] = [];
  /** How damaged the car being driven is, from 0 to 1, and how hard the camera is shaking. */
  let carDamage = 0;
  let shake = 0;
  /** The building the player is inside, by how high its lowest ceiling is; null outdoors. */
  let indoors: { ceilingMeters: number } | null = null;
  /** True while the picture is faded to black for going in or out. */
  let isFading = false;
  const doorPrompt = requireElement("door-prompt");
  /** A short message in the prompt's place, such as why the player cannot get out yet. */
  let notice: { text: string; until: number } | null = null;
  const fadeScreen = requireElement("fade-screen");
  /** What the player holds from their inventory. */
  let heldItem: Item = "hands";
  /** Where a press on the view started, to tell a click (use the item) from a drag (look). */
  let pressStartX = 0;
  let pressStartY = 0;
  const inventoryBar = requireElement("inventory");
  const crosshair = requireElement("crosshair");
  /** True while the game itself is letting go of the pointer, so it does not count as Esc. */
  let isReleasingPointer = false;
  let lastAimCheckAt = 0;
  /** The paint of the car being driven, or null for the player's own sports car. */
  let vehicleColor: string | null = null;
  const heldActions = new Set<Action>();
  /** The player's helicopter: flown, or standing where it was left, at first on the helipad. */
  let heli: HeliState = parkedHeli(0, 0, 0, HELIPAD_HEADING);
  let heliAt: LngLat = HELIPAD;
  const flightInstruments = createFlightInstruments(requireElement("flight-gauges"));
  stage.showParkedAircraft(aircraftPose());
  /** Which on-screen button each finger or mouse press is holding down. */
  const padPointers = new Map<number, Action>();

  /** The campaign: chapters of a story, each sending the player to landmarks. */
  const campaign = createCampaignPanel({
    panel: requireElement("hud-campaign"),
    places,
    // Flying counts as neither driving nor walking for the campaign's stops.
    player: () => (playMode && playMode !== "flying" ? { position, mode: playMode } : null),
    setTarget(spot) {
      stage.showBeacon(spot);
      options.onDeliveryTarget(spot);
    },
    isDeliveryUnderway: () => delivery !== null,
  });

  /** What stops the player: the walls of buildings, and the edge of the map, or indoors, its walls and furniture. */
  const isBlocked = (point: LngLat): boolean => {
    if (indoors) {
      return stage.isBlockedInside(point);
    }
    if (roofMeters > 0) {
      // Up on a roof or falling, only anything much taller holds the walker back. Off an
      // edge, they fall.
      return (
        options.isOutsideWorld(point) ||
        isWalledAbove(point, roofMeters, stage.surfaceHeightAt, ROOF_EDGE_CLEARANCE_METERS)
      );
    }
    const isDriving = playMode === "driving";
    return (
      options.isOutsideWorld(point) ||
      isBlockedByBuildings(
        point,
        footprints,
        isDriving ? CAR_CLEARANCE_METERS : WALKER_CLEARANCE_METERS,
      ) ||
      (!isDriving &&
        nearbyParkedCars.some(
          (parked) => distanceMeters(point, parked.position) < PARKED_CAR_WALKER_RADIUS_METERS,
        )) ||
      (!isDriving && isInsideTraffic(point)) ||
      closeSolids.some((obstacle) =>
        isDriving
          ? carCircles(point).some(
              (circle) =>
                distanceMeters(circle, obstacle.position) <
                obstacle.radiusMeters + CAR_CIRCLE_RADIUS_METERS,
            )
          : distanceMeters(point, obstacle.position) < obstacle.radiusMeters + WALKER_RADIUS_METERS,
      )
    );
  };

  /** How far east and north of where traffic was last looked for a spot is, in metres. */
  function fromTrafficOrigin(point: LngLat): [number, number] {
    return [
      (point.lng - trafficOrigin.lng) *
        METERS_PER_DEGREE_LATITUDE *
        Math.cos((trafficOrigin.lat * Math.PI) / 180),
      (point.lat - trafficOrigin.lat) * METERS_PER_DEGREE_LATITUDE,
    ];
  }

  /** Finds the traffic round the player, for this frame's bumps. */
  function findTraffic(): void {
    trafficOrigin = position;
    nearbyTraffic =
      indoors || roofMeters > 0 ? [] : stage.trafficNear(position, TRAFFIC_RANGE_METERS);
  }

  /** Whether a walker at a spot would be inside a car or bus in traffic. */
  function isInsideTraffic(point: LngLat): boolean {
    if (nearbyTraffic.length === 0) {
      return false;
    }
    const [east, north] = fromTrafficOrigin(point);
    return nearbyTraffic.some((body) => {
      const radians = (body.heading * Math.PI) / 180;
      const [toEast, toNorth] = [east - body.east, north - body.north];
      const ahead = toEast * Math.sin(radians) + toNorth * Math.cos(radians);
      const right = toEast * Math.cos(radians) - toNorth * Math.sin(radians);
      return (
        Math.abs(ahead) < body.halfLength + WALKER_RADIUS_METERS &&
        Math.abs(right) < body.halfWidth + WALKER_RADIUS_METERS
      );
    });
  }

  /** The player's car as a box at a spot, for meeting traffic. */
  function carBoxAt(point: LngLat): CarBox {
    const [east, north] = fromTrafficOrigin(point);
    return { east, north, heading, ...VEHICLE_SIZES.car };
  }

  /**
   * The vehicle in traffic that the car would drive further into by moving to a spot, and
   * the way out of it, or null if the way is clear. A car already touching one can pull away.
   */
  function trafficInTheWay(to: LngLat): { body: TrafficBody; away: [number, number] } | null {
    const before = carBoxAt(position);
    const after = carBoxAt(to);
    let hit: { body: TrafficBody; away: [number, number] } | null = null;
    let deepest = 0;
    for (const body of nearbyTraffic) {
      const overlap = boxOverlap(after, body);
      if (
        overlap &&
        overlap.depth > deepest &&
        overlap.depth > (boxOverlap(before, body)?.depth ?? 0) + 1e-4
      ) {
        deepest = overlap.depth;
        hit = { body, away: overlap.away };
      }
    }
    return hit;
  }

  /**
   * The car and another vehicle hit: they share their momentum by speed and weight. The
   * car's speed changes, a blow from the side turns it, and it crashes as hard as its speed
   * changed. Returns how the other vehicle's velocity changes.
   */
  function takeBlow(
    otherHeading: number,
    otherSpeed: number,
    otherMass: number,
    away: [number, number],
  ): [number, number] {
    const mine = velocityOf(heading, speed);
    const blow = exchangeMomentum(
      mine,
      VEHICLE_SIZES.car.mass,
      velocityOf(otherHeading, otherSpeed),
      otherMass,
      away,
    );
    const radians = (heading * Math.PI) / 180;
    const [aheadEast, aheadNorth] = [Math.sin(radians), Math.cos(radians)];
    const [east, north] = [mine[0] + blow.first[0], mine[1] + blow.first[1]];
    speed = east * aheadEast + north * aheadNorth;
    const sideways = east * aheadNorth - north * aheadEast;
    const turn = Math.max(
      -MOST_KNOCK_TURN_DEGREES,
      Math.min(MOST_KNOCK_TURN_DEGREES, sideways * KNOCK_TURN_DEGREES_PER_METER_PER_SECOND),
    );
    heading = (heading + turn + 360) % 360;
    const strength = Math.min(1, Math.hypot(...blow.first) / HARDEST_CRASH_METERS_PER_SECOND);
    if (strength > 0.05) {
      crash(strength);
    }
    return blow.second;
  }

  /** Traffic that drove into the player: a car is shunted; someone on foot is knocked and hurt. */
  function feelTrafficBumps(now: number): void {
    for (const bump of stage.takeTrafficBumps()) {
      if (playMode === "driving") {
        takeBlow(bump.heading, bump.speed, bump.mass, velocityOf(bump.heading, 1));
      } else if (playMode === "walking") {
        hurt(Math.min(MOST_BUMP_HURT, bump.speed * BUMP_HURT_PER_METER_PER_SECOND), now);
        options.sounds.impact(Math.min(1, bump.speed / HARDEST_CRASH_METERS_PER_SECOND));
      }
    }
  }

  /** The middles of the circles the car is checked as, along its length, if it were at a spot. */
  function carCircles(point: LngLat): LngLat[] {
    return [-1, 0, 1].map((step) =>
      movePosition(point, heading, step * CAR_CIRCLE_SPACING_METERS, 0),
    );
  }

  /** Finds the obstacles right round the player, for this frame's bumps. */
  function findCloseObstacles(): void {
    const close = nearbyObstacles.filter(
      (obstacle) => distanceMeters(position, obstacle.position) < CLOSE_OBSTACLE_METERS,
    );
    closeSolids = close.filter((obstacle) => !obstacle.isLight);
    closeProps = close.filter((obstacle) => obstacle.isLight);
  }

  /** The way out from whatever the car is pressed against: away from the blocked side. */
  function facingAwayFromObstacle(): number {
    let blockedEast = 0;
    let blockedNorth = 0;
    for (let way = 0; way < 16; way += 1) {
      const probe = way * 22.5;
      const spot = movePosition(position, probe, 0.8, 0);
      if (isBlocked(spot) || isStoppedByParkedCar(position, spot, heading, nearbyParkedCars)) {
        blockedEast += Math.sin((probe * Math.PI) / 180);
        blockedNorth += Math.cos((probe * Math.PI) / 180);
      }
    }
    if (blockedEast === 0 && blockedNorth === 0) {
      // Nothing found: count it as head-on.
      return (heading + (speed >= 0 ? 180 : 0)) % 360;
    }
    return ((Math.atan2(-blockedEast, -blockedNorth) * 180) / Math.PI + 360) % 360;
  }

  /** A crash: the camera shakes, it makes a noise, the car is damaged, and a hard one hurts. */
  function crash(strength: number): void {
    shake = Math.max(shake, strength);
    options.sounds.impact(strength);
    carDamage = Math.min(1, carDamage + damageFrom(strength));
    if (strength > HURTS_FROM_CRASH_STRENGTH) {
      hurt((strength - HURTS_FROM_CRASH_STRENGTH) * CRASH_DAMAGE, performance.now());
    }
  }

  /** Knocks over any light prop the car has driven into, which slows it a little. */
  function knockOverProps(): void {
    for (const prop of closeProps) {
      const meters = distanceMeters(position, prop.position);
      const bearing = (bearingBetween(position, prop.position) * Math.PI) / 180;
      const isHit = isUnderCar(
        0,
        0,
        heading,
        Math.sin(bearing) * meters,
        Math.cos(bearing) * meters,
        CAR_HALF_LENGTH_METERS + prop.radiusMeters,
        CAR_CIRCLE_RADIUS_METERS + prop.radiusMeters,
      );
      if (isHit && Math.abs(speed) > 0.5) {
        stage.knockOver(prop.id, speed > 0 ? heading : (heading + 180) % 360, Math.abs(speed));
        nearbyObstacles = nearbyObstacles.filter((obstacle) => obstacle.id !== prop.id);
        closeProps = closeProps.filter((obstacle) => obstacle.id !== prop.id);
        speed *= SPEED_KEPT_HITTING_PROP;
        shake = Math.max(shake, 0.15);
        options.sounds.impact(0.2);
      }
    }
  }

  /** People the car hit slow it down: a lot for someone knocked down, a little for a nudge. */
  function feelCarHits(): void {
    const hits = stage.takeCarHits();
    if (hits.knocked > 0) {
      speed *= SPEED_KEPT_HITTING_PERSON ** hits.knocked;
      shake = Math.max(shake, 0.35);
      options.sounds.impact(0.35);
    }
    speed *= SPEED_KEPT_PUSHING_PERSON ** hits.pushed;
  }

  function refreshFootprints(around: LngLat): void {
    footprints = options.footprintsNear(around, COLLISION_RANGE_METERS);
    nearbyParkedCars = parkedCars.filter(
      (parked) => distanceMeters(around, parked.position) < COLLISION_RANGE_METERS,
    );
    nearbyObstacles = stage.obstaclesNear(around, OBSTACLE_RANGE_METERS);
  }

  /** The parked car nearest the player, if it is near enough to get into. */
  function carBeside(): VehiclePose | null {
    let nearest: VehiclePose | null = null;
    let nearestMeters = ENTER_CAR_METERS;
    for (const parked of nearbyParkedCars) {
      const meters = distanceMeters(position, parked.position);
      if (meters < nearestMeters) {
        nearest = parked;
        nearestMeters = meters;
      }
    }
    return nearest;
  }

  /** Where the helicopter is and how it sits, for drawing. */
  function aircraftPose(): AircraftPose {
    return {
      position: heliAt,
      altitude: heli.altitude,
      heading: heli.heading,
      pitch: heli.pitch,
      roll: heli.roll,
      rotor: heli.rotor,
      damage: heli.damage,
    };
  }

  /** True if the player, on foot, is close enough to the helicopter, on the ground or the same roof, to climb in. */
  function isBesideHeli(): boolean {
    return (
      heli.damage < 1 &&
      heli.isLanded &&
      Math.abs(heli.altitude - roofMeters) < 1 &&
      distanceMeters(position, heliAt) < ENTER_HELI_METERS
    );
  }

  /** A fresh helicopter, back on its helipad, after the last one was wrecked. */
  function replaceHeli(): void {
    heli = parkedHeli(0, 0, 0, HELIPAD_HEADING);
    heliAt = HELIPAD;
    stage.showParkedAircraft(aircraftPose());
  }

  /** Leaves the car being driven parked where it is. */
  function parkCar(): void {
    parkedCars.push({ position, heading, color: vehicleColor, damage: carDamage });
    stage.showParkedCars(parkedCars);
    refreshFootprints(position);
  }

  /** Takes a car out of the parked ones, to be driven. */
  function unpark(car: VehiclePose): void {
    const index = parkedCars.indexOf(car);
    if (index >= 0) {
      parkedCars.splice(index, 1);
    }
    stage.showParkedCars(parkedCars);
    refreshFootprints(position);
  }

  /** E: gets out of the car when it has stopped, or into a parked car beside the player. */
  /** Fades the picture to black, does something while it is black, and fades back in. */
  function fadeThrough(action: () => void): void {
    isFading = true;
    releaseEverything();
    fadeScreen.classList.add("is-black");
    window.setTimeout(() => {
      action();
      fadeScreen.classList.remove("is-black");
      isFading = false;
    }, FADE_MS);
  }

  /** Goes in at a door, to the inside of its building. */
  function goIn(door: { id: number }): void {
    fadeThrough(() => {
      const entry = stage.enterBuilding(door.id);
      indoors = { ceilingMeters: entry.ceilingMeters };
      eyeHeight = Math.min(eyeHeight, stage.startingEyeHeightMeters);
      jumpHeight = 0;
      jumpSpeed = 0;
      standAt(entry.start.position, entry.start.heading);
    });
  }

  /** Leaves the building at once, back out of its door; `withFade` fades the picture first. */
  function goOut(withFade: boolean): void {
    const leave = (): void => {
      const outside = stage.leaveBuilding();
      indoors = null;
      refreshFootprints(outside.position);
      placePlayer(outside.position, outside.heading);
    };
    if (withFade) {
      fadeThrough(leave);
    } else {
      leave();
    }
  }

  /** E: leaves by the door indoors; outdoors, goes in at a door or into or out of a car, whichever is nearest. */
  function useNearby(): void {
    if (indoors) {
      if (stage.isAtBuildingExit(position)) {
        goOut(true);
      }
      return;
    }
    if (playMode === "flying") {
      start("walking");
      return;
    }
    if (playMode === "walking" && roofMeters > 0) {
      // On a roof the only way down is the helicopter.
      if (isBesideHeli()) {
        start("flying");
      } else {
        notice = { text: "Fly the helicopter to get down", until: performance.now() + 2000 };
        renderDoorPrompt();
      }
      return;
    }
    if (playMode === "walking") {
      const door = stage.doorNear(position, DOOR_REACH_METERS);
      const car = carBeside();
      if (door && (!car || distanceMeters(position, car.position) > DOOR_REACH_METERS)) {
        goIn(door);
        return;
      }
      if (isBesideHeli() && (!car || distanceMeters(position, car.position) > 3)) {
        start("flying");
        return;
      }
    }
    toggleCar();
  }

  /** Shows what E would do here: go in at a door, or leave by one. */
  function renderDoorPrompt(): void {
    let text = "";
    if (notice && performance.now() < notice.until) {
      text = notice.text;
    } else if (playMode === "walking" && !isFading) {
      if (indoors) {
        text = stage.isAtBuildingExit(position) ? "Leave" : "";
      } else if (roofMeters > 0) {
        text = isBesideHeli() ? "Fly the helicopter" : "";
      } else {
        const door = stage.doorNear(position, DOOR_REACH_METERS);
        text = door ? `Enter ${door.name}` : isBesideHeli() ? "Fly the helicopter" : "";
      }
    } else if (playMode === "flying") {
      text = heli.isLanded ? "Get out" : "Jump out";
    }
    doorPrompt.hidden = text === "";
    doorPrompt.firstElementChild?.replaceChildren(text === "Jump out" ? "G" : "E");
    if (text) {
      doorPrompt.lastElementChild?.replaceChildren(text);
    }
  }

  function toggleCar(): void {
    if (playMode === "driving") {
      if (Math.abs(speed) <= SLOWEST_TO_GET_OUT) {
        start("walking");
      }
      return;
    }
    const car = carBeside();
    if (car) {
      start("driving", undefined, car);
    }
  }

  /** Behind the car, or closer to it if a building is in the way of the usual spot. */
  function chaseCameraSpot(): LngLat {
    for (const distance of CHASE_DISTANCES_METERS) {
      const spot = movePosition(position, chaseHeading, -distance, 0);
      if (!isInsideAnyFootprint(spot, footprints)) {
        return spot;
      }
    }
    return position;
  }

  /** Behind and above the helicopter, or closer if a building stands in the way there. */
  function heliCameraSpot(): LngLat {
    const eye = heli.altitude + HELI_CHASE.above;
    for (const distance of HELI_CHASE.distances) {
      const spot = movePosition(heliAt, chaseHeading, -distance, 0);
      if (stage.surfaceHeightAt(spot) < eye - 1) {
        return spot;
      }
    }
    return heliAt;
  }

  function moveCamera(): void {
    if (playMode === "flying") {
      const time = performance.now() / 1000;
      // A crash rattles the view; low down, the rotor's buffeting shakes it gently too.
      const below = stage.surfaceHeightAt(heliAt);
      const buffet =
        heli.rotor * Math.max(0, 1 - (heli.altitude - below) / BUFFET_BELOW_METERS) * 0.3 +
        Math.min(0.25, groundSpeed(heli) / 160);
      const rattle = (shake + buffet) * SHAKE_DEGREES * 0.5;
      stage.show({
        camera: heliCameraSpot(),
        heading: (chaseHeading + rattle * Math.sin(time * 37) + 360) % 360,
        lookPitch: HELI_CHASE.lookPitch + rattle * 0.8 * Math.sin(time * 49 + 1),
        eyeHeightMeters: heli.altitude + HELI_CHASE.above + shake * 0.3 * Math.sin(time * 61 + 2),
        vehicle: null,
        aircraft: aircraftPose(),
        heldItem: null,
        // Wider at speed, for a sense of rushing along.
        extraFieldOfViewDegrees: Math.min(8, groundSpeed(heli) / 5),
        vehicleSpeed: 0,
        vehicleDamage: 0,
      });
    } else if (playMode === "driving") {
      // A crash rattles the camera, dying away.
      const time = performance.now() / 1000;
      const rattle = shake * SHAKE_DEGREES;
      stage.show({
        camera: chaseCameraSpot(),
        heading: (chaseHeading + rattle * Math.sin(time * 41) + 360) % 360,
        lookPitch: CHASE_LOOK_PITCH + rattle * 0.8 * Math.sin(time * 53 + 1),
        eyeHeightMeters: CHASE_HEIGHT_METERS + shake * 0.25 * Math.sin(time * 67 + 2),
        vehicle: { position, heading, color: vehicleColor },
        aircraft: null,
        heldItem: null,
        extraFieldOfViewDegrees: 0,
        vehicleSpeed: speed,
        vehicleDamage: carDamage,
      });
    } else {
      // Head bob with each stride, bigger when sprinting, with a slight shake at full tilt.
      const bob =
        Number(isStriding) *
        Math.sin(stridePhase * 2) *
        (BOB_WALKING_METERS + (BOB_SPRINTING_METERS - BOB_WALKING_METERS) * sprintAmount);
      const shake = SPRINT_SHAKE_DEGREES * sprintAmount * Number(isStriding);
      // A jab jolts the view forward, and further when it connects.
      const jolt =
        Math.sin(punchJoltProgress() * Math.PI) * PUNCH_JOLT_DEGREES * (didPunchLand ? 1 : 0.4);
      // After a hard landing the view drops, nods and shakes, and comes back up.
      const stagger = staggerAmount();
      const landingShake = STAGGER_SHAKE_DEGREES * stagger * Math.sin(performance.now() * 0.07);
      stage.show({
        camera: position,
        heading: (heading + Math.sin(stridePhase) * shake + jolt * 0.5 + landingShake + 360) % 360,
        lookPitch:
          lookPitch +
          Math.sin(stridePhase * 2 + 0.6) * shake -
          jolt -
          STAGGER_NOD_DEGREES * stagger,
        eyeHeightMeters:
          Math.max(LOWEST_EYE_HEIGHT_METERS, eyeHeight - STAGGER_DIP_METERS * stagger) +
          roofMeters +
          jumpHeight +
          bob,
        extraFieldOfViewDegrees: SPRINT_EXTRA_FIELD_OF_VIEW_DEGREES * sprintAmount,
        vehicle: null,
        aircraft: null,
        heldItem,
        vehicleSpeed: 0,
        vehicleDamage: 0,
      });
    }
  }

  function renderNearby(): void {
    const nearby = findNearbyPlace(position, heading, places, Infinity);
    // Rounded so the panel is not rebuilt on every step.
    const meters = nearby ? Math.max(5, Math.round(nearby.distanceMeters / 5) * 5) : 0;
    const description = nearby ? `${nearby.place.id}|${meters}|${nearby.direction}` : "none";
    if (description === shownNearby) {
      return;
    }
    shownNearby = description;
    if (!nearby) {
      nearbyPanel.replaceChildren(createElement("p", { text: "No campus landmarks to point to." }));
      return;
    }
    nearbyPanel.replaceChildren(
      createElement("p", { className: "note", text: "Nearest landmark" }),
      createElement("p", { className: "hud-nearby-name", text: nearby.place.name }),
      createElement("p", { text: `About ${meters} m ${nearby.direction}` }),
    );
  }

  function renderStatus(): void {
    if (playMode === "driving") {
      // The dashboard dials show the speed; the panel only needs the landmark and the jobs.
      statusReadout.replaceChildren();
      return;
    }
    if (playMode === "flying") {
      // The instruments show speed and height; the panel says how the helicopter is doing.
      const condition =
        heli.damage >= 0.6
          ? " The helicopter is badly damaged: land soon."
          : heli.damage >= 0.25
            ? " The helicopter is damaged."
            : "";
      const state = heli.isLanded
        ? heli.rotor < 0.8
          ? "Rotor spinning up. Hold Space to lift off."
          : "On the ground. Hold Space to lift off."
        : "Flying.";
      statusReadout.textContent = `${state}${condition}`;
      return;
    }
    const walked =
      metersTravelled < 1
        ? "You have not moved yet."
        : `Walked ${Math.round(metersTravelled)} m, about ${minutesToWalk(metersTravelled)} min on foot in real life.`;
    const downed = stage.dronesDown();
    const drones = downed > 0 ? ` Drones down: ${downed}.` : "";
    const prompt = `${drones}${carBeside() ? " Press E to get in the car." : ""}`;
    statusReadout.textContent = `${walked} Your view is ${Math.round(eyeHeight)} m above the ground.${prompt}`;
  }

  function panelButton(text: string, className: string, onClick: () => void): HTMLButtonElement {
    const button = createElement("button", { className, text, attributes: { type: "button" } });
    button.addEventListener("click", onClick);
    return button;
  }

  /**
   * Rebuilds the delivery panel. It is only rebuilt when a delivery starts or ends, not while
   * one is underway, so that its buttons are never swapped out in the middle of a click.
   */
  function renderMission(): void {
    clockReadout = null;
    distanceReadout = null;
    missionPanel.hidden = playMode !== "driving";
    if (delivery) {
      clockReadout = createElement("p", { className: "hud-clock" });
      distanceReadout = createElement("p");
      missionPanel.replaceChildren(
        createElement("p", {
          className: "note",
          text: delivery.restartFrom ? "Grainger Dash" : "Delivery",
        }),
        createElement("p", {
          className: "hud-nearby-name",
          text: `To ${delivery.destination.name}`,
        }),
        createElement("p", {
          className: "note",
          text: `Drive into the beam of light on ${delivery.destination.street}.`,
        }),
        clockReadout,
        distanceReadout,
        panelButton("Give up", "link-button", () => {
          deliveryResult = delivery?.restartFrom
            ? "Grainger Dash called off."
            : "Delivery called off.";
          endDelivery();
        }),
      );
      updateDeliveryReadouts(performance.now());
      return;
    }

    const parts: HTMLElement[] = [createElement("p", { className: "note", text: "Deliveries" })];
    if (deliveryResult !== "") {
      parts.push(createElement("p", { text: deliveryResult }));
    }
    if (deliveriesMade > 0) {
      parts.push(
        createElement("p", { className: "note", text: `Delivered so far: ${deliveriesMade}` }),
      );
    }
    const retryDestination = missedDestination;
    if (retryDestination) {
      parts.push(
        panelButton(`Try ${retryDestination.name} again`, "secondary-button", () =>
          startDelivery(retryDestination),
        ),
      );
    }
    parts.push(
      panelButton(
        deliveriesMade > 0 || retryDestination ? "New delivery (B)" : "Start a delivery (B)",
        "primary-button",
        () => startDelivery(),
      ),
      panelButton("Grainger Dash (J)", "secondary-button", () => startGraingerDash()),
    );
    missionPanel.replaceChildren(...parts);
  }

  function updateDeliveryReadouts(now: number): { meters: number; secondsLeft: number } | null {
    if (!delivery) {
      return null;
    }
    const secondsLeft = delivery.timeLimitSeconds - (now - delivery.startedAt) / 1000;
    const dropOff = delivery.destination.dropOff;
    const meters = distanceMeters(position, dropOff);
    if (clockReadout && distanceReadout) {
      const direction = relativeDirection(chaseHeading, bearingBetween(position, dropOff));
      clockReadout.textContent = `${formatClock(secondsLeft)} left`;
      distanceReadout.textContent = `${Math.round(meters / 5) * 5} m ${direction}`;
    }
    return { meters, secondsLeft };
  }

  function endDelivery(): void {
    delivery = null;
    stage.showBeacon(null);
    options.onDeliveryTarget(null);
    renderMission();
  }

  /** Starts a delivery to the given place, or to one picked at random if none is given. */
  function startDelivery(destination?: Place): void {
    if (playMode !== "driving") {
      return;
    }
    if (campaign.isBusy()) {
      deliveryResult = "Finish or give up the campaign chapter first.";
      renderMission();
      return;
    }
    const target =
      destination ?? pickDestination(position, places, lastDestination?.id ?? null, Math.random);
    if (!target) {
      deliveryResult =
        "There is nowhere far enough from here to deliver to. Drive on and try again.";
      renderMission();
      return;
    }
    delivery = {
      destination: target,
      timeLimitSeconds: timeLimitSeconds(distanceMeters(position, target.dropOff)),
      startedAt: performance.now(),
    };
    deliveryResult = "";
    missedDestination = null;
    stage.showBeacon(target.dropOff);
    options.onDeliveryTarget(target.dropOff);
    renderMission();
  }

  /**
   * Starts the Grainger Dash: the car is put at the Illini Union and has a set time to reach
   * Grainger Library. Starting it again, or running out of time, begins it again from the Union.
   */
  function startGraingerDash(): void {
    if (playMode !== "driving") {
      return;
    }
    if (campaign.isBusy()) {
      deliveryResult = "Finish or give up the campaign chapter first.";
      renderMission();
      return;
    }
    const from = places.find((place) => place.id === GRAINGER_DASH.fromPlaceId);
    const to = places.find((place) => place.id === GRAINGER_DASH.toPlaceId);
    if (!from || !to) {
      return;
    }
    placePlayer(from.dropOff, GRAINGER_DASH.startHeading);
    delivery = {
      destination: to,
      timeLimitSeconds: GRAINGER_DASH.timeLimitSeconds,
      startedAt: performance.now(),
      restartFrom: from,
    };
    missedDestination = null;
    stage.showBeacon(to.dropOff);
    options.onDeliveryTarget(to.dropOff);
    renderMission();
  }

  /** Counts the clock down and ends the delivery when the car arrives or time runs out. */
  function checkDelivery(now: number): void {
    const progress = updateDeliveryReadouts(now);
    if (!delivery || !progress) {
      return;
    }
    const { destination } = delivery;
    const status = deliveryStatus(progress.meters, progress.secondsLeft);
    if (delivery.restartFrom) {
      if (status === "delivered") {
        deliveryResult = `Grainger Dash done with ${formatClock(progress.secondsLeft)} to spare.`;
        endDelivery();
      } else if (status === "outOfTime") {
        deliveryResult = `Out of time, ${Math.round(progress.meters)} m short. Back to the Union: go again!`;
        startGraingerDash();
        notice = { text: deliveryResult, until: performance.now() + 3000 };
        renderDoorPrompt();
      }
      return;
    }
    if (status === "delivered") {
      deliveriesMade += 1;
      lastDestination = destination;
      deliveryResult = `Delivered to ${destination.name} with ${formatClock(progress.secondsLeft)} to spare.`;
      endDelivery();
    } else if (status === "outOfTime") {
      missedDestination = destination;
      deliveryResult = `Out of time, ${Math.round(progress.meters)} m short of ${destination.name}.`;
      endDelivery();
    }
  }

  function axis(positive: Action, negative: Action): number {
    return Number(heldActions.has(positive)) - Number(heldActions.has(negative));
  }

  /** Moves the car for one frame. Returns true if the camera needs to move. */
  function stepCar(seconds: number): boolean {
    findCloseObstacles();
    findTraffic();
    // A damaged car pulls to one side and cannot reach its top speed.
    const handling = handlingOf(carDamage);
    const pull = Math.abs(speed) > 1 ? handling.steerPull : 0;
    // On ice the tyres barely grip: steering does less, and speeding up or braking is slow.
    const ice = stage.iceUnder(position);
    const steer =
      Math.max(-1, Math.min(1, axis("right", "left") + axis("turnRight", "turnLeft") + pull)) *
      (1 - ICE_STEER_LOSS * ice);
    const speedBefore = speed;
    speed = nextSpeed(
      speed,
      { throttle: axis("forward", "back"), steer, handbrake: heldActions.has("handbrake") },
      seconds,
    );
    speed = speedBefore + (speed - speedBefore) * (1 - ICE_GRIP_LOSS * ice);
    speed = Math.min(speed, TOP_SPEED_METERS_PER_SECOND * handling.topSpeedShare);
    heading = (heading + turnRateDegrees(speed, steer) * seconds + 360) % 360;

    if (speed !== 0) {
      const before = position;
      const wanted = Math.abs(speed * seconds);
      const reached = stepWithCollisions(
        position,
        heading,
        speed * seconds,
        0,
        (point) =>
          isBlocked(point) || isStoppedByParkedCar(position, point, heading, nearbyParkedCars),
      );
      // Checked again on its own: a car already touching a wall or a post is let go anywhere
      // by the step above, and that must not carry it through a parked car.
      const isClearOfParked = !isStoppedByParkedCar(position, reached, heading, nearbyParkedCars);
      // Traffic: the car stops against a car or bus instead of driving through it, and the
      // two share their momentum.
      const vehicleHit = isClearOfParked ? trafficInTheWay(reached) : null;
      if (vehicleHit) {
        const { body, away } = vehicleHit;
        stage.shoveTraffic(body.id, ...takeBlow(body.heading, body.speed, body.mass, away));
      } else if (isClearOfParked) {
        position = reached;
      }
      const moved = distanceMeters(before, position);
      metersTravelled += moved;
      if (!vehicleHit && moved < wanted * 0.98) {
        // Hit something: head-on it stops and bounces back; at an angle it scrapes along.
        const result = crashInto(speed, heading, facingAwayFromObstacle());
        speed = result.speed;
        if (result.strength > 0.08) {
          crash(result.strength);
        }
      }
    }
    knockOverProps();
    feelCarHits();
    shake = Math.max(0, shake - SHAKE_FADE_PER_SECOND * seconds);

    const cameraTurn = shortestTurn(chaseHeading, heading);
    chaseHeading =
      (chaseHeading + cameraTurn * Math.min(1, CHASE_CATCH_UP_PER_SECOND * seconds) + 360) % 360;
    return speed !== 0 || Math.abs(cameraTurn) > 0.05 || shake > 0;
  }

  /**
   * Flies the helicopter for one frame: the stick, pedals and collective, then walls and trees
   * in the way, then the ground or a roof. Crashes damage it and hurt the pilot; a wreck is
   * WASTED. Returns true: the camera always moves, with the rotor turning.
   */
  function stepHelicopter(seconds: number, now: number): boolean {
    findCloseObstacles();
    const controls: HeliControls = {
      pitch: axis("forward", "back"),
      roll: axis("right", "left"),
      yaw: Math.max(-1, Math.min(1, axis("turnRight", "turnLeft") + axis("yawRight", "yawLeft"))),
      lift: heldActions.has("handbrake") ? 1 : isRunning ? -1 : 0,
      isEngineOn: true,
    };
    let next = stepHeli(
      { ...heli, east: 0, north: 0 },
      controls,
      seconds,
      heli.altitude - stage.surfaceHeightAt(heliAt),
    );
    let impact: Impact = { damage: 0, strength: 0 };
    const moved = movePosition(heliAt, 0, next.north, next.east);
    const groundHere = stage.surfaceHeightAt(heliAt);
    const groundThere = stage.surfaceHeightAt(moved);
    const awayFrom = (from: LngLat, to: LngLat): [number, number] => {
      const bearing = (bearingBetween(from, to) * Math.PI) / 180;
      return [Math.sin(bearing), Math.cos(bearing)];
    };
    if (
      options.isOutsideWorld(moved) ||
      (groundThere > next.altitude + 0.2 && groundThere > groundHere + 0.5)
    ) {
      // Into the side of a building taller than it is flying: it hits the wall.
      const hit = hitWall(next, ...awayFrom(moved, heliAt));
      next = hit.state;
      impact = hit.impact;
    } else {
      // The rotor strikes trees below their tops, and posts and the like lower down.
      const height = next.altitude - groundThere;
      const struck = closeSolids.find(
        (solid) =>
          height <
            (solid.radiusMeters >= 0.3 && solid.radiusMeters <= 0.4
              ? TREE_TOP_METERS
              : LOW_OBSTACLE_TOP_METERS) &&
          distanceMeters(moved, solid.position) < ROTOR_CLEARANCE_METERS + solid.radiusMeters,
      );
      if (struck) {
        const hit = hitWall(next, ...awayFrom(struck.position, heliAt));
        next = hit.state;
        impact = hit.impact;
      } else {
        heliAt = moved;
      }
    }
    const landing = touchDown(next, stage.surfaceHeightAt(heliAt));
    next = landing.state;
    if (landing.impact.strength > impact.strength) {
      impact = landing.impact;
    }
    heli = { ...next, east: 0, north: 0 };
    position = heliAt;
    heading = heli.heading;
    if (impact.strength > 0.15) {
      shake = Math.max(shake, impact.strength);
      options.sounds.impact(Math.min(1, impact.strength));
    }
    if (impact.damage > 0) {
      hurt(impact.damage * HELI_CRASH_HURT, now);
    }
    if (heli.damage >= 1 && !ending) {
      endPlay("wasted", now);
    }
    shake = Math.max(0, shake - SHAKE_FADE_PER_SECOND * seconds);
    const cameraTurn = shortestTurn(chaseHeading, heli.heading);
    chaseHeading =
      (chaseHeading + cameraTurn * Math.min(1, CHASE_CATCH_UP_PER_SECOND * seconds) + 360) % 360;
    // The engine works harder climbing and pushing hard; the sound shows it.
    const tilt = Math.max(Math.abs(heli.pitch), Math.abs(heli.roll)) / MOST_PITCH_DEGREES;
    options.sounds.setRotor(heli.rotor, 0.3 + 0.5 * Math.max(0, controls.lift) + 0.3 * tilt);
    return true;
  }

  /** A helicopter left with its rotor turning winds down, heard while near it. */
  function windDownHeli(seconds: number): void {
    if (heli.rotor <= 0) {
      return;
    }
    heli = stepHeli(heli, { pitch: 0, roll: 0, yaw: 0, lift: 0, isEngineOn: false }, seconds);
    stage.showParkedAircraft(aircraftPose());
    const nearness = Math.max(0, 1 - distanceMeters(position, heliAt) / ROTOR_HEARD_WITHIN_METERS);
    options.sounds.setRotor(heli.rotor * nearness, 0);
  }

  /** Moves the walker for one frame. Returns true if the camera needs to move. */
  function stepWalker(seconds: number): boolean {
    findCloseObstacles();
    findTraffic();
    const turn = axis("turnRight", "turnLeft");
    const forward = axis("forward", "back");
    const right = axis("right", "left");
    const rise = axis("rise", "lower");
    // Sprinting is for going forward, and only while there is stamina for it.
    const isSprinting = isRunning && forward > 0 && canSprint(stamina);
    stamina = nextStamina(stamina, isSprinting, seconds);
    const sprintBefore = sprintAmount;
    sprintAmount = nextSprintAmount(sprintAmount, isSprinting, seconds);
    renderStamina();
    const isFalling = fallOneFrame(seconds);
    const isOnGround = !isFalling && jumpHeight === 0 && jumpSpeed === 0;
    if (isOnGround && heldActions.has("handbrake")) {
      jumpSpeed = JUMP_SPEED_METERS_PER_SECOND;
    }
    const isJumping = jumpHeight > 0 || jumpSpeed > 0;
    if (isJumping) {
      jumpSpeed -= GRAVITY_METERS_PER_SECOND_SQUARED * seconds;
      jumpHeight = Math.max(0, jumpHeight + jumpSpeed * seconds);
      if (jumpHeight === 0) {
        jumpSpeed = 0;
      }
    }
    isStriding = forward !== 0 || right !== 0;
    const stagger = staggerAmount();
    if (!isStriding && turn === 0 && rise === 0) {
      return isFalling || isJumping || stagger > 0 || sprintAmount !== sprintBefore;
    }
    const pace =
      WALK_METERS_PER_SECOND *
      (1 + (SPRINT_MULTIPLIER - 1) * sprintAmount) *
      (indoors ? INDOOR_PACE : 1) *
      (1 - STAGGER_SLOWS_BY * stagger);
    stridePhase += pace * seconds * BOB_RADIANS_PER_METER * Number(isStriding);
    const before = position;
    heading = (heading + turn * TURN_DEGREES_PER_SECOND * seconds + 360) % 360;
    // Indoors, the view cannot rise through the ceiling.
    const highest = indoors
      ? indoors.ceilingMeters - CEILING_CLEARANCE_METERS
      : HIGHEST_EYE_HEIGHT_METERS;
    eyeHeight = Math.min(
      highest,
      Math.max(LOWEST_EYE_HEIGHT_METERS, eyeHeight + rise * RISE_METERS_PER_SECOND * seconds),
    );
    position = stepWithCollisions(
      position,
      heading,
      forward * pace * seconds,
      right * pace * seconds,
      isBlocked,
    );
    metersTravelled += distanceMeters(before, position);
    followRoof();
    return true;
  }

  /**
   * Keeps a walker on a roof at the height of whatever part of it they are on, up a ledge or
   * a step down; past its edge, they start to fall, from as high as their jump took them.
   */
  function followRoof(): void {
    if (fall || roofMeters === 0 || indoors) {
      return;
    }
    const below = stage.surfaceHeightAt(position);
    if (below >= roofMeters - ROOF_STEP_METERS) {
      roofMeters = below;
      return;
    }
    fall = startFall(roofMeters + jumpHeight, jumpSpeed);
    jumpHeight = 0;
    jumpSpeed = 0;
  }

  /** Moves a fall on by a frame, and lands it. Returns true while still falling. */
  function fallOneFrame(seconds: number): boolean {
    if (!fall) {
      return false;
    }
    const next = nextFall(fall, stage.surfaceHeightAt(position), seconds);
    if ("fall" in next) {
      fall = next.fall;
      roofMeters = fall.feetMeters;
      return true;
    }
    land(next.landedMeters, fall.topMeters - next.landedMeters);
    return false;
  }

  /**
   * Feet back on the ground or a roof after a fall: a hard landing thuds, shakes the view and
   * hurts, more the further the drop, unless it is into water. Too far, and the player is wasted.
   */
  function land(surfaceMeters: number, dropMeters: number): void {
    fall = null;
    roofMeters = surfaceMeters > ABOVE_GROUND_METERS ? surfaceMeters : 0;
    if (roofMeters === 0) {
      refreshFootprints(position);
    }
    const isIntoWater = stage.isWaterAt(position);
    if (dropMeters > SAFE_FALL_METERS / 2) {
      const strength = Math.min(1, dropMeters / HARDEST_LANDING_METERS) * (isIntoWater ? 0.3 : 1);
      landing = { at: performance.now(), strength };
      options.sounds.impact(strength);
    }
    const damage = fallDamage(dropMeters, isIntoWater);
    if (damage > 0) {
      hurt(damage, performance.now());
    }
  }

  /** How far into the stagger after a hard landing: a quick drop, then a slower recovery. */
  function staggerAmount(): number {
    const progress = (performance.now() - landing.at) / STAGGER_MS;
    if (progress >= 1) {
      return 0;
    }
    return landing.strength * Math.sin((Math.min(1, progress * 5) * Math.PI) / 2) * (1 - progress);
  }

  function reportPlayer(): void {
    options.onPlayerMoved({
      position,
      heading: playMode === "driving" || playMode === "flying" ? chaseHeading : heading,
    });
  }

  /** The horn sounds, and shows on screen, only while it is held down in the car. */
  function setHonking(isHonking: boolean): void {
    if (isHonking !== honkIndicator.hidden) {
      return;
    }
    honkIndicator.hidden = !isHonking;
    options.sounds.setHorn(isHonking);
  }

  function frame(now: number): void {
    // A long gap, such as after the tab was in the background, must not become one huge step.
    const seconds = Math.min(0.1, (now - lastFrameAt) / 1000);
    lastFrameAt = now;
    setHonking(!isPaused && !ending && playMode === "driving" && heldActions.has("horn"));
    if (isPaused) {
      animationFrame = requestAnimationFrame(frame);
      return;
    }
    if (ending) {
      // The world goes on, but the player can do nothing until they are back on their feet.
      if (now - ending.at > END_SCREEN_MS) {
        respawn();
      }
      animationFrame = requestAnimationFrame(frame);
      return;
    }

    feelTrafficBumps(now);
    const hasMoved =
      playMode === "driving"
        ? stepCar(seconds)
        : playMode === "flying"
          ? stepHelicopter(seconds, now)
          : stepWalker(seconds);
    if (playMode !== "flying") {
      windDownHeli(seconds);
    }
    // Through a jab's jolt and a moment after, so the view settles back level.
    if (hasMoved || now - lastPunchAt < PUNCH_JOLT_MS * 2) {
      moveCamera();
    }
    if (playMode === "walking") {
      renderCrosshair(now);
    }
    if (playMode === "flying") {
      flightInstruments.update(
        groundSpeed(heli) * METERS_PER_SECOND_TO_KNOTS,
        heli.altitude * METERS_TO_FEET,
        heli.heading,
        seconds,
      );
    }
    if (playMode === "driving") {
      drivetrain = nextDrivetrain(drivetrain, speed, axis("forward", "back"), seconds);
      gauges.update(
        Math.abs(speed) * METERS_PER_SECOND_TO_MPH,
        drivetrain.rpm,
        gearLabel(drivetrain.gear),
        seconds,
      );
    }

    if (now - lastFootprintRefreshAt > FOOTPRINT_REFRESH_MS) {
      lastFootprintRefreshAt = now;
      refreshFootprints(position);
    }
    if (now - lastHudRefreshAt > HUD_REFRESH_MS) {
      lastHudRefreshAt = now;
      renderNearby();
      renderStatus();
      checkDelivery(now);
      campaign.update(now);
      checkWanted(now);
      checkHealth(now);
      renderDoorPrompt();
    }
    if (now - lastPlayerReportAt > PLAYER_REPORT_MS) {
      lastPlayerReportAt = now;
      reportPlayer();
    }
    animationFrame = requestAnimationFrame(frame);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    options.sounds.wake();
    if (isPaused || ending) {
      return;
    }
    // A cutscene is not a dialog that blocks the game: the player can drive on under it.
    if (isTypingTarget(event.target) || document.querySelector("dialog[open]:not(#cutscene)")) {
      return;
    }
    if (event.code === "Escape") {
      options.onPause();
      return;
    }
    if (event.code === "KeyB" && !delivery) {
      startDelivery();
      return;
    }
    if (event.code === "KeyJ") {
      startGraingerDash();
      return;
    }
    if (event.code === "KeyC") {
      campaign.playNext();
      return;
    }
    if (playMode === "flying" && event.code === "KeyG" && !heli.isLanded) {
      // G in the air jumps out, to fall.
      if (!isFading) {
        useNearby();
      }
      return;
    }
    if (playMode === "flying" && (event.code === "KeyQ" || event.code === "KeyE")) {
      // In the air, Q and E turn the nose; once landed, E gets out.
      if (event.code === "KeyE" && heli.isLanded) {
        if (!isFading) {
          useNearby();
        }
        return;
      }
      heldActions.add(event.code === "KeyQ" ? "yawLeft" : "yawRight");
      return;
    }
    if (event.code === "KeyE") {
      if (!isFading) {
        useNearby();
      }
      return;
    }
    const picked = itemForKey(event.code);
    if (picked) {
      pick(picked);
      return;
    }
    if (event.code === "KeyQ") {
      useItem();
      return;
    }
    isRunning = event.shiftKey;
    const action = KEY_ACTIONS[event.code];
    if (action) {
      heldActions.add(action);
      // Arrow keys and Space would otherwise scroll the page or press the focused button.
      event.preventDefault();
    }
  }

  function handleKeyUp(event: KeyboardEvent): void {
    isRunning = event.shiftKey;
    if (event.code === "KeyQ" || event.code === "KeyE") {
      heldActions.delete(event.code === "KeyQ" ? "yawLeft" : "yawRight");
    }
    const action = KEY_ACTIONS[event.code];
    if (action) {
      heldActions.delete(action);
    }
  }

  function releaseEverything(): void {
    heldActions.clear();
    padPointers.clear();
    isRunning = false;
  }

  function isPointerLocked(): boolean {
    return document.pointerLockElement === stage.lookSurface;
  }

  /** Lets go of the pointer, if it is locked, without that counting as the player pressing Esc. */
  function releasePointer(): void {
    if (isPointerLocked()) {
      isReleasingPointer = true;
      document.exitPointerLock();
    }
  }

  /**
   * The browser lets go of the pointer when Esc is pressed, without telling the page about the
   * key, so losing the lock while playing is taken as Esc: it pauses and opens the menu.
   */
  function handlePointerLockChange(): void {
    if (!isPointerLocked() && !isReleasingPointer && playMode !== null && !isPaused) {
      options.onPause();
    }
    isReleasingPointer = false;
  }

  /** With the pointer locked, the mouse turns the view, as in a first-person game. */
  function handleMouseLook(event: MouseEvent): void {
    if (!isPointerLocked() || isPaused) {
      return;
    }
    if (playMode === "flying" && !heli.isLanded) {
      // The mouse turns the helicopter's nose, like the pedals.
      heli = {
        ...heli,
        heading: (heli.heading + event.movementX * MOUSE_DEGREES_PER_PIXEL * 0.6 + 360) % 360,
      };
      return;
    }
    if (playMode !== "walking") {
      return;
    }
    heading = (heading + event.movementX * MOUSE_DEGREES_PER_PIXEL + 360) % 360;
    lookPitch = Math.min(
      HIGHEST_LOOK_PITCH,
      Math.max(LOWEST_LOOK_PITCH, lookPitch - event.movementY * MOUSE_DEGREES_PER_PIXEL),
    );
    moveCamera();
  }

  /** The crosshair's spread with movement, and whether it is on a person (then red). */
  function renderCrosshair(now: number): void {
    const isInAir = jumpHeight > 0;
    const spread = isInAir
      ? CROSSHAIR_SPREAD.jumping
      : Number(isStriding) *
        (CROSSHAIR_SPREAD.walking +
          (CROSSHAIR_SPREAD.sprinting - CROSSHAIR_SPREAD.walking) * sprintAmount);
    crosshair.style.setProperty("--spread", `${spread.toFixed(1)}px`);
    if (now - lastAimCheckAt > AIM_CHECK_MS) {
      lastAimCheckAt = now;
      crosshair.classList.toggle("is-on-target", stage.aimedAtPerson());
    }
  }

  function handleLookStart(event: PointerEvent): void {
    options.sounds.wake();
    if (ending) {
      return;
    }
    // With a mouse, a click into the game locks the pointer for mouse look; once locked, a
    // click uses what the player holds. Flying, the mouse turns the helicopter.
    if (event.pointerType === "mouse" && playMode === "flying") {
      if (!isPointerLocked()) {
        void stage.lookSurface.requestPointerLock();
      }
      return;
    }
    if (event.pointerType === "mouse" && playMode === "walking") {
      if (!isPointerLocked()) {
        void stage.lookSurface.requestPointerLock();
      } else if (event.button === 0) {
        useItem();
      }
      return;
    }
    lookPointerId = event.pointerId;
    lastLookX = event.clientX;
    lastLookY = event.clientY;
    pressStartX = event.clientX;
    pressStartY = event.clientY;
  }

  /** Takes damage: health drops, the screen flashes, and health stops coming back for a while. */
  function hurt(damage: number, now: number): void {
    health -= damage;
    lastHitAt = now;
    options.onHit();
  }

  /** Takes in zaps and punches, lets health come back after a rest, and is wasted at zero. */
  function checkHealth(now: number): void {
    const seconds = Math.min(1, (now - lastHealthCheckAt) / 1000);
    lastHealthCheckAt = now;
    const damage = stage.takeHits() * DAMAGE_PER_ZAP + stage.takePunches() * DAMAGE_PER_PUNCH;
    if (ending) {
      return;
    }
    if (damage > 0) {
      hurt(damage, now);
    } else if (now - lastHitAt > HEALTH_REST_MS) {
      health = Math.min(FULL_HEALTH, health + HEALTH_BACK_PER_SECOND * seconds);
    }
    if (health <= 0) {
      health = 0;
      endPlay("wasted", now);
    }
    renderHealth();
  }

  function renderHealth(): void {
    healthFill.style.transform = `scaleX(${(health / FULL_HEALTH).toFixed(3)})`;
    // The edges of the screen turn red as health runs low.
    gameArea.style.setProperty("--hurt", (1 - health / FULL_HEALTH).toFixed(3));
  }

  /**
   * Hears what the police and the crowd report: trouble raises the wanted level, being seen
   * keeps it, and getting away lowers it. Police cars ram, and an officer may make an arrest.
   */
  function checkWanted(now: number): void {
    const seconds = Math.min(1, (now - lastWantedCheckAt) / 1000);
    lastWantedCheckAt = now;
    const report = stage.takePoliceReport();
    if (ending) {
      return;
    }
    for (const incident of report.incidents) {
      wanted = reportIncident(wanted, incident, position);
    }
    wanted = stepWanted(wanted, seconds, position, report.seesPlayer);
    for (const ram of report.rams) {
      hurt(Math.min(MOST_RAM_DAMAGE, RAM_DAMAGE + ram * RAM_DAMAGE_PER_METER_PER_SECOND), now);
      speed *= SPEED_KEPT_WHEN_RAMMED;
      options.sounds.impact(Math.min(1, ram / 20));
    }
    showWanted();
    const sirenMeters = stage.sirenMeters();
    options.sounds.setSiren(Math.max(0, 1 - sirenMeters / SIREN_REACH_METERS) ** 2);
    if (report.arrested) {
      endPlay("busted", now);
    }
  }

  function showWanted(): void {
    const stars = starsOf(wanted);
    stage.setWantedStars(stars);
    options.onWantedChange(
      stars > 0 && wanted.searchCentre
        ? {
            stars,
            isLosingStars: isLosingStars(wanted),
            searchCentre: wanted.searchCentre,
            searchRadiusMeters: searchRadiusMeters(wanted),
            police: stage.policeSpots(),
          }
        : null,
    );
  }

  /** Wasted or busted: play freezes under the screen that says so. */
  function endPlay(end: PlayEnd, now: number): void {
    ending = { end, at: now };
    releaseEverything();
    releasePointer();
    speed = 0;
    options.sounds.setSiren(0);
    options.onEnd(end);
  }

  /** Back on their feet at the respawn point, with full health and no longer wanted. */
  function respawn(): void {
    ending = null;
    spawns += 1;
    health = FULL_HEALTH;
    renderHealth();
    wanted = NOT_WANTED;
    stage.clearPolice();
    showWanted();
    options.onEnd(null);
    if (heli.damage >= 1) {
      replaceHeli();
    }
    start("walking", respawnSpot ?? options.respawnAt);
  }

  /** Shows how full the stamina bar is, and whether it has run out. */
  function renderStamina(): void {
    staminaFill.style.transform = `scaleX(${stamina.level.toFixed(3)})`;
    staminaFill.classList.toggle("is-exhausted", stamina.isExhausted);
  }

  /** Picks an item from the inventory to hold. */
  function pick(item: Item): void {
    heldItem = item;
    renderInventory();
    moveCamera();
  }

  /** How far through the jolt of the last jab the view is, from 0 to 1; 0 once it is over. */
  function punchJoltProgress(): number {
    const progress = (performance.now() - lastPunchAt) / PUNCH_JOLT_MS;
    return progress < 1 ? progress : 0;
  }

  /** Uses what the player holds, on foot: empty hands throw a jab. */
  function useItem(): void {
    if (playMode !== "walking" || ending) {
      return;
    }
    if (heldItem !== "hands") {
      stage.useHeldItem();
      return;
    }
    const now = performance.now();
    if (now - lastPunchAt > PUNCH_PAUSE_MS) {
      lastPunchAt = now;
      didPunchLand = stage.punch();
      options.onPunch?.({ position, heading });
    }
  }

  function renderInventory(): void {
    for (const button of inventoryBar.querySelectorAll<HTMLButtonElement>("button[data-item]")) {
      button.setAttribute("aria-pressed", String(button.dataset.item === heldItem));
    }
  }

  /**
   * Dragging pulls the scene along with the pointer, as in a street-level photo viewer.
   * It only applies on foot; behind the wheel the camera follows the car.
   */
  function handleLookMove(event: PointerEvent): void {
    if (event.pointerId !== lookPointerId || playMode !== "walking") {
      return;
    }
    heading = (heading - (event.clientX - lastLookX) * LOOK_DEGREES_PER_PIXEL + 360) % 360;
    lookPitch = Math.min(
      HIGHEST_LOOK_PITCH,
      Math.max(LOWEST_LOOK_PITCH, lookPitch + (event.clientY - lastLookY) * LOOK_DEGREES_PER_PIXEL),
    );
    lastLookX = event.clientX;
    lastLookY = event.clientY;
    moveCamera();
  }

  function handleLookEnd(event: PointerEvent): void {
    if (event.pointerId === lookPointerId) {
      lookPointerId = null;
      // A press that barely moved is a click, which uses the item in hand.
      if (
        Math.hypot(event.clientX - pressStartX, event.clientY - pressStartY) < CLICK_SLOP_PIXELS
      ) {
        useItem();
      }
    }
  }

  function handlePadPress(event: PointerEvent): void {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    const action = button?.dataset.action;
    if (!button || !isAction(action)) {
      return;
    }
    heldActions.add(action);
    padPointers.set(event.pointerId, action);
    // Keeps the release coming to this button even if the finger slides off it.
    button.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function handlePadRelease(event: PointerEvent): void {
    const action = padPointers.get(event.pointerId);
    if (action) {
      heldActions.delete(action);
      padPointers.delete(event.pointerId);
    }
  }

  function showMode(): void {
    gameArea.classList.toggle("playing", playMode !== null);
    gameArea.classList.toggle("driving", playMode === "driving");
    gameArea.classList.toggle("walking", playMode === "walking");
    gameArea.classList.toggle("flying", playMode === "flying");
    hud.hidden = playMode === null;
    lookHint.hidden = playMode !== null;
    renderMission();
    campaign.render();
    options.onModeChange(playMode);
  }

  function standAt(spot: LngLat, facing: number): void {
    position = spot;
    heading = (facing + 360) % 360;
    chaseHeading = heading;
    speed = 0;
    jumpHeight = 0;
    jumpSpeed = 0;
    sprintAmount = 0;
    isStriding = false;
    lookPitch = LEVEL_LOOK_PITCH;
    shownNearby = "";
    moveCamera();
    renderNearby();
    renderStatus();
    reportPlayer();
  }

  /**
   * Sets the player down on open ground, as near as possible to a spot. This counts as a new
   * spawn, so other players see a jump rather than a glide, and the server allows it.
   */
  function placePlayer(spot: LngLat, facing: number): void {
    spawns += 1;
    roofMeters = 0;
    fall = null;
    landing = { at: -Infinity, strength: 0 };
    refreshFootprints(spot);
    standAt(findOpenSpot(spot, facing, 0, isBlocked), facing);
  }

  /**
   * Starts playing, or changes between driving and walking. Getting out leaves the car parked.
   * Getting in takes `carToTake` if given; otherwise the player's own sports car comes to them.
   */
  function start(mode: PlayMode, at?: ViewCenter, carToTake?: VehiclePose): void {
    if (playMode === "walking" && roofMeters > 0 && mode === "driving" && !at && !ending) {
      // No car can come up to a roof.
      notice = { text: "Fly the helicopter to get down", until: performance.now() + 2000 };
      renderDoorPrompt();
      return;
    }
    if (indoors && (mode === "driving" || mode === "flying" || at)) {
      // A car or helicopter cannot come indoors, and a new spot is outside: back out first.
      goOut(false);
    }
    const wasPlaying = playMode !== null;
    roofMeters = 0;
    fall = null;
    if (playMode === "flying" && mode !== "flying") {
      // Out of the helicopter, which stays where it landed, rotor winding down. On a roof the
      // player stays up there, on whichever side of it has roof to stand on.
      options.sounds.setRotor(0, 0);
      stage.showParkedAircraft(aircraftPose());
      const sides = [-STEP_OUT_OF_HELI_METERS, STEP_OUT_OF_HELI_METERS].map((right) =>
        movePosition(heliAt, heli.heading, 0, right),
      );
      if (heli.isLanded) {
        roofMeters = heli.altitude > ABOVE_GROUND_METERS ? heli.altitude : 0;
        position = roofMeters > 0 ? (sides.find((side) => !isBlocked(side)) ?? heliAt) : sides[0];
      } else {
        // Jumping out in the air: the player falls from where the helicopter was, and the
        // helicopter, with nobody at the controls, settles onto whatever is below it.
        position = sides[0];
        fall = startFall(heli.altitude, 0);
        roofMeters = heli.altitude;
        const below = stage.surfaceHeightAt(heliAt);
        heli = { ...heli, altitude: below, velocity: [0, 0, 0], pitch: 0, roll: 0, isLanded: true };
        stage.showParkedAircraft(aircraftPose());
      }
    }
    if (mode === "flying" && playMode !== "flying") {
      if (playMode === "driving") {
        parkCar();
      }
      if (heli.damage >= 1) {
        replaceHeli();
      }
    }
    if (wasPlaying && playMode === "driving" && mode === "walking") {
      parkCar();
      position = movePosition(position, heading, 0, -STEP_OUT_METERS);
    }
    if (mode === "driving" && playMode !== "driving") {
      if (carToTake) {
        unpark(carToTake);
        position = carToTake.position;
        heading = carToTake.heading;
        vehicleColor = carToTake.color;
        carDamage = carToTake.damage ?? 0;
      } else {
        const ownCar = parkedCars.find((parked) => parked.color === null);
        if (ownCar) {
          unpark(ownCar);
        }
        vehicleColor = null;
        carDamage = ownCar?.damage ?? 0;
      }
      shake = 0;
    }
    if (!wasPlaying) {
      const view = at ?? stage.viewCenter();
      position = view.position;
      heading = view.heading;
      metersTravelled = 0;
      releaseEverything();
      stage.enter();

      window.addEventListener("keydown", handleKeyDown);
      window.addEventListener("keyup", handleKeyUp);
      window.addEventListener("blur", releaseEverything);
      stage.lookSurface.addEventListener("pointerdown", handleLookStart);
      document.addEventListener("pointerlockchange", handlePointerLockChange);
      document.addEventListener("mousemove", handleMouseLook);
      window.addEventListener("pointermove", handleLookMove);
      window.addEventListener("pointerup", handleLookEnd);
      window.addEventListener("pointercancel", handleLookEnd);

      lastFrameAt = performance.now();
      lastFootprintRefreshAt = lastFrameAt;
      lastHudRefreshAt = lastFrameAt;
      lastPlayerReportAt = lastFrameAt;
      animationFrame = requestAnimationFrame(frame);
    }

    if (mode === "driving") {
      // Behind the wheel the camera follows the car, so the mouse is set free.
      releasePointer();
    }
    if (mode === "flying") {
      // Into the helicopter, wherever it stands.
      position = heliAt;
      heading = heli.heading;
    }
    playMode = mode;
    speed = 0;
    chaseHeading = heading;
    eyeHeight = stage.startingEyeHeightMeters;
    if (delivery && mode !== "driving") {
      // Deliveries are made by car, so getting out calls the current one off.
      deliveryResult = delivery.restartFrom
        ? "Grainger Dash called off: you got out of the car."
        : "Delivery called off: you got out of the car.";
      endDelivery();
    }
    showMode();

    if (mode === "flying") {
      standAt(heliAt, heli.heading);
    } else if (wasPlaying && !at) {
      // Getting into or out of the car: the player stays where they are.
      standAt(position, heading);
    } else {
      placePlayer(at?.position ?? position, at?.heading ?? heading);
    }
  }

  function stop(): ViewCenter | null {
    if (playMode === null) {
      return null;
    }
    setHonking(false);
    if (indoors) {
      goOut(false);
    }
    if (delivery) {
      deliveryResult = "";
      endDelivery();
    }
    if (playMode === "driving") {
      // The car stays where the player left it, to be seen while looking around.
      parkCar();
    }
    if (playMode === "flying") {
      // A helicopter left in the air is set down on whatever is below it.
      heli = {
        ...heli,
        altitude: stage.surfaceHeightAt(heliAt),
        velocity: [0, 0, 0],
        pitch: 0,
        roll: 0,
        rotor: 0,
        isLanded: true,
      };
      stage.showParkedAircraft(aircraftPose());
    }
    options.sounds.setRotor(0, 0);
    playMode = null;
    campaign.cancel();
    cancelAnimationFrame(animationFrame);
    releaseEverything();
    lookPointerId = null;

    window.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("keyup", handleKeyUp);
    window.removeEventListener("blur", releaseEverything);
    releasePointer();
    stage.lookSurface.removeEventListener("pointerdown", handleLookStart);
    document.removeEventListener("pointerlockchange", handlePointerLockChange);
    document.removeEventListener("mousemove", handleMouseLook);
    window.removeEventListener("pointermove", handleLookMove);
    window.removeEventListener("pointerup", handleLookEnd);
    window.removeEventListener("pointercancel", handleLookEnd);

    ending = null;
    wanted = NOT_WANTED;
    options.onWantedChange(null);
    options.onEnd(null);
    options.sounds.setSiren(0);
    stage.exit(position, heading);
    showMode();
    options.onPlayerMoved(null);
    return { position, heading };
  }

  stage.showParkedCars(parkedCars);
  inventoryBar.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
    const item = INVENTORY.find((entry) => entry.item === button?.dataset.item)?.item;
    if (item) {
      pick(item);
    } else if (button?.id === "use-item") {
      useItem();
    }
  });
  renderInventory();
  pad.addEventListener("pointerdown", handlePadPress);
  pad.addEventListener("pointerup", handlePadRelease);
  pad.addEventListener("pointercancel", handlePadRelease);
  // A long press on a touch screen would otherwise open the browser's own menu.
  pad.addEventListener("contextmenu", (event) => event.preventDefault());

  return {
    mode: () => playMode,
    start,
    stop,
    pause() {
      isPaused = true;
      options.sounds.setRotor(0, 0);
      stage.setPausedDrift(playMode !== null);
      options.sounds.setSiren(0);
      releaseEverything();
      releasePointer();
      gameArea.classList.add("is-paused");
    },
    snapshot() {
      if (playMode === null) {
        return null;
      }
      // Wasted or busted, the player is down whatever they were in, and cannot be hit.
      const life = {
        health: Math.round(Math.max(0, Math.min(FULL_HEALTH, health))),
        spawn: spawns,
      };
      const still = { ...life, pitch: 0, roll: 0, rotor: 0, color: null, altitude: 0 };
      const whenStill = ending ? ("down" as const) : ("idle" as const);
      if (indoors) {
        return {
          ...still,
          mode: "watching",
          lng: position.lng,
          lat: position.lat,
          heading,
          speed: 0,
          action: whenStill,
        };
      }
      if (playMode === "flying") {
        return {
          ...life,
          mode: "flying",
          lng: heliAt.lng,
          lat: heliAt.lat,
          altitude: heli.altitude,
          heading: heli.heading,
          pitch: heli.pitch,
          roll: heli.roll,
          speed: groundSpeed(heli),
          action: whenStill,
          rotor: heli.rotor,
          color: null,
        };
      }
      if (playMode === "driving") {
        return {
          ...still,
          mode: "driving",
          lng: position.lng,
          lat: position.lat,
          heading,
          speed,
          action: whenStill,
          color: vehicleColor,
        };
      }
      const action = ending
        ? "down"
        : performance.now() - lastPunchAt < PUNCH_JOLT_MS
          ? "punch"
          : isStriding
            ? sprintAmount > 0.5
              ? "run"
              : "walk"
            : "idle";
      const pace = WALK_METERS_PER_SECOND * (1 + (SPRINT_MULTIPLIER - 1) * sprintAmount);
      return {
        ...still,
        mode: "walking",
        lng: position.lng,
        lat: position.lat,
        // On a roof, or falling past one.
        altitude: fall ? fall.feetMeters : roofMeters,
        heading,
        speed: isStriding ? pace : 0,
        action,
      };
    },
    takeHit(damage) {
      if (playMode !== null && !ending && !isPaused) {
        hurt(damage, performance.now());
      }
    },
    syncHealth(next) {
      if (playMode === null || ending) {
        return;
      }
      const now = performance.now();
      if (next < health) {
        lastHitAt = now;
        options.onHit();
      }
      health = Math.max(0, Math.min(FULL_HEALTH, next));
      renderHealth();
      if (health <= 0) {
        endPlay("wasted", now);
      }
    },
    setRespawnSpot(spot) {
      respawnSpot = spot;
    },
    whereabouts: () => (playMode === null ? null : { position, heading }),
    correctPosition(spot) {
      if (playMode === null || indoors) {
        return;
      }
      if (playMode === "flying") {
        heliAt = spot;
        heli = { ...heli, velocity: [0, 0, 0] };
      }
      position = spot;
      speed = 0;
      moveCamera();
    },
    resume() {
      isPaused = false;
      lastFrameAt = performance.now();
      gameArea.classList.remove("is-paused");
      stage.setPausedDrift(false);
      if (playMode !== null) {
        // Back to the player's own view, after the camera drifted round behind the menu.
        moveCamera();
      }
    },
  };
}
