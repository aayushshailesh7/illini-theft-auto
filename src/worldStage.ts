import {
  ACESFilmicToneMapping,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  DoubleSide,
  Color,
  FogExp2,
  Group,
  DepthTexture,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
} from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CAR_LENGTH_METERS, CAR_WIDTH_METERS } from "./car";
import { VEHICLE_SIZES, type CarBox } from "./carCollisions";
import { createElement } from "./dom";
import type { AircraftPose, GameStage, Obstacle, VehiclePose } from "./gameStage";
import type { LngLat } from "./geo";
import {
  createBuildings,
  createGround,
  fitPhotoToTile,
  groundTilesOf,
  isInsideRing,
  type BuildingDoor,
  type GroundTile,
} from "./worldBuildings";
import {
  isAtExit,
  isBlockedInside,
  planInterior,
  shopInteriorKind,
  type Interior,
  type InteriorKind,
} from "./interiors";
import { buildInterior, type InteriorScene } from "./worldInteriors";
import { CAMPUS_PLACES, HELIPAD, HELIPAD_RADIUS_METERS } from "./places";
import type { World } from "./worldData";
import { createSharpnessJudge } from "./frameRate";
import { splitIntoChunks } from "./meshChunks";
import { TUNABLES } from "./tunables";
import type { Quality, Sharpness } from "./pauseMenu";
import type { Weather } from "./weather";
import { LOOKS, nextLook, type WeatherLook } from "./weatherLooks";
import { createWorldWeather } from "./worldWeather";
import { GroundFogPass } from "./worldGroundFog";
import { SunShaftsPass, sunOnScreen } from "./worldSunShafts";
import { createSunlight } from "./worldShadows";
import { createLandmarks } from "./worldLandmarks";
import { NEON_COLORS, SHOP_NAMES } from "./signs";
import { createStreets } from "./worldStreets";
import { loadSky, loadSurfaces, SURFACE_IMAGE_COUNT } from "./worldSurfaces";
import { createCombat } from "./worldCombat";
import { createStreetFurniture } from "./worldFurniture";
import { createTraffic } from "./worldTraffic";
import { createCrowd, type BusyArea, type HealthBar } from "./worldCrowd";
import { createHealthBars, type WorldHealthBar } from "./healthBars";
import { createPolice } from "./worldPolice";
import { KNOCKABLE_KINDS, type KnockableKind } from "./worldFurniture";
import { createSmoke } from "./worldSmoke";
import { createNeonHaze } from "./worldNeonHaze";
import { createGroundMirror, createMirrorUniforms } from "./worldMirror";
import { createRainExtras, type MovingCar } from "./worldRainExtras";
import { createWinter } from "./worldWinter";
import { createFlyover, FLYOVER_STOPS } from "./worldFlyover";
import { iceAt } from "./ice";
import type { WetUniforms } from "./worldWetness";
import { SMOKES_FROM_DAMAGE } from "./crash";
import { PUNCH_REACH_METERS } from "./brawl";
import type { PlayerNearby } from "./traffic";
import { FLYING_ABOVE_METERS } from "./police";
import {
  createHelicopterModel,
  createHelipad,
  createRotorWash,
  placeHelicopter,
  WASH_REACH_METERS,
  type WashKind,
} from "./worldHeli";
import { createOtherPlayers, type OtherPlayer } from "./worldPlayers";
import {
  BLADE_REACH_METERS,
  CHEST_HEIGHT_METERS,
  distanceFromPath,
  isInBladeArc,
  PERSON_RADIUS_METERS,
} from "./combat";
import { isDown, type Weapon } from "./netSync";
import { ZONES } from "./zones";
import { crosswalkBars, findJunctions, placeFurniture, treesLiningPaths } from "./streetFurniture";
import { createTrees, steadyRandom } from "./worldTrees";

const EYE_HEIGHT_METERS = 1.7;
const PLAY_FIELD_OF_VIEW_DEGREES = 70;
const LOOK_AROUND_FIELD_OF_VIEW_DEGREES = 50;
/** How the free camera is set when the player starts looking around or stops playing. */
const LOOK_AROUND_DISTANCE_METERS = 260;
const LOOK_AROUND_TILT_DEGREES = 50;
/** Nothing nearer or further than this is drawn; the far limit sits inside the haze. */
const NEAREST_DRAWN_METERS = 0.5;
const FURTHEST_DRAWN_METERS = 7000;
/**
 * Beyond this many "haze lengths" (1 / the haze's density) the haze hides everything, so
 * nothing is drawn there: at night that is about 800 m, in sun the whole map.
 */
const HAZE_LENGTHS_SEEN = 2.6;
/** Big merged meshes are split into squares this wide, so far and off-screen ones are skipped. */
const CHUNK_METERS = 600;
const BEYOND_THE_MAP_COLOR = "#6f7a5e";
/**
 * Which way the sun is on the compass, as scene [x, y, z]: x is east and z is south. It is in
 * the south-east, matching the shadows already in the aerial photos, so the game's shadows
 * fall the same way as the real ones. How high it is comes from the sky photo.
 */
const SUN_COMPASS = new Vector3(1, 0, 1);
/** Shadows are worked out for a square this far around the player, and nowhere else. */

const STRAIGHT_UP = new Vector3(0, 1, 0);
/** Traffic sees a player on foot as a square this far across from its middle. */
const ON_FOOT_HALF_METERS = 0.4;
/** At most this many health bars show at once. */
const MOST_HEALTH_BARS = 8;
/** The crosshair turns red on people this close or closer. */
const AIM_REACH_METERS = 60;
/** The parts of campus where crowds are thickest. */
const BUSY_ZONES = ["Main Quad", "Green Street", "Engineering Quad"];
/** The parts of campus whose footpaths have lamps along them. */
const LIT_PATH_ZONES = ["Main Quad", "Engineering Quad", "South Quad"];
/** The Main Quad, from Foellinger Auditorium up to the Illini Union, for lining its paths with trees. */
const MAIN_QUAD = { west: -88.2284, east: -88.226, south: 40.1061, north: 40.109 };
const BEACON_RADIUS_METERS = 5;
const BEACON_HEIGHT_METERS = 140;
const BEACON_COLOR = "#ffd21f";
const WAYPOINT_COLOR = "#2fd4ff";
/** Labels float this far above the roof of their building. */
const LABEL_CLEARANCE_METERS = 8;
/**
 * The drawn streets and lawns are solid below the first height and gone above the second.
 * From high up the aerial photo underneath looks better than anything drawn; at street level
 * it is a blur, and the drawn surfaces take over.
 */
const STREETS_SOLID_BELOW_METERS = 90;
const STREETS_GONE_ABOVE_METERS = 320;
/** The realistic car model. See the README for its credit. */
const CAR_MODEL_PATH = "models/car-concept.glb";
/** The most screen pixels drawn per page pixel, by quality: 2 is sharp on a Mac's screen. */
const SHARPEST_PIXEL_RATIO: Record<Quality, number> = { low: 1, medium: 1.5, high: 2 };
/** Samples per pixel for smoothing edges as the scene is drawn, by quality. */
const MULTISAMPLES: Record<Quality, number> = { low: 0, medium: 0, high: 4 };
/** The colours of the light from the sky above and the sunlit street below. */
const GROUND_LIGHT = { sky: "#bcd0ea", ground: "#b5a48d" };
/** How dark ambient occlusion makes corners, from 0 to 1. */
const AMBIENT_OCCLUSION_STRENGTH = 0.85;
/** Ambient occlusion is drawn until it is this dark, from 0 (day) to 1 (night). */
const OCCLUSION_UNTIL_NIGHT = 0.6;
/** How often new materials are looked for, to set them up for the shadows. */
const PREPARE_EVERY_MS = 1500;

/** The glow round bright lights: how far it spreads, and how bright a light must be to glow. */
const GLOW = { radius: 0.35, threshold: 0.9 };
/** How far out from its middle each kind of obstacle stops the car, in metres. */
const OBSTACLE_RADIUS = {
  tree: 0.35,
  lampPosts: 0.2,
  hydrants: 0.3,
  busStops: 1.4,
  planters: 0.7,
  benches: 0.9,
  trashCans: 0.35,
  streetSigns: 0.2,
  bikeRacks: 0.8,
};
const OBSTACLE_CELL_METERS = 40;
/** Paused, the camera turns slowly round on the spot, this many degrees a second. */
const PAUSED_DRIFT_DEGREES_PER_SECOND = 2.5;
/** In winter the breath of the people nearest the camera shows, this many, this near. */
const BREATHING_PEOPLE = 16;
const BREATH_SEEN_METERS = 30;
/** On wet roads the nearest this many moving cars throw up spray. */
const SPRAYING_CARS = 6;
/** From higher than this the reflections in wet ground are too small to be worth drawing. */
const MIRROR_BELOW_CAMERA_METERS = 160;
/** Doors are kept in squares of the map this wide, so the nearest is quick to find. */
const DOOR_CELL_METERS = 40;
/** The player stands this far out from a door on leaving by it. */
const OUTSIDE_DOOR_METERS = 2.4;
/** How wide the player is, for bumping into walls and furniture inside. */
const BODY_RADIUS_METERS = 0.3;
/** The insides of the named campus buildings. */
const PLACE_INTERIORS: Record<string, InteriorKind> = {
  "grainger-library": "library",
  "illini-union": "union",
  "krannert-center": "theater",
  "siebel-center": "engineering",
  "beckman-institute": "engineering",
  "altgeld-hall": "academic",
  "foellinger-auditorium": "academic",
};
/** A wrecked car's paint goes halfway to this. */
const SCORCHED_PAINT = new Color("#2a2622");
/** Coloured lights hung at the shop signs nearest the player, which shine on the wet street. */
const NEON_LIGHTS = 8;
const NEON_LIGHT_INTENSITY = 55;
const NEON_LIGHT_REACH_METERS = 32;
/** The neon lights move to the nearest signs this often, not every frame. */
const NEON_LIGHT_REFRESH_MS = 600;

/** What one frame cost to draw, for the frame-rate readout and the profiler. */
export interface RenderStats {
  /** Batches of triangles sent to the graphics card, over every pass of the frame. */
  drawCalls: number;
  triangles: number;
  /** Lights the scene is shaded with, lit or dark: each one costs every lit surface. */
  lights: number;
  /** Shader programs in use: a jump means shaders were built again. */
  shaders: number;
  /** How long the game's own work on the frame took, in milliseconds, before the graphics card's. */
  workMs: number;
  /** Picture pixels for each page pixel. */
  pixelRatio: number;
}

export interface WorldStage extends GameStage {
  /** What the last frame cost to draw. */
  renderStats(): RenderStats;
  /** How many vehicles in traffic are moving, and what the rest are waiting for. */
  trafficWaiting(): Record<string, number>;
  /** Just how long the game's own work on the last frame took: quick enough to ask every frame. */
  frameWorkMs(): number;
  /** Sets how good the picture is, against how hard the computer works for it. */
  setQuality(quality: Quality): void;
  /** Changes the weather and the time of day the world shows. */
  setWeather(weather: Weather): void;
  /** Allows or forbids the glow round bright lights. */
  setGlowAllowed(isAllowed: boolean): void;
  /** Chooses how sharp the picture is, or lets it be chosen to keep the game smooth. */
  setSharpness(sharpness: Sharpness): void;
  /** Hands the camera to the player to drag around, looking from above at a place. */
  lookAround(center: LngLat, heading: number): void;
  /**
   * Starts the menu's slow flight round campus (carrying on if it is already flying), or
   * stops it, leaving the camera where it is.
   */
  startFlyover(): void;
  stopFlyover(): void;
  /**
   * Holds the camera at a spot, `height` metres up, looking at another spot: for checking
   * how things look while developing, from the browser's console.
   */
  viewFrom(from: LngLat, height: number, at: LngLat, atHeight: number): void;
  /**
   * Marks a waypoint with a beam of light of its own and a label floating over it, which
   * shows whatever the labels setting is; or, with null, takes both away.
   */
  showWaypoint(spot: LngLat | null, label: HTMLElement | null): void;
  /** Makes an element float above a place and follow it as the view moves. */
  addLabel(place: LngLat, element: HTMLElement): void;
  /** Draws the other players in an online game where they now are, or none. */
  /** Where the other players online are: asked every frame while out of doors. */
  followOtherPlayers(source: () => OtherPlayer[]): void;
  /** Who to tell when this player's fist, bolt or blade reaches another player. */
  onPlayerStruck(handler: (id: string, weapon: Weapon) => void): void;
  /** The other player under the crosshair, near enough to challenge, by their number; or null. */
  playerAimedAt(): string | null;
}

interface Label {
  element: HTMLElement;
  position: Vector3;
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** A simple car made of two blocks, shown until the realistic model has loaded. */
function createStandInCar(): Group {
  const car = new Group();
  const body = new Mesh(
    new BoxGeometry(CAR_WIDTH_METERS, 0.65, CAR_LENGTH_METERS),
    new MeshStandardMaterial({ color: "#e84a27" }),
  );
  body.position.y = 0.65;
  const cabin = new Mesh(
    new BoxGeometry(CAR_WIDTH_METERS - 0.2, 0.55, 2.3),
    new MeshStandardMaterial({ color: "#13294b" }),
  );
  cabin.position.set(0, 1.25, -0.3);
  car.add(body, cabin);
  return car;
}

/**
 * Builds the game's own 3D map of campus and draws it in the container. Rejects if the
 * photos it is made from cannot be loaded. `onProgress` is told how many have arrived.
 */
export async function createWorldStage(
  container: HTMLElement,
  world: World,
  baseUrl: string,
  onProgress: (loaded: number, total: number) => void,
): Promise<WorldStage> {
  const renderer = new WebGLRenderer({ antialias: true });
  // A frame is several passes (shadows, the mirror, the picture, the effects): its draw calls
  // are counted over all of them, so the count is cleared once a frame, not once a pass.
  renderer.info.autoReset = false;
  let sharpest = Math.min(window.devicePixelRatio, SHARPEST_PIXEL_RATIO.medium);
  renderer.setPixelRatio(sharpest);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Squeezes the range from bright sunlit stone to deep shade into what a screen can show,
  // the way a film camera does (ACES), instead of clipping the bright parts to white.
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = LOOKS.sunny.exposure;
  container.append(renderer.domElement);

  const tiles = groundTilesOf(world);
  const sharpestFilter = renderer.capabilities.getMaxAnisotropy();
  const total = tiles.length + SURFACE_IMAGE_COUNT + 1;
  let loaded = 0;
  const countLoaded = (): void => {
    loaded += 1;
    onProgress(loaded, total);
  };
  const photoLoader = new TextureLoader();
  const [groundPhotos, surfaces, sky] = await Promise.all([
    Promise.all(
      tiles.map(async (tile): Promise<[GroundTile, Texture]> => {
        const photo = await photoLoader.loadAsync(
          `${baseUrl}world/ground/tile-${tile.row}-${tile.column}.jpg`,
        );
        photo.colorSpace = SRGBColorSpace;
        // Keeps the road sharp where it runs away from the camera at a shallow angle.
        photo.anisotropy = sharpestFilter;
        fitPhotoToTile(photo, tile);
        countLoaded();
        return [tile, photo];
      }),
    ).then((entries) => new Map(entries)),
    loadSurfaces(baseUrl, sharpestFilter, countLoaded),
    loadSky(baseUrl).then((loadedSky) => {
      countLoaded();
      return loadedSky;
    }),
  ]);

  const scene = new Scene();
  // Haze that thickens and changes colour with the weather.
  const haze = new FogExp2(new Color(...LOOKS.sunny.hazeColor), LOOKS.sunny.hazeDensity);
  scene.fog = haze;
  // The photographed sky lights the scene softly from all round. It is turned so that its sun
  // is on the same side as the sun in the aerial photos. The sky seen behind everything is a
  // dome that can blend from the photo to an overcast or night colour; see worldWeather.ts.
  const skyTurn =
    Math.atan2(sky.sunDirection.z, sky.sunDirection.x) - Math.atan2(SUN_COMPASS.z, SUN_COMPASS.x);
  scene.environment = sky.photo;
  scene.environmentRotation.y = skyTurn;
  scene.environmentIntensity = LOOKS.sunny.skyLight;
  const worldWeather = createWorldWeather(sky.photo, skyTurn);
  scene.add(worldWeather.sky, worldWeather.particles);
  const sunDirection = sky.sunDirection.clone().applyAxisAngle(STRAIGHT_UP, skyTurn);

  // Sunlight bouncing off the sunny ground and walls, which warms the shaded sides of
  // buildings as it does in real life. It comes low from the opposite side and casts no shadow.
  const bounce = new DirectionalLight("#f0d9b8", LOOKS.sunny.bounce);
  bounce.position.set(-sunDirection.x, 0.25, -sunDirection.z);
  scene.add(bounce);
  // The sky's colour from above and the sunlit street's from below, onto everything: the
  // sky photo has no ground in it, so without this, walls in shade had almost nothing from
  // below and went flat and dark. Added once, before play, and only dimmed after (adding a
  // light during play rebuilds every shader).
  const groundLight = new HemisphereLight(GROUND_LIGHT.sky, GROUND_LIGHT.ground, 0);
  scene.add(groundLight);

  // Past the edge of the photographed area, plain ground runs on to the haze.
  const beyondTheMap = new Mesh(
    new PlaneGeometry(FURTHEST_DRAWN_METERS * 2, FURTHEST_DRAWN_METERS * 2).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: BEYOND_THE_MAP_COLOR, roughness: 1 }),
  );
  beyondTheMap.position.y = -0.2;
  scene.add(beyondTheMap);

  // Where streets meet, and the lamp posts, benches, crossings and so on placed from them.
  const junctions = findJunctions(world.roads);
  // Footpaths are lit by lamps on the quads, where people walk at night.
  const quadAreas = ZONES.filter((zone) => LIT_PATH_ZONES.includes(zone.name)).map((zone) => {
    const southWest = world.toLocal({ lng: zone.west, lat: zone.south });
    const northEast = world.toLocal({ lng: zone.east, lat: zone.north });
    return {
      west: southWest.east,
      south: southWest.north,
      east: northEast.east,
      north: northEast.north,
    };
  });
  const furnitureSpots = placeFurniture(world.roads, junctions, quadAreas);
  const crosswalks = crosswalkBars(world.roads, junctions);
  const quadSouthWest = world.toLocal({ lng: MAIN_QUAD.west, lat: MAIN_QUAD.south });
  const quadNorthEast = world.toLocal({ lng: MAIN_QUAD.east, lat: MAIN_QUAD.north });
  /** True if one of the trees OpenStreetMap already has is close to a spot. */
  const isNearMappedTree = (east: number, north: number): boolean => {
    for (let index = 0; index + 1 < world.trees.length; index += 2) {
      if (Math.hypot(world.trees[index] - east, world.trees[index + 1] - north) < 8) {
        return true;
      }
    }
    return false;
  };
  const quadTrees = treesLiningPaths(
    world.roads,
    {
      west: quadSouthWest.east,
      south: quadSouthWest.north,
      east: quadNorthEast.east,
      north: quadNorthEast.north,
    },
    (east, north) =>
      !isNearMappedTree(east, north) &&
      world.buildingHeightAt(world.toLngLat({ east, north })) === 0,
  );
  const landmarks = createLandmarks(world, surfaces);
  // How wet the ground is, and its reflections, shared by every surface that gets wet.
  const wet: WetUniforms = {
    ...createMirrorUniforms(),
    wetness: { value: 0 },
    puddles: { value: 0 },
    rain: { value: 0 },
    time: { value: 0 },
    frozen: { value: 0 },
    wash: { value: new Vector3() },
  };
  const buildings = createBuildings(world, surfaces, wet, landmarks.replaced);
  const ground = createGround(groundPhotos, surfaces.grass, surfaces.pavement, wet);
  const trees = createTrees(world, surfaces, quadTrees);
  scene.add(ground, buildings.scenery, landmarks.scenery, trees.scenery);
  // Buildings are merged across the whole map; split into squares, the ones out of view or
  // lost in the haze are skipped.
  const buildingChunks = splitIntoChunks(buildings.scenery, CHUNK_METERS);
  // Halos round the neon signs, as their light scatters in the night air.
  const neonHaze = createNeonHaze(
    buildings.shopSigns.map((sign) => ({
      east: sign.east,
      north: sign.north,
      height: sign.height,
      color: NEON_COLORS[sign.name % NEON_COLORS.length],
    })),
  );
  scene.add(neonHaze.mesh);
  const streets = createStreets(world, surfaces, wet, crosswalks);
  splitIntoChunks(streets.scenery, CHUNK_METERS);
  const furniture = createStreetFurniture(furnitureSpots, world.roads, junctions, [
    ...world.trees,
    ...quadTrees,
  ]);
  scene.add(furniture.scenery);
  // Crowds, thickest on the Main Quad and Green Street.
  const busyAreas: BusyArea[] = ZONES.filter((zone) => BUSY_ZONES.includes(zone.name)).map(
    (zone) => {
      const southWest = world.toLocal({ lng: zone.west, lat: zone.south });
      const northEast = world.toLocal({ lng: zone.east, lat: zone.north });
      return {
        west: southWest.east,
        south: southWest.north,
        east: northEast.east,
        north: northEast.north,
      };
    },
  );
  const crowd = createCrowd(world, furnitureSpots, busyAreas);
  scene.add(crowd.scenery);
  scene.add(streets.scenery);
  // Traffic, people walking, and parked cars, and the ordinary car the player may drive.
  const traffic = createTraffic(world);
  traffic.drivenCar.visible = false;
  scene.add(traffic.scenery, traffic.drivenCar);

  const camera = new PerspectiveCamera(
    LOOK_AROUND_FIELD_OF_VIEW_DEGREES,
    1,
    NEAREST_DRAWN_METERS,
    FURTHEST_DRAWN_METERS,
  );
  // Real reflections in wet ground and puddles; see worldMirror.ts.
  const mirror = createGroundMirror(renderer, scene, camera, wet);
  // The sun, with shadows in stretches from near to far so they stay sharp by the player.
  const sunlight = createSunlight(scene, camera, sunDirection);
  // What the player's car can hit: tree trunks, posts, bus shelters and planters stop it;
  // benches, bins, signs and bike racks are knocked over. Kept in squares of the map, so
  // the ones near the player are quick to find.
  const obstacles: {
    east: number;
    north: number;
    radius: number;
    kind: KnockableKind | null;
    index: number;
  }[] = [];
  const allTrees = [...world.trees, ...quadTrees];
  for (let index = 0; index + 1 < allTrees.length; index += 2) {
    obstacles.push({
      east: allTrees[index],
      north: allTrees[index + 1],
      radius: OBSTACLE_RADIUS.tree,
      kind: null,
      index,
    });
  }
  for (const kind of ["lampPosts", "hydrants", "busStops", "planters"] as const) {
    furnitureSpots[kind].forEach((spot, index) =>
      obstacles.push({
        east: spot.east,
        north: spot.north,
        radius: OBSTACLE_RADIUS[kind],
        kind: null,
        index,
      }),
    );
  }
  for (const kind of KNOCKABLE_KINDS) {
    furnitureSpots[kind].forEach((spot, index) =>
      obstacles.push({
        east: spot.east,
        north: spot.north,
        radius: OBSTACLE_RADIUS[kind],
        kind,
        index,
      }),
    );
  }
  const obstacleCellOf = (east: number, north: number): [number, number] => [
    Math.floor(east / OBSTACLE_CELL_METERS),
    Math.floor(north / OBSTACLE_CELL_METERS),
  ];
  const obstacleCells = new Map<string, number[]>();
  obstacles.forEach((obstacle, id) => {
    const key = obstacleCellOf(obstacle.east, obstacle.north).join(",");
    const ids = obstacleCells.get(key) ?? [];
    ids.push(id);
    obstacleCells.set(key, ids);
  });
  const knockedOver = new Set<number>();

  // Doors into buildings, kept in squares of the map, and what is inside each.
  const doorCells = new Map<string, number[]>();
  buildings.doors.forEach((door, id) => {
    const key = `${Math.floor(door.east / DOOR_CELL_METERS)},${Math.floor(door.north / DOOR_CELL_METERS)}`;
    doorCells.set(key, [...(doorCells.get(key) ?? []), id]);
  });
  const placeInteriors = new Map<number, { kind: InteriorKind; name: string }>();
  for (const place of CAMPUS_PLACES) {
    const kind = PLACE_INTERIORS[place.id];
    if (!kind) {
      continue;
    }
    const { east, north } = world.toLocal(place.location);
    const building = world.buildings.findIndex((candidate) =>
      isInsideRing(candidate.rings[0], east, north),
    );
    if (building >= 0) {
      placeInteriors.set(building, { kind, name: place.name });
    }
  }
  /** What is inside a door, or null for buildings that cannot be gone into. */
  const interiorOf = (door: BuildingDoor): { kind: InteriorKind; name: string } | null => {
    if (door.shopName !== null) {
      const name = SHOP_NAMES[door.shopName];
      return { kind: shopInteriorKind(name, steadyRandom(door.building, 3)), name };
    }
    const place = placeInteriors.get(door.building);
    if (place) {
      return place;
    }
    const building = world.buildings[door.building];
    switch (building.kind) {
      case "campus":
        return door.style === "modern"
          ? { kind: "engineering", name: "Engineering building" }
          : { kind: "academic", name: "Campus hall" };
      case "apartments":
        return { kind: "dorm", name: "Residence hall" };
      case "home":
        return { kind: "dorm", name: "Student house" };
      case "other":
        return building.height > 14
          ? { kind: "academic", name: "Offices" }
          : { kind: "dorm", name: "Apartments" };
      default:
        return null;
    }
  };
  /** The building the player is inside, if any: its door, the way in, and its rooms. */
  let inside: {
    built: InteriorScene;
    plan: Interior;
    door: BuildingDoor;
    inward: [number, number];
  } | null = null;
  /** A spot on the map as a spot on the inside's plan: across to the right, and on in. */
  const toPlan = (point: LngLat): { x: number; z: number } => {
    if (!inside) {
      return { x: 0, z: 0 };
    }
    const { east, north } = world.toLocal(point);
    const [inEast, inNorth] = inside.inward;
    const [dEast, dNorth] = [east - inside.door.east, north - inside.door.north];
    return { x: dEast * inNorth - dNorth * inEast, z: dEast * inEast + dNorth * inNorth };
  };
  const compassOf = ([east, north]: [number, number]): number =>
    ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;

  // The police who come after a wanted player.
  const police = createPolice(world);
  scene.add(police.scenery);
  for (const detail of [
    trees.scenery,
    furniture.scenery,
    crowd.scenery,
    traffic.scenery,
    police.scenery,
  ]) {
    sunlight.markAsDetail(detail);
  }
  // Security drones, blaster bolts, and the item in the player's hands, which rides with the
  // camera, so the camera itself has to be in the scene.
  const combat = createCombat({
    fired(east, north) {
      if (!inside) {
        crowd.gunfireAt(east, north);
      }
    },
    // Indoors the gear does nothing to people: the insides are quiet places.
    boltHit(from, to) {
      if (inside) {
        return false;
      }
      // A bolt stops at a wall: nobody is hit through a building.
      const isIntoWall =
        world.buildingHeightAt(world.toLngLat({ east: to[0], north: to[2] })) > to[1];
      if (isIntoWall) {
        return true;
      }
      const struck = walkingPlayers().find(
        ({ east, north, chest }) =>
          distanceFromPath(from, to, east, chest, north) < PERSON_RADIUS_METERS,
      );
      if (struck) {
        strikePlayer(struck.player.id, "blaster");
        return true;
      }
      return police.boltHit(from, to) || crowd.boltHit(from, to);
    },
    bladeSweep(east, north, eyeHeight, heading) {
      if (inside) {
        return;
      }
      const facing = toRadians(heading);
      for (const other of walkingPlayers()) {
        const isReached = isInBladeArc(
          other.east - east,
          other.north - north,
          other.chest - eyeHeight,
          Math.sin(facing),
          Math.cos(facing),
          BLADE_REACH_METERS,
        );
        if (isReached) {
          strikePlayer(other.player.id, "blade");
        }
      }
      police.bladeSweep(east, north, eyeHeight, heading);
      crowd.bladeSweep(east, north, eyeHeight, heading);
    },
  });
  combat.hold(null);
  scene.add(combat.scenery, camera);
  camera.add(combat.heldItem);
  /** Where the player is when playing, which is where the drones circle; null otherwise. */
  let playerSpot: Vector3 | null = null;
  let lastPlayerSpotAt = 0;
  let playerSpeed = 0;
  /** What people on foot need to know about the player, to keep out of their way. */
  let playerNearby: PlayerNearby | null = null;
  let playerHeading = 0;
  const looking = new Vector3();

  // Glow round bright lights, which only the neon night uses. Drawing goes through these
  // steps: the scene, the glow, then the camera-like squeeze of brightness into colours.
  // Smoothed edges, as the renderer's own drawing has; see-through leaves need them too.
  // The picture's depth is kept as a texture, so ambient occlusion can read it instead of
  // drawing the whole town a second time to find out how far away everything is.
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      samples: MULTISAMPLES.medium,
      depthTexture: new DepthTexture(1, 1),
    }),
  );
  // Draws the town, or the inside of a building while the player is in one.
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  // Ambient occlusion: the soft darkening in corners and where buildings meet the ground.
  const occlusion = new GTAOPass(scene, camera, 1, 1);
  occlusion.blendIntensity = AMBIENT_OCCLUSION_STRENGTH;
  occlusion.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.5, samples: 12 });
  // From the picture's own depth, working out which way surfaces face from it: no second
  // drawing of the town (which was over 700 draw calls a frame by day).
  occlusion.setGBuffer(composer.readBuffer.depthTexture ?? undefined);
  // Worked out at half the picture's size and blended up, which looks the same and costs a quarter.
  const setOcclusionSize = occlusion.setSize.bind(occlusion);
  occlusion.setSize = (width, height) =>
    setOcclusionSize(Math.ceil(width / 2), Math.ceil(height / 2));
  composer.addPass(occlusion);
  // Fog lying low over the streets, thickest at the ground: light in sun, heavy in rain.
  const groundFog = new GroundFogPass();
  composer.addPass(groundFog);
  const fogColor = new Color();
  // Beams of sunlight past buildings and through the trees, when looking towards the sun.
  const sunShafts = new SunShaftsPass();
  const shaftColor = new Color();
  composer.addPass(sunShafts);
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0, GLOW.radius, GLOW.threshold);
  bloom.enabled = false;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(worldWeather.grading);
  // Smooths jagged edges, including those of see-through leaves, after everything else.
  const smoothing = new SMAAPass();
  composer.addPass(smoothing);
  let quality: Quality = "medium";
  let lastPreparedAt = -Infinity;

  const neonLights = Array.from({ length: NEON_LIGHTS }, () => {
    const light = new PointLight("#ffffff", 0, NEON_LIGHT_REACH_METERS, 2);
    scene.add(light);
    return light;
  });
  let isGlowAllowed = true;
  let sharpnessSetting: Sharpness = "auto";
  let lastNeonRefreshAt = 0;

  /** Hangs the neon lights at the shop signs nearest a spot. */
  function moveNeonLights(east: number, north: number): void {
    const nearest = buildings.shopSigns
      .map((sign) => ({ sign, distance: Math.hypot(sign.east - east, sign.north - north) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, NEON_LIGHTS);
    neonLights.forEach((light, index) => {
      const entry = nearest[index];
      light.visible = entry !== undefined;
      if (entry) {
        light.position.set(entry.sign.east, entry.sign.height, -entry.sign.north);
        light.color.set(NEON_COLORS[entry.sign.name % NEON_COLORS.length]);
      }
    });
  }

  /** The weather being changed to, and how the world looks right now on the way there. */
  let targetLook: WeatherLook = LOOKS.sunny;
  let look: WeatherLook = LOOKS.sunny;
  let hasWeather = false;
  const groundMaterials: MeshStandardMaterial[] = [];
  ground.traverse((part) => {
    if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
      groundMaterials.push(part.material);
    }
  });
  // Snow settles on the ground, streets, roofs, landmarks, furniture and trees.
  for (const root of [
    ground,
    streets.scenery,
    buildings.scenery,
    landmarks.scenery,
    furniture.scenery,
    trees.scenery,
  ]) {
    worldWeather.addSnowTo(root);
  }

  function setWeather(next: Weather): void {
    targetLook = LOOKS[next];
    crowd.setShareOut(TUNABLES.crowd.byWeather[next]);
    // The first weather is shown at once; later changes come on smoothly.
    if (!hasWeather) {
      look = targetLook;
      hasWeather = true;
    }
    lastNeonRefreshAt = 0;
  }

  /** Shows a weather look everywhere: light, sky, haze, grading, wetness, snow, night lights. */
  function applyLook(time: number): void {
    sunlight.setColor(...look.sunColor);
    sunlight.setIntensity(look.sunIntensity);
    bounce.intensity = look.bounce;
    groundLight.intensity = look.groundLight;
    scene.environmentIntensity = look.skyLight;
    renderer.toneMappingExposure = look.exposure;
    haze.color.setRGB(...look.hazeColor);
    haze.density = look.hazeDensity;
    bloom.strength = look.glow;
    bloom.enabled = isGlowAllowed && quality !== "low" && look.glow > 0.01;
    // Ambient occlusion darkens corners, which cannot be seen in the dark, and it draws the
    // whole scene again to do it: at night it is left out.
    occlusion.enabled = quality === "high" && look.night < OCCLUSION_UNTIL_NIGHT;
    for (const light of neonLights) {
      light.intensity = NEON_LIGHT_INTENSITY * look.night;
    }
    buildings.setNight(look.night);
    helipad.setNight(look.night);
    // The halos are an extra layer of glow, left out on Low.
    neonHaze.setStrength(quality === "low" ? 0 : look.night);
    buildings.animate(time / 1000);
    buildings.setFrost(look.snowCover);
    landmarks.setNight(look.night);
    traffic.setNight(look.night);
    police.setNight(look.night);
    furniture.setNight(look.night);
    streets.setWetness(look.wetness);
    for (const material of groundMaterials) {
      material.roughness = 0.95 - 0.6 * look.wetness;
    }
    trees.setBare(look.bareTrees);
    trees.update(camera.position.x, -camera.position.z);
    crowd.setRain(look.rain);
    worldWeather.apply(look, time, camera.position, renderer.getPixelRatio());
  }

  // The free camera for looking around: drag to move, right-drag to turn, scroll to zoom.
  const controls = new MapControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = toRadians(82);
  controls.minDistance = 15;
  controls.maxDistance = 3000;

  const car = new Group();
  car.visible = false;
  const standInCar = createStandInCar();
  car.add(standInCar);
  scene.add(car);
  // The player's helicopter, the dust or spray its rotor blows up, and its helipad.
  const helicopter = createHelicopterModel("player");
  scene.add(helicopter.group);
  const rotorWash = createRotorWash();
  scene.add(rotorWash.points);
  const helipad = createHelipad(HELIPAD_RADIUS_METERS);
  helipad.group.position.copy(toScene(HELIPAD));
  scene.add(helipad.group);
  /** The helicopter being flown, or where it stands while nobody flies it. */
  let flownAircraft: AircraftPose | null = null;
  let parkedAircraft: AircraftPose | null = null;
  const smokeFromAircraft = new Vector3();
  /** How high the ground or a roof is under a spot: landmarks count, at their tops. */
  const surfaceHeightAt = (point: LngLat): number =>
    Math.max(world.buildingHeightAt(point), landmarks.topAt(point));
  new GLTFLoader()
    .loadAsync(`${baseUrl}${CAR_MODEL_PATH}`)
    .then(({ scene: model }) => {
      model.traverse((part) => {
        if (!(part instanceof Mesh)) {
          return;
        }
        part.castShadow = true;
        // See-through glass makes the whole scene be drawn a second time; tinted glass is
        // nearly as good and keeps the game smooth.
        const material: unknown = part.material;
        if (material instanceof MeshPhysicalMaterial && material.transmission > 0) {
          material.transmission = 0;
          material.transparent = true;
          material.opacity = 0.45;
        }
      });
      car.remove(standInCar);
      car.add(model);
    })
    .catch((error: unknown) => {
      console.error("The car model could not be loaded, so the simple car stays", error);
    });

  const beacon = new Mesh(
    new CylinderGeometry(
      BEACON_RADIUS_METERS,
      BEACON_RADIUS_METERS,
      BEACON_HEIGHT_METERS,
      24,
      1,
      true,
    ),
    new MeshBasicMaterial({
      color: BEACON_COLOR,
      transparent: true,
      opacity: 0.45,
      side: DoubleSide,
      depthWrite: false,
      fog: false,
    }),
  );
  beacon.visible = false;
  scene.add(beacon);
  // The waypoint's beam: the same shape in another colour, so it is not taken for a delivery.
  const waypointBeacon = new Mesh(beacon.geometry, beacon.material.clone());
  waypointBeacon.material.color.set(WAYPOINT_COLOR);
  waypointBeacon.visible = false;
  scene.add(waypointBeacon);

  const labelLayer = createElement("div", { className: "world-labels" });
  container.append(labelLayer);
  const labels: Label[] = [];
  // The waypoint's label has a layer of its own, so hiding landmark labels leaves it showing.
  const waypointLayer = createElement("div", { className: "world-labels" });
  container.append(waypointLayer);
  let waypointLabel: Label | null = null;
  // Health bars over whoever was just hit or is under the crosshair: a handful at most.
  const barLayer = createElement("div", { className: "world-labels health-bars" });
  container.append(barLayer);
  const healthBars = createHealthBars(barLayer, MOST_HEALTH_BARS);
  const crowdBars: HealthBar[] = Array.from({ length: MOST_HEALTH_BARS }, () => ({
    east: 0,
    north: 0,
    height: 0,
    share: 0,
  }));
  const shownBars: WorldHealthBar[] = Array.from({ length: MOST_HEALTH_BARS }, () => ({
    position: new Vector3(),
    share: 0,
  }));

  /** Puts the health bars over the people hit lately and whoever the player is aiming at. */
  function showHealthBars(): void {
    if (inside || !playerNearby || playerNearby.isDriving) {
      aimedPlayer = null;
      healthBars.show(shownBars, 0, camera);
      return;
    }
    camera.getWorldDirection(looking);
    const aimedAt = crowd.personOnLine(
      camera.position,
      looking,
      TUNABLES.combat.healthBarRangeMeters,
    );
    let count = crowd.healthBars(aimedAt, crowdBars);
    for (let index = 0; index < count; index += 1) {
      const bar = crowdBars[index];
      shownBars[index].position.set(bar.east, bar.height, -bar.north);
      shownBars[index].share = bar.share;
    }
    // Other players, by the same rule: hit lately, or under the crosshair.
    aimedPlayer =
      playerOnLine(camera.position, looking, TUNABLES.pvp.challengeRangeMeters)?.id ?? null;
    const lately = Date.now() - TUNABLES.combat.healthBarSeconds * 1000;
    for (const { player, east, north, chest } of walkingPlayers()) {
      if (count < shownBars.length && (player.id === aimedPlayer || player.hurtAt > lately)) {
        shownBars[count].position.set(east, chest + 0.95, -north);
        shownBars[count].share = player.health / 100;
        count += 1;
      }
    }
    healthBars.show(shownBars, count, camera);
  }
  const projected = new Vector3();
  // Other players online, with their name tags in a layer of their own.
  const tagLayer = createElement("div", { className: "world-labels player-tags" });
  container.append(tagLayer);
  const otherPlayers = createOtherPlayers((point, height) => toScene(point, height), tagLayer);
  scene.add(otherPlayers.scenery);
  let otherPlayersNow: () => OtherPlayer[] = () => [];
  /** The other players this frame, and who is told when this player's weapon reaches one. */
  let playersNow: OtherPlayer[] = [];
  let strikePlayer: (id: string, weapon: Weapon) => void = () => {};
  let aimedPlayer: string | null = null;
  const toPlayer = new Vector3();

  /** The other players on foot and on their feet, with where their chests are. */
  function walkingPlayers(): { player: OtherPlayer; east: number; north: number; chest: number }[] {
    return playersNow.flatMap((player) => {
      if (player.pose.mode !== "walking" || isDown(player.pose) || player.health <= 0) {
        return [];
      }
      const { east, north } = world.toLocal(player.pose);
      return [{ player, east, north, chest: player.pose.altitude + CHEST_HEIGHT_METERS }];
    });
  }

  /** The nearest other player on a line from the eye, within a distance, or null. */
  function playerOnLine(from: Vector3, direction: Vector3, reach: number): OtherPlayer | null {
    let nearest: OtherPlayer | null = null;
    let nearestAlong = reach;
    for (const { player, east, north, chest } of walkingPlayers()) {
      toPlayer.set(east - from.x, chest - from.y, -north - from.z);
      const along = toPlayer.dot(direction);
      if (along <= 0 || along >= nearestAlong) {
        continue;
      }
      if (toPlayer.addScaledVector(direction, -along).length() < PERSON_RADIUS_METERS) {
        nearest = player;
        nearestAlong = along;
      }
    }
    return nearest;
  }

  /** The spot in the scene for a place on the ground. East is +x and north is -z. */
  function toScene(place: LngLat, heightMeters = 0): Vector3 {
    const { east, north } = world.toLocal(place);
    return new Vector3(east, heightMeters, -north);
  }

  /** Draws no further than the haze lets anything be seen, in steps, so it changes rarely. */
  function fitFarToHaze(): void {
    const seen = Math.min(FURTHEST_DRAWN_METERS, HAZE_LENGTHS_SEEN / Math.max(1e-6, haze.density));
    const far = Math.ceil(seen / 100) * 100;
    if (far !== camera.far) {
      camera.far = far;
      camera.updateProjectionMatrix();
      sunlight.cameraChanged();
    }
  }

  function setFieldOfView(degrees: number): void {
    camera.fov = degrees;
    camera.updateProjectionMatrix();
    sunlight.cameraChanged();
  }

  function fitToContainer(): void {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) {
      return;
    }
    renderer.setSize(clientWidth, clientHeight, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(clientWidth, clientHeight);
    mirror.setSize(clientWidth * renderer.getPixelRatio(), clientHeight * renderer.getPixelRatio());
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    sunlight.cameraChanged();
  }

  /** Sets how good the picture is: shadows, ambient occlusion, smoothing and sharpness. */
  function setQuality(next: Quality): void {
    quality = next;
    const hadShadows = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = next !== "low";
    sunlight.setQuality(next);
    mirror.setQuality(next);
    occlusion.enabled = next === "high";
    smoothing.enabled = next !== "low";
    // Changing the smoothing samples needs the buffers made again, at the next frame.
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      if (target.samples !== MULTISAMPLES[next]) {
        target.samples = MULTISAMPLES[next];
        target.dispose();
      }
    }
    sharpest = Math.min(window.devicePixelRatio, SHARPEST_PIXEL_RATIO[next]);
    renderer.setPixelRatio(Math.min(renderer.getPixelRatio(), sharpest));
    // Turning shadows on or off changes every material's shader, which takes a moment to
    // rebuild, so it is only done when that actually changes.
    if (renderer.shadowMap.enabled !== hadShadows) {
      scene.traverse((part) => {
        if (part instanceof Mesh) {
          (Array.isArray(part.material) ? part.material : [part.material]).forEach((material) => {
            material.needsUpdate = true;
          });
        }
      });
    }
    fitToContainer();
    warmUpShaders();
  }

  /**
   * Builds the shaders of everything in the town now, including what is not on show yet (the
   * blade, the blaster's bolts, police cars, the beacon), so that the first time each appears
   * the game does not stop to build its shader. Cheap when they are already built.
   */
  function warmUpShaders(): void {
    sunlight.prepare(scene);
    // Shaders differ by where the picture goes: the town is drawn into the effects' buffer,
    // not straight to the screen, so they are built for that.
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(composer.renderTarget1);
    renderer.compile(scene, camera);
    renderer.setRenderTarget(target);
  }

  function positionLabels(): void {
    const { clientWidth, clientHeight } = container;
    for (const label of waypointLabel ? [...labels, waypointLabel] : labels) {
      projected.copy(label.position).project(camera);
      // Past 1 the point is behind the camera or beyond the furthest thing drawn.
      const isInView =
        projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2;
      label.element.style.visibility = isInView ? "visible" : "hidden";
      if (isInView) {
        const x = Math.round((projected.x * 0.5 + 0.5) * clientWidth);
        const y = Math.round((-projected.y * 0.5 + 0.5) * clientHeight);
        label.element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    }
  }

  function lookAround(center: LngLat, heading: number): void {
    const target = toScene(center);
    const tilt = toRadians(LOOK_AROUND_TILT_DEGREES);
    const back = LOOK_AROUND_DISTANCE_METERS * Math.cos(tilt);
    camera.position.set(
      target.x - Math.sin(toRadians(heading)) * back,
      LOOK_AROUND_DISTANCE_METERS * Math.sin(tilt),
      target.z + Math.cos(toRadians(heading)) * back,
    );
    controls.target.copy(target);
    controls.enabled = true;
    setFieldOfView(LOOK_AROUND_FIELD_OF_VIEW_DEGREES);
    controls.update();
  }

  /** The player's own sports car when it is parked, not driven. */
  let ownCarParkedAt: VehiclePose | null = null;
  let drivenVehicle: VehiclePose | null = null;
  let drivenSpeed = 0;
  let drivenDamage = 0;
  const carHits = { knocked: 0, pushed: 0 };
  const smoke = createSmoke();
  scene.add(smoke.scenery);
  // Drips off roof edges and spray behind cars, on wet days.
  const rainExtras = createRainExtras(world);
  scene.add(rainExtras.scenery);
  // Icicles on roofs and people's breath, in winter.
  const winter = createWinter(world);
  scene.add(winter.scenery);
  const smokeFrom = new Vector3();
  const paint = new Color();

  /** The player as traffic sees them: their car, or themselves on foot; nothing when flying. */
  const playerBox: CarBox = { east: 0, north: 0, heading: 0, halfLength: 0, halfWidth: 0 };
  const playerBoxes = [playerBox];
  function playerInRoad(): CarBox[] {
    if (!playerNearby || (playerNearby.altitude ?? 0) > 0 || flownAircraft) {
      return [];
    }
    playerBox.east = playerNearby.east;
    playerBox.north = playerNearby.north;
    playerBox.heading = drivenVehicle?.heading ?? 0;
    playerBox.halfLength = drivenVehicle ? VEHICLE_SIZES.car.halfLength : ON_FOOT_HALF_METERS;
    playerBox.halfWidth = drivenVehicle ? VEHICLE_SIZES.car.halfWidth : ON_FOOT_HALF_METERS;
    return playerBoxes;
  }

  /** Turns a car model to a compass heading. Both models point their nose along +z. */
  function placeModel(model: Group, pose: VehiclePose): void {
    model.position.copy(toScene(pose.position));
    model.rotation.y = Math.PI - toRadians(pose.heading);
  }

  /** Draws the car being driven, and the player's sports car if it is parked somewhere. */
  function drawCar(vehicle: VehiclePose | null): void {
    drivenVehicle = vehicle;
    const ownCarPose = vehicle?.color === null ? vehicle : ownCarParkedAt;
    car.visible = ownCarPose !== null;
    if (ownCarPose) {
      placeModel(car, ownCarPose);
    }
    traffic.drivenCar.visible = vehicle !== null && vehicle.color !== null;
    if (vehicle && vehicle.color !== null) {
      // A damaged car's paint is dulled and scorched.
      paint.set(vehicle.color).lerp(SCORCHED_PAINT, drivenDamage * 0.5);
      traffic.paintDrivenCar(`#${paint.getHexString()}`);
      placeModel(traffic.drivenCar, vehicle);
    }
  }

  // The menu's flight round campus, and the slow turn of the camera while play is paused.
  const flyover = createFlyover(FLYOVER_STOPS, toScene);
  const flyoverAim = new Vector3();
  /** When the flight started, in frame time, -1 until its first frame, or null when off. */
  let flyoverStartedAt: number | null = null;
  let isDrifting = false;

  new ResizeObserver(fitToContainer).observe(container);
  fitToContainer();
  let lastFrameAt = performance.now();
  // Watches how fast frames come, for drawing fewer pixels if the game runs slowly.
  const sharpnessJudge = createSharpnessJudge(sharpest);
  let lastWorkMs = 0;
  renderer.setAnimationLoop((time: number) => {
    const workStartedAt = performance.now();
    renderer.info.reset();
    // A long gap, such as after the tab was hidden, must not become one huge step.
    const seconds = Math.min(0.1, Math.max(0, (time - lastFrameAt) / 1000));
    lastFrameAt = time;
    if (sharpnessSetting === "auto") {
      const sharpness = sharpnessJudge.frame(time, seconds * 1000, renderer.getPixelRatio());
      if (sharpness !== null) {
        renderer.setPixelRatio(sharpness);
        fitToContainer();
      }
    }
    if (flyoverStartedAt !== null) {
      // The menu's flight: the camera follows the path, looking at each sight in turn.
      if (flyoverStartedAt < 0) {
        flyoverStartedAt = time;
      }
      flyover.poseAt((time - flyoverStartedAt) / 1000, camera.position, flyoverAim);
      camera.lookAt(flyoverAim);
    } else if (isDrifting && !controls.enabled) {
      camera.rotateOnWorldAxis(STRAIGHT_UP, -toRadians(PAUSED_DRIFT_DEGREES_PER_SECOND) * seconds);
    }
    if (controls.enabled) {
      controls.update();
    }
    const focus = controls.enabled ? controls.target : camera.position;
    traffic.update(seconds, focus.x, -focus.z, inside ? [] : playerInRoad());
    furniture.update(camera.position.x, -camera.position.z);
    buildings.showRoofPropsNear(camera.position);
    buildingChunks.showNear(camera.position);
    // Indoors they wait, out of sight, just as they are, for when the player comes out.
    otherPlayers.scenery.visible = !inside;
    tagLayer.hidden = Boolean(inside);
    if (!inside) {
      playersNow = otherPlayersNow();
      otherPlayers.update(playersNow, camera, seconds);
    } else {
      playersNow = [];
    }
    const droneCentre = playerSpot ?? focus;
    // People below a helicopter flying over do not step aside for it.
    const isFlyingOver = (playerNearby?.altitude ?? 0) > FLYING_ABOVE_METERS;
    crowd.update(seconds, droneCentre.x, -droneCentre.z, time, isFlyingOver ? null : playerNearby);
    combat.update(seconds, droneCentre.x, -droneCentre.z, time);
    if (inside) {
      // Inside, the town waits: the police lose sight of the player, who cannot be hit by cars.
      inside.built.update(seconds, { night: look.night, skyColor: look.skyColor });
    } else {
      police.update(seconds, playerNearby, time);
    }
    if (!inside && drivenVehicle && playerNearby && Math.abs(drivenSpeed) > 0.5) {
      // People in the car's way are knocked down or pushed aside.
      const travel = drivenSpeed > 0 ? drivenVehicle.heading : drivenVehicle.heading + 180;
      for (const people of [crowd, police]) {
        const sweep = people.carSweep(
          playerNearby.east,
          playerNearby.north,
          travel,
          Math.abs(drivenSpeed),
        );
        carHits.knocked += sweep.knocked;
        carHits.pushed += sweep.pushed;
      }
    }
    // Smoke pours from under a damaged car's bonnet.
    const isSmoking = drivenVehicle !== null && drivenDamage >= SMOKES_FROM_DAMAGE;
    if (drivenVehicle && isSmoking) {
      const { east, north } = world.toLocal(drivenVehicle.position);
      const radians = toRadians(drivenVehicle.heading);
      smokeFrom.set(east + Math.sin(radians) * 1.5, 1.1, -(north + Math.cos(radians) * 1.5));
    }
    if (!inside) {
      const sprayingCars: MovingCar[] = traffic.movingNear(focus.x, -focus.z, SPRAYING_CARS);
      if (drivenVehicle && playerNearby) {
        sprayingCars.push({
          east: playerNearby.east,
          north: playerNearby.north,
          heading: drivenVehicle.heading,
          speed: drivenSpeed,
        });
      }
      rainExtras.update(seconds, camera.position, look.rain, look.wetness, sprayingCars);
      winter.update(
        seconds,
        camera.position,
        look.snowCover,
        look.snowCover > 0.5
          ? crowd.headsNear(
              camera.position.x,
              -camera.position.z,
              BREATHING_PEOPLE,
              BREATH_SEEN_METERS,
            )
          : [],
      );
    }
    const aircraft = flownAircraft ?? parkedAircraft;
    const isAircraftSmoking = flownAircraft !== null && flownAircraft.damage >= SMOKES_FROM_DAMAGE;
    if (aircraft) {
      const { east, north } = world.toLocal(aircraft.position);
      placeHelicopter(
        helicopter.group,
        east,
        aircraft.altitude,
        -north,
        aircraft.heading,
        aircraft.pitch,
        aircraft.roll,
      );
      helicopter.spinRotors(aircraft.rotor, seconds);
      helicopter.blink(time / 1000);
      // The rotor blows up dust, leaves, snow or spray from the ground or roof under it, and
      // ripples puddles.
      const below = surfaceHeightAt(aircraft.position);
      const strength =
        aircraft.rotor * Math.max(0, 1 - (aircraft.altitude - below) / WASH_REACH_METERS);
      const kind: WashKind = look.snowCover > 0.5 ? "snow" : look.wetness > 0.3 ? "spray" : "dust";
      rotorWash.update(seconds, east, below, -north, inside ? 0 : strength, kind);
      wet.wash.value.set(east, -north, below === 0 && !inside ? strength : 0);
      smokeFromAircraft.set(east, aircraft.altitude + 2.2, -north);
    } else {
      wet.wash.value.z = 0;
    }
    helicopter.group.visible = aircraft !== null && !inside;
    smoke.update(
      seconds,
      isSmoking ? smokeFrom : isAircraftSmoking ? smokeFromAircraft : null,
      ((isAircraftSmoking && flownAircraft ? flownAircraft.damage : drivenDamage) -
        SMOKES_FROM_DAMAGE) /
        (1 - SMOKES_FROM_DAMAGE),
    );
    streets.setOpacity(
      Math.min(
        1,
        Math.max(
          0,
          (STREETS_GONE_ABOVE_METERS - camera.position.y) /
            (STREETS_GONE_ABOVE_METERS - STREETS_SOLID_BELOW_METERS),
        ),
      ),
    );
    positionLabels();
    showHealthBars();
    look = nextLook(look, targetLook, seconds);
    applyLook(time);
    fitFarToHaze();
    if (look.night > 0.05 && time - lastNeonRefreshAt > NEON_LIGHT_REFRESH_MS) {
      lastNeonRefreshAt = time;
      moveNeonLights(focus.x, -focus.z);
    }
    // New materials appear as things load or are made; get them ready for the shadows.
    if (time - lastPreparedAt > PREPARE_EVERY_MS) {
      lastPreparedAt = time;
      sunlight.prepare(scene);
    }
    sunlight.update();
    // Wet ground reflects the scene: drawn again from under the ground, before the picture.
    wet.wetness.value = look.wetness;
    wet.puddles.value = look.puddles;
    wet.rain.value = look.rain;
    wet.time.value = time / 1000;
    wet.frozen.value = look.snowCover;
    mirror.update(
      !inside && look.wetness > 0.05 && camera.position.y < MIRROR_BELOW_CAMERA_METERS,
      // Left out: falling rain, the player's hands, and the ground itself, which can only be
      // seen from above.
      [
        worldWeather.particles,
        combat.heldItem,
        ground,
        streets.scenery,
        rainExtras.scenery,
        winter.scenery,
      ],
    );
    // The town is drawn into whichever buffer the effects read first; occlusion reads its depth.
    const depth = composer.readBuffer.depthTexture;
    occlusion.gtaoMaterial.uniforms.tDepth.value = depth;
    occlusion.pdMaterial.uniforms.tDepth.value = depth;
    groundFog.setView(depth, camera);
    groundFog.setLook(
      quality === "low" ? 0 : look.groundFog,
      fogColor.setRGB(...look.hazeColor),
      sunDirection,
      shaftColor.setRGB(...look.sunColor).multiplyScalar(1 - look.night),
    );
    groundFog.enabled = look.groundFog > 0 && quality !== "low";
    sunShafts.setDepth(depth);
    sunShafts.setSun(
      sunOnScreen(camera, sunDirection),
      quality === "low" ? 0 : look.sunShafts,
      shaftColor.setRGB(...look.sunColor),
      container.clientWidth,
      container.clientHeight,
    );
    sunShafts.enabled = sunShafts.isShowing();
    composer.render();
    lastWorkMs = performance.now() - workStartedAt;
  });

  return {
    lookSurface: renderer.domElement,
    startingEyeHeightMeters: EYE_HEIGHT_METERS,

    enter() {
      controls.enabled = false;
      setFieldOfView(PLAY_FIELD_OF_VIEW_DEGREES);
    },

    exit(position, heading) {
      drawCar(null);
      flownAircraft = null;
      combat.hold(null);
      combat.setPlayerOnFoot(null);
      playerSpot = null;
      playerNearby = null;
      police.clear();
      lookAround(position, heading);
    },

    viewCenter() {
      const toTarget = controls.target.clone().sub(camera.position);
      const heading = (Math.atan2(toTarget.x, -toTarget.z) * 180) / Math.PI;
      return {
        position: world.toLngLat({ east: controls.target.x, north: -controls.target.z }),
        heading: (heading + 360) % 360,
      };
    },

    show(view) {
      const eye = toScene(view.camera, view.eyeHeightMeters);
      // Look pitch counts up from straight down, so 90 is level and less looks at the ground.
      const elevation = toRadians(view.lookPitch - 90);
      const heading = toRadians(view.heading);
      camera.position.copy(eye);
      const fieldOfView = PLAY_FIELD_OF_VIEW_DEGREES + view.extraFieldOfViewDegrees;
      if (Math.abs(camera.fov - fieldOfView) > 0.01) {
        setFieldOfView(fieldOfView);
      }
      camera.lookAt(
        eye.x + Math.sin(heading) * Math.cos(elevation),
        eye.y + Math.sin(elevation),
        eye.z - Math.cos(heading) * Math.cos(elevation),
      );
      drivenSpeed = view.vehicle ? view.vehicleSpeed : 0;
      drivenDamage = view.vehicle ? view.vehicleDamage : 0;
      drawCar(view.vehicle);
      flownAircraft = view.aircraft;
      combat.hold(view.vehicle || view.aircraft ? null : view.heldItem, camera.aspect);
      // Drones cannot reach the player indoors, or in a car or helicopter.
      combat.setPlayerOnFoot(view.vehicle || view.aircraft || inside ? null : eye);
      const spotNow = toScene(view.vehicle?.position ?? view.aircraft?.position ?? view.camera);
      // How fast the player is going, from how far they moved since the last frame drawn.
      const now = performance.now();
      if (playerSpot && now > lastPlayerSpotAt) {
        const speedNow = playerSpot.distanceTo(spotNow) / ((now - lastPlayerSpotAt) / 1000);
        playerSpeed += (Math.min(60, speedNow) - playerSpeed) * 0.3;
      }
      lastPlayerSpotAt = now;
      playerSpot = spotNow;
      playerNearby = {
        east: spotNow.x,
        north: -spotNow.z,
        isDriving: view.vehicle !== null || view.aircraft !== null,
        altitude: view.aircraft
          ? view.aircraft.altitude - surfaceHeightAt(view.aircraft.position)
          : 0,
        speed: playerSpeed,
      };
      playerHeading = view.heading;
    },

    setWeather,
    setQuality,

    renderStats() {
      let lights = 0;
      renderPass.scene.traverseVisible((part) => {
        lights += Number((part as { isLight?: boolean }).isLight === true);
      });
      return {
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        lights,
        shaders: renderer.info.programs?.length ?? 0,
        workMs: lastWorkMs,
        pixelRatio: renderer.getPixelRatio(),
      };
    },

    frameWorkMs: () => lastWorkMs,

    setGlowAllowed(isAllowed) {
      isGlowAllowed = isAllowed;
    },

    setSharpness(sharpness) {
      sharpnessSetting = sharpness;
      if (sharpness !== "auto") {
        renderer.setPixelRatio(sharpness === "fast" ? 1 : sharpest);
        fitToContainer();
      }
    },

    takeHits: () => combat.takeHits(),
    takePunches: () => crowd.takePunchesOnPlayer(),

    useHeldItem() {
      camera.getWorldDirection(looking);
      combat.use(camera.position, looking, playerHeading);
    },

    punch() {
      camera.getWorldDirection(looking);
      combat.use(camera.position, looking, playerHeading);
      if (inside) {
        return false;
      }
      const struck = playerOnLine(camera.position, looking, PUNCH_REACH_METERS);
      if (struck) {
        strikePlayer(struck.id, "hands");
        return true;
      }
      return (
        police.punch(camera.position, looking, PUNCH_REACH_METERS) ||
        crowd.punch(camera.position, looking)
      );
    },

    setWantedStars: (stars) => police.setStars(stars),

    takePoliceReport() {
      const report = police.takeReport();
      return { ...report, incidents: [...crowd.takeIncidents(), ...report.incidents] };
    },

    clearPolice: () => police.clear(),

    iceUnder(point) {
      const { east, north } = world.toLocal(point);
      return look.snowCover * iceAt(east, north);
    },

    doorNear(point, meters) {
      const { east, north } = world.toLocal(point);
      const [column, row] = [
        Math.floor(east / DOOR_CELL_METERS),
        Math.floor(north / DOOR_CELL_METERS),
      ];
      let nearest: { id: number; name: string } | null = null;
      let nearestMeters = meters;
      for (let stepColumn = -1; stepColumn <= 1; stepColumn += 1) {
        for (let stepRow = -1; stepRow <= 1; stepRow += 1) {
          for (const id of doorCells.get(`${column + stepColumn},${row + stepRow}`) ?? []) {
            const door = buildings.doors[id];
            const distance = Math.hypot(door.east - east, door.north - north);
            const contents = distance < nearestMeters ? interiorOf(door) : null;
            if (contents) {
              nearest = { id, name: contents.name };
              nearestMeters = distance;
            }
          }
        }
      }
      return nearest;
    },

    enterBuilding(id) {
      const door = buildings.doors[id];
      const contents = interiorOf(door) ?? { kind: "academic" as const, name: "Building" };
      const inward: [number, number] = [-door.outward[0], -door.outward[1]];
      const plan = planInterior(contents.kind, contents.name, door.building * 13 + id);
      const built = buildInterior(plan, { east: door.east, north: door.north, inward });
      inside = { built, plan, door, inward };
      // The camera, with the item in the player's hands, moves into the inside's scene, so
      // it is kept up to date as that scene is drawn.
      built.scene.add(camera);
      renderPass.scene = built.scene;
      occlusion.scene = built.scene;
      labelLayer.hidden = true;
      // From the plan's start, across to the right and on in, back to the map.
      const right = [inward[1], -inward[0]];
      const start = world.toLngLat({
        east: door.east + right[0] * plan.start.x + inward[0] * plan.start.z,
        north: door.north + right[1] * plan.start.x + inward[1] * plan.start.z,
      });
      return {
        start: { position: start, heading: compassOf(inward) },
        ceilingMeters: plan.ceiling,
      };
    },

    leaveBuilding() {
      if (!inside) {
        return { position: world.toLngLat({ east: 0, north: 0 }), heading: 0 };
      }
      const { door } = inside;
      scene.add(camera);
      inside.built.dispose();
      inside = null;
      renderPass.scene = scene;
      occlusion.scene = scene;
      labelLayer.hidden = false;
      const outside = world.toLngLat({
        east: door.east + door.outward[0] * OUTSIDE_DOOR_METERS,
        north: door.north + door.outward[1] * OUTSIDE_DOOR_METERS,
      });
      return { position: outside, heading: compassOf(door.outward) };
    },

    isBlockedInside(point) {
      const spot = toPlan(point);
      return inside ? isBlockedInside(inside.plan, spot.x, spot.z, BODY_RADIUS_METERS) : false;
    },

    isAtBuildingExit(point) {
      const spot = toPlan(point);
      return inside !== null && isAtExit(spot.x, spot.z);
    },

    obstaclesNear(point, meters) {
      const { east, north } = world.toLocal(point);
      const near: Obstacle[] = [];
      const reach = Math.ceil(meters / OBSTACLE_CELL_METERS);
      const [column, row] = obstacleCellOf(east, north);
      for (let stepColumn = -reach; stepColumn <= reach; stepColumn += 1) {
        for (let stepRow = -reach; stepRow <= reach; stepRow += 1) {
          for (const id of obstacleCells.get(`${column + stepColumn},${row + stepRow}`) ?? []) {
            const obstacle = obstacles[id];
            if (
              !knockedOver.has(id) &&
              Math.hypot(obstacle.east - east, obstacle.north - north) < meters
            ) {
              near.push({
                id,
                position: world.toLngLat(obstacle),
                radiusMeters: obstacle.radius,
                isLight: obstacle.kind !== null,
              });
            }
          }
        }
      }
      return near;
    },

    knockOver(id, heading, speed) {
      const obstacle = obstacles[id];
      if (obstacle?.kind && !knockedOver.has(id)) {
        knockedOver.add(id);
        furniture.knockOver(obstacle.kind, obstacle.index, heading, speed);
        if (obstacle.kind === "benches") {
          crowd.benchKnockedOver(obstacle.east, obstacle.north);
        }
      }
    },

    trafficNear(point, meters) {
      if (inside) {
        return [];
      }
      const { east, north } = world.toLocal(point);
      return traffic.bodiesNear(east, north, meters).map(({ id, box, speed, mass }) => ({
        id,
        east: box.east - east,
        north: box.north - north,
        heading: box.heading,
        speed,
        halfLength: box.halfLength,
        halfWidth: box.halfWidth,
        mass,
      }));
    },

    shoveTraffic: (id, east, north) => traffic.shove(id, east, north),

    trafficWaiting: () => traffic.waiting(),

    takeTrafficBumps: () => traffic.takeBumps(),

    takeCarHits() {
      const taken = { ...carHits };
      carHits.knocked = 0;
      carHits.pushed = 0;
      return taken;
    },

    sirenMeters: () =>
      playerNearby ? police.nearestSirenMeters(playerNearby.east, playerNearby.north) : Infinity,

    policeSpots: () => police.positions().map((spot) => world.toLngLat(spot)),

    dronesDown: () => combat.dronesDown(),

    aimedAtPerson() {
      if (inside) {
        return false;
      }
      camera.getWorldDirection(looking);
      return (
        crowd.personOnLine(camera.position, looking, AIM_REACH_METERS) >= 0 ||
        police.isOfficerOnLine(camera.position, looking, AIM_REACH_METERS)
      );
    },

    showParkedCars(cars) {
      ownCarParkedAt = cars.find((parked) => parked.color === null) ?? null;
      traffic.setParkedBoxes(
        cars.map((parked) => ({
          ...world.toLocal(parked.position),
          heading: parked.heading,
          ...VEHICLE_SIZES.car,
        })),
      );
      traffic.showParked(
        cars.flatMap((parked) => {
          if (parked.color === null) {
            return [];
          }
          const { east, north } = world.toLocal(parked.position);
          return [{ east, north, heading: parked.heading, color: parked.color }];
        }),
      );
      drawCar(drivenVehicle);
    },

    showBeacon(spot) {
      beacon.visible = spot !== null;
      if (spot) {
        beacon.position.copy(toScene(spot, BEACON_HEIGHT_METERS / 2 - 1));
      }
    },

    lookAround,

    startFlyover() {
      if (flyoverStartedAt !== null) {
        return;
      }
      flyoverStartedAt = -1;
      controls.enabled = false;
      setFieldOfView(LOOK_AROUND_FIELD_OF_VIEW_DEGREES);
      labelLayer.hidden = true;
    },

    stopFlyover() {
      flyoverStartedAt = null;
      labelLayer.hidden = false;
    },

    setPausedDrift(isOn) {
      isDrifting = isOn;
    },

    showParkedAircraft(pose) {
      parkedAircraft = pose;
    },

    onPlayerStruck(handler) {
      strikePlayer = handler;
    },

    playerAimedAt: () => aimedPlayer,

    followOtherPlayers(source) {
      otherPlayersNow = source;
    },

    surfaceHeightAt,

    isWaterAt: (point) => world.isWaterAt(point),

    viewFrom(from, height, at, atHeight) {
      flyoverStartedAt = null;
      controls.enabled = false;
      camera.position.copy(toScene(from, height));
      camera.lookAt(toScene(at, atHeight));
    },

    showWaypoint(spot, label) {
      waypointBeacon.visible = spot !== null;
      waypointLayer.replaceChildren();
      waypointLabel = null;
      if (spot) {
        waypointBeacon.position.copy(toScene(spot, BEACON_HEIGHT_METERS / 2 - 1));
        if (label) {
          const roofHeight = Math.max(world.buildingHeightAt(spot), landmarks.topAt(spot));
          waypointLabel = {
            element: label,
            position: toScene(spot, roofHeight + LABEL_CLEARANCE_METERS),
          };
          waypointLayer.append(label);
        }
      }
    },

    addLabel(place, element) {
      const roofHeight = Math.max(world.buildingHeightAt(place), landmarks.topAt(place));
      labels.push({ element, position: toScene(place, roofHeight + LABEL_CLEARANCE_METERS) });
      labelLayer.append(element);
    },
  };
}
