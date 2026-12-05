import type { Item } from "./combat";
import type { LngLat } from "./geo";
import type { PoliceReport } from "./police";

/** Look pitch is measured from straight down, so 90 looks at the horizon. */
export const LEVEL_LOOK_PITCH = 86;
export const LOWEST_LOOK_PITCH = 55;
export const HIGHEST_LOOK_PITCH = 110;
/** How far above the ground a walker's view can be raised, for looking over things. */
export const LOWEST_EYE_HEIGHT_METERS = 1.6;
export const HIGHEST_EYE_HEIGHT_METERS = 40;

export interface ViewCenter {
  position: LngLat;
  /** Degrees clockwise from north. */
  heading: number;
}

/** Where a car is, which way it points, and what it looks like, for a stage to draw it. */
export interface VehiclePose {
  position: LngLat;
  heading: number;
  /** The paint of an ordinary car, or null for the player's own sports car. */
  color: string | null;
  /** How damaged a car the player has driven is, from 0 to 1, kept while it is parked. */
  damage?: number;
}

/** Where a helicopter is and how it sits, for a stage to draw it. */
export interface AircraftPose {
  position: LngLat;
  /** Metres above the ground plan: 0 on the ground, more on a roof or in the air. */
  altitude: number;
  /** Degrees: heading clockwise from north, nose down positive, right side down positive. */
  heading: number;
  pitch: number;
  roll: number;
  /** How fast the rotor turns, from 0 (still) to 1 (flying speed). */
  rotor: number;
  /** From 0 (new) to 1 (wrecked). */
  damage: number;
}

/** One frame of the game as a stage should show it. */
export interface GameView {
  /** The spot on the ground that the camera is above. */
  camera: LngLat;
  /** The way the camera faces, in degrees clockwise from north. */
  heading: number;
  lookPitch: number;
  eyeHeightMeters: number;
  /** The car to draw, or null when the player is on foot or flying. */
  vehicle: VehiclePose | null;
  /** The helicopter the player is flying, or null. */
  aircraft: AircraftPose | null;
  /** The item in the player's hands, shown in front of the camera, or null for none. */
  heldItem: Item | null;
  /** How much wider than usual the view is, as when sprinting. */
  extraFieldOfViewDegrees: number;
  /** The car's speed in metres a second, negative reversing, and its damage from 0 to 1. */
  vehicleSpeed: number;
  vehicleDamage: number;
}

/** Something by the road the car can hit: solid, like a tree, or light, like a bin. */
export interface Obstacle {
  id: number;
  position: LngLat;
  radiusMeters: number;
  /** A light prop is knocked over by the car instead of stopping it. */
  isLight: boolean;
}

/**
 * A car or bus in traffic near the player: where its middle is, in metres east and north of
 * the spot that was asked about, which way it points, how fast it goes, and its size and
 * weight (in cars).
 */
export interface TrafficBody {
  id: number;
  east: number;
  north: number;
  heading: number;
  speed: number;
  halfLength: number;
  halfWidth: number;
  mass: number;
}

/** A vehicle in traffic that drove into the player: how fast, which way, and how heavy. */
export interface TrafficBump {
  speed: number;
  heading: number;
  mass: number;
}

/** The 3D view that the game is played in. */
export interface GameStage {
  /** The element on which dragging looks around. */
  readonly lookSurface: HTMLElement;
  /** The height above the ground a walk starts with. */
  readonly startingEyeHeightMeters: number;
  /** Gets the view ready for a camera that the game controls. */
  enter(): void;
  /** Hands the view back, looking from above at the place where the player stopped. */
  exit(position: LngLat, heading: number): void;
  /** The ground point in the middle of the view, and which way the view faces. */
  viewCenter(): ViewCenter;
  /** Draws one frame: the camera and, when driving, the car. */
  show(view: GameView): void;
  /** Draws the cars parked around the map, which the player can get into. */
  showParkedCars(cars: VehiclePose[]): void;
  /** Draws the player's helicopter where it stands while nobody is flying it. */
  showParkedAircraft(pose: AircraftPose): void;
  /** How high the ground or the roof is under a spot, in metres: 0 on the ground. */
  surfaceHeightAt(point: LngLat): number;
  /** True if a spot is in a pond, lake or river, where a fall lands softly. */
  isWaterAt(point: LngLat): boolean;
  /** Uses the item in the player's hands: fires the blaster or swings the blade. */
  useHeldItem(): void;
  /** Throws a jab at whoever is right in front, if anyone. Returns true if it landed. */
  punch(): boolean;
  /** How many stars the player has, which decides how many police come; 0 sends them away. */
  setWantedStars(stars: number): void;
  /** What the police and the crowd have seen and done since this was last asked. */
  takePoliceReport(): PoliceReport;
  /** Sends every officer and police car away at once, as after an arrest. */
  clearPolice(): void;
  /** While play is paused, the camera slowly turns round on the spot behind the menu. */
  setPausedDrift(isOn: boolean): void;
  /** How icy the road is at a spot, from 0 to 1: in winter, a car slides on it. */
  iceUnder(point: LngLat): number;
  /** The nearest door the player can go in by, within a distance, or null. */
  doorNear(point: LngLat, meters: number): { id: number; name: string } | null;
  /** Goes in at a door: the inside is drawn instead of the town. Says where the player starts. */
  enterBuilding(id: number): { start: ViewCenter; ceilingMeters: number };
  /** Goes back out of the building, to the town. Says where the player stands outside. */
  leaveBuilding(): ViewCenter;
  /** Inside a building, whether walls or furniture stand at a spot. */
  isBlockedInside(point: LngLat): boolean;
  /** Inside a building, whether a spot is near enough the door to leave by it. */
  isAtBuildingExit(point: LngLat): boolean;
  /** Trees, posts and street furniture within a distance of a spot, not yet knocked over. */
  obstaclesNear(point: LngLat, meters: number): Obstacle[];
  /** Knocks a light prop over, the way the car was going and further the faster it went. */
  knockOver(id: number, heading: number, speed: number): void;
  /** The cars and buses in traffic within a distance of a spot, for running into. */
  trafficNear(point: LngLat, meters: number): TrafficBody[];
  /** The player's car hit a vehicle in traffic: its velocity changes by so much, in m/s. */
  shoveTraffic(id: number, east: number, north: number): void;
  /** The vehicles in traffic that have driven into the player since this was last asked. */
  takeTrafficBumps(): TrafficBump[];
  /** How many people the car has knocked down and pushed aside since this was last asked. */
  takeCarHits(): { knocked: number; pushed: number };
  /** How far the nearest police car with its siren on is from the player, or Infinity. */
  sirenMeters(): number;
  /** Where the officers and police cars on the chase are, for the minimap. */
  policeSpots(): LngLat[];
  /** Whether the middle of the view is on a person, for turning the crosshair red. */
  aimedAtPerson(): boolean;
  /** How many security drones the player has knocked out of the sky. */
  dronesDown(): number;
  /** How many drones' zaps have landed on the player since this was last asked. */
  takeHits(): number;
  /** How many punches from people fighting back have landed since this was last asked. */
  takePunches(): number;
  /** Marks a spot with a tall beam of light that can be seen from streets away, or removes it. */
  showBeacon(spot: LngLat | null): void;
}
