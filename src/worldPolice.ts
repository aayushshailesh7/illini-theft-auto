import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Quaternion,
  SphereGeometry,
  SpotLight,
  Vector3,
  type BufferGeometry,
} from "three";
import {
  BLADE_REACH_METERS,
  CHEST_HEIGHT_METERS,
  distanceFromPath,
  isInBladeArc,
  PERSON_RADIUS_METERS,
} from "./combat";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { isUnderCar } from "./crash";
import {
  canPoliceSee,
  hitOfficerWithCar,
  punchOfficer,
  startOfficer,
  startPoliceCar,
  startPoliceHeli,
  stepOfficer,
  stepPoliceCar,
  stepPoliceHeli,
  type IsBlocked,
  type Officer,
  type PoliceCar,
  type PoliceHeli,
  type PoliceReport,
  type Suspect,
} from "./police";
import { isPointInPolygon } from "./geo";
import {
  blockCells,
  createNavGrid,
  headingDownhill,
  measureDistances,
  type NavGrid,
} from "./navField";
import { createRoadFinder, poseOf } from "./traffic";
import { isInsideAnyFootprint, type Footprint } from "./walk";
import { policeFor } from "./wanted";
import { CAR_REACH, SKIN_TONES, type CarSweep } from "./worldCrowd";
import type { World } from "./worldData";
import { carGeometries } from "./worldTraffic";
import { createHelicopterModel, createSearchBeam, placeHelicopter } from "./worldHeli";
import { steadyRandom } from "./worldTrees";

const MOST_OFFICERS = 12;
const MOST_CARS = 4;
const MOST_HELIS = 2;
/** A helicopter flying off is forgotten this far away. */
const HELI_FORGET_BEYOND_METERS = 900;
/** The searchlight: how wide its beam is (radians from its middle) and how bright. */
const SEARCHLIGHT = { angle: 0.1, day: 8000, night: 60000 };
const BEAM_OPACITY = { day: 0.025, night: 0.06 };
/** Officers on foot turn up this far from the player, and police cars further out, on a road. */
const OFFICER_SPAWN_METERS = [55, 80];
const CAR_SPAWN_METERS = [110, 170];
/** A new officer or car joins the chase at most this often. */
const SPAWN_PAUSE_SECONDS = 1.5;
/** Police further than this are forgotten; those walking or driving off, sooner. */
const FORGET_BEYOND_METERS = 300;
const FORGET_LEAVING_BEYOND_METERS = 120;
/** Buildings within this distance of the player are what the police steer round. */
const BUILDINGS_REACH_METERS = 340;
const BUILDINGS_REFRESH_SECONDS = 1;
/**
 * The police find their way round buildings on a grid of cells this far round the player,
 * remade once the player is this far from its middle, and re-measured as they move.
 */
const NAV_RADIUS_METERS = 200;
const NAV_CELL_METERS = 2.5;
const NAV_REMAKE_BEYOND_METERS = 60;
const NAV_REMEASURE_BEYOND_METERS = 3;
const NAV_REMEASURE_PAUSE_SECONDS = 0.25;
/** From three stars, police cars drive into the player's car. */
const RAMMING_STARS = 3;
/** A stun bolt or the blade is worth this many punches to an officer, who takes three. */
const WEAPON_PUNCHES = 2;
const AIM_RADIUS_METERS = 0.45;
/** The roof lights flash red, then blue, a few times a second. */
const FLASH_MS = 140;
const RED_ON = new Color(6, 0.25, 0.2);
const RED_OFF = new Color(0.3, 0.02, 0.02);
const BLUE_ON = new Color(0.25, 0.7, 7);
const BLUE_OFF = new Color(0.02, 0.05, 0.35);
const RED_LIGHT = new Color("#ff2a2a");
const BLUE_LIGHT = new Color("#2a5bff");
/** How brightly the roof lights light up what is round them, by day and at night. */
const FLASH_INTENSITY = { day: 6, night: 70 };
const FLASH_REACH_METERS = 28;
const STRAIGHT_UP = new Vector3(0, 1, 0);
const SIDEWAYS = new Vector3(1, 0, 0);

export interface Police {
  scenery: Group;
  /** Turns lamps and the flashing lights up for the night (1), or down for the day (0). */
  setNight(amount: number): void;
  /** How many stars the player has; at 0 the police give up and go. */
  setStars(stars: number): void;
  /** Moves the police on for one frame. `suspect` is null while not playing. */
  update(seconds: number, suspect: Suspect | null, time: number): void;
  /** The player's car hits the officers under it: fast, knocked down; slowly, pushed aside. */
  carSweep(east: number, north: number, heading: number, speed: number): CarSweep;
  /** Throws a punch along a line from the eye. Returns true if it landed on an officer. */
  punch(from: Vector3, direction: Vector3, reach: number): boolean;
  /** A stun bolt flew from one point to another, each [east, up, north]: true if it hit an officer. */
  boltHit(from: [number, number, number], to: [number, number, number]): boolean;
  /** The blade swung from the eye, facing a compass heading. Says how many officers it reached. */
  bladeSweep(east: number, north: number, eyeHeight: number, heading: number): number;
  /** Whether an officer still standing is on a line from the eye, within a distance. */
  isOfficerOnLine(from: Vector3, direction: Vector3, reach: number): boolean;
  takeReport(): PoliceReport;
  /** Sends every officer and police car away at once, as after the player is arrested. */
  clear(): void;
  /** How far the nearest police car with its siren on is from a spot, or Infinity. */
  nearestSirenMeters(east: number, north: number): number;
  /** Where the officers and police cars on the chase are, for the minimap. */
  positions(): { east: number; north: number }[];
}

/** A police car, nose pointing north: white, with black doors, and a light bar on the roof. */
function policeCarGeometries(): {
  body: BufferGeometry;
  darkParts: BufferGeometry;
  lamps: BufferGeometry;
  redBar: BufferGeometry;
  blueBar: BufferGeometry;
} {
  const car = carGeometries();
  return {
    body: car.body,
    darkParts: mergeGeometries([
      car.darkParts,
      new BoxGeometry(1.84, 0.4, 2.3).translate(0, 0.5, 0.15),
      new BoxGeometry(1.0, 0.1, 0.34).translate(0, 1.62, 0.25),
    ]),
    lamps: car.lamps,
    redBar: new BoxGeometry(0.44, 0.13, 0.3).translate(-0.3, 1.72, 0.25),
    blueBar: new BoxGeometry(0.44, 0.13, 0.3).translate(0.3, 1.72, 0.25),
  };
}

function instanced(
  geometry: BufferGeometry,
  material: MeshStandardMaterial | MeshBasicMaterial,
  count: number,
  castsShadow: boolean,
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.castShadow = castsShadow;
  // The police move all over the map, so the batch must never be skipped as out of view.
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * The police who come after a wanted player: officers on foot in dark blue uniforms and
 * caps, and black-and-white police cars with flashing roof lights that light up the street
 * at night. Only the nearest car's lights shine on things, which is enough to see it.
 */
export function createPolice(world: World): Police {
  const scenery = new Group();
  let draws = 0;
  const random = (): number => steadyRandom(41, (draws += 1));
  const carFinder = createRoadFinder(world.roads, ["major", "street"]);

  // Officers: dark blue shirt, darker trousers, a cap, a badge, and their own skin tone.
  const uniform = new MeshStandardMaterial({ color: "#1f2d4d", roughness: 0.75 });
  const trousers = new MeshStandardMaterial({ color: "#141a26", roughness: 0.8 });
  const cap = new MeshStandardMaterial({ color: "#0f1626", roughness: 0.6 });
  const badge = new MeshStandardMaterial({ color: "#d9a825", metalness: 0.8, roughness: 0.3 });
  const skin = new MeshStandardMaterial({ roughness: 0.8 });
  const officerParts = [
    instanced(
      new BoxGeometry(0.48, 0.64, 0.28).translate(0, 1.18, 0),
      uniform,
      MOST_OFFICERS,
      true,
    ),
    instanced(
      mergeGeometries([
        new BoxGeometry(0.17, 0.86, 0.2).translate(-0.11, 0.43, 0),
        new BoxGeometry(0.17, 0.86, 0.2).translate(0.11, 0.43, 0),
      ]),
      trousers,
      MOST_OFFICERS,
      true,
    ),
    instanced(new SphereGeometry(0.13, 10, 7).translate(0, 1.66, 0), skin, MOST_OFFICERS, true),
    instanced(
      mergeGeometries([
        new BoxGeometry(0.29, 0.1, 0.29).translate(0, 1.8, 0),
        new BoxGeometry(0.3, 0.025, 0.14).translate(0, 1.76, -0.19),
      ]),
      cap,
      MOST_OFFICERS,
      true,
    ),
    instanced(
      new BoxGeometry(0.08, 0.08, 0.02).translate(-0.12, 1.32, -0.15),
      badge,
      MOST_OFFICERS,
      false,
    ),
  ];
  const tone = new Color();
  for (let index = 0; index < MOST_OFFICERS; index += 1) {
    officerParts[2].setColorAt(index, tone.set(SKIN_TONES[index % SKIN_TONES.length]));
  }

  const carShape = policeCarGeometries();
  const lampMaterial = new MeshBasicMaterial({ vertexColors: true });
  const redMaterial = new MeshBasicMaterial({ color: RED_OFF });
  const blueMaterial = new MeshBasicMaterial({ color: BLUE_OFF });
  const carParts = {
    bodies: instanced(
      carShape.body,
      new MeshStandardMaterial({ color: "#f4f5f7", metalness: 0.5, roughness: 0.35 }),
      MOST_CARS,
      true,
    ),
    darks: instanced(
      carShape.darkParts,
      new MeshStandardMaterial({ color: "#15191d", metalness: 0.6, roughness: 0.3 }),
      MOST_CARS,
      true,
    ),
    lamps: instanced(carShape.lamps, lampMaterial, MOST_CARS, false),
    redBars: instanced(carShape.redBar, redMaterial, MOST_CARS, false),
    blueBars: instanced(carShape.blueBar, blueMaterial, MOST_CARS, false),
  };
  scenery.add(...officerParts, ...Object.values(carParts));
  // One light, switching between red and blue with the flashing, at the nearest police car.
  const flashLight = new PointLight(RED_LIGHT, 0, FLASH_REACH_METERS, 2);
  scenery.add(flashLight);
  let night = 0;
  // Police helicopters, each with the beam of its searchlight; one real light, for the nearest,
  // always there (dark when not needed), so switching it on does not stall every material.
  const heliModels = Array.from({ length: MOST_HELIS }, () => {
    const model = createHelicopterModel("police");
    model.group.visible = false;
    const beam = createSearchBeam();
    scenery.add(model.group, beam);
    return { model, beam };
  });
  const searchlight = new SpotLight("#fff4dc", 0, 0, SEARCHLIGHT.angle, 0.6, 2);
  scenery.add(searchlight, searchlight.target);
  const helis: (PoliceHeli | null)[] = Array.from({ length: MOST_HELIS }, () => null);
  const lamp = new Vector3();
  const aim = new Vector3();
  const beamUp = new Vector3(0, 1, 0);

  const officers: (Officer | null)[] = Array.from({ length: MOST_OFFICERS }, () => null);
  const cars: (PoliceCar | null)[] = Array.from({ length: MOST_CARS }, () => null);
  let stars = 0;
  let spawnPause = 0;
  let report: PoliceReport = { seesPlayer: false, arrested: false, rams: [], incidents: [] };
  let nearbyBuildings: Footprint[] = [];
  let buildingsAge = Infinity;
  const isBlocked: IsBlocked = (east, north) =>
    isInsideAnyFootprint(world.toLngLat({ east, north }), nearbyBuildings);
  let nav: {
    grid: NavGrid;
    centre: Suspect;
    measuredAt: Suspect | null;
    secondsSinceMeasured: number;
  } | null = null;
  const wayToPlayer = (east: number, north: number): number | null =>
    nav ? headingDownhill(nav.grid, east, north) : null;

  /** Keeps the grid of buildings round the player, and the ways to them, up to date. */
  function updateNav(suspect: Suspect, seconds: number): void {
    const isFar = (from: Suspect | null, meters: number): boolean =>
      !from || Math.hypot(from.east - suspect.east, from.north - suspect.north) > meters;
    if (!nav || isFar(nav.centre, NAV_REMAKE_BEYOND_METERS)) {
      const grid = createNavGrid(suspect.east, suspect.north, NAV_RADIUS_METERS, NAV_CELL_METERS);
      const centre = world.toLngLat({ east: suspect.east, north: suspect.north });
      for (const footprint of world.footprintsNear(centre, NAV_RADIUS_METERS)) {
        const southWest = world.toLocal({ lng: footprint.west, lat: footprint.south });
        const northEast = world.toLocal({ lng: footprint.east, lat: footprint.north });
        blockCells(
          grid,
          {
            west: southWest.east,
            south: southWest.north,
            east: northEast.east,
            north: northEast.north,
          },
          (east, north) => isPointInPolygon(world.toLngLat({ east, north }), footprint.rings),
        );
      }
      nav = { grid, centre: { ...suspect }, measuredAt: null, secondsSinceMeasured: 0 };
    }
    nav.secondsSinceMeasured += seconds;
    const isDue = nav.secondsSinceMeasured > NAV_REMEASURE_PAUSE_SECONDS || !nav.measuredAt;
    if (isDue && isFar(nav.measuredAt, NAV_REMEASURE_BEYOND_METERS)) {
      measureDistances(nav.grid, suspect.east, suspect.north);
      nav.measuredAt = { ...suspect };
      nav.secondsSinceMeasured = 0;
    }
  }

  const matrix = new Matrix4();
  const turn = new Quaternion();
  const tilt = new Quaternion();
  const spot = new Vector3();
  const one = new Vector3(1, 1, 1);
  const nowhere = new Matrix4().compose(new Vector3(0, -100, 0), new Quaternion(), new Vector3());
  const toOfficer = new Vector3();

  /** An officer on foot, at an open spot a short run from the player. */
  function spawnOfficer(suspect: Suspect): Officer | null {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const distance =
        OFFICER_SPAWN_METERS[0] + random() * (OFFICER_SPAWN_METERS[1] - OFFICER_SPAWN_METERS[0]);
      const east = suspect.east + Math.sin(angle) * distance;
      const north = suspect.north + Math.cos(angle) * distance;
      if (!isBlocked(east, north)) {
        return startOfficer(east, north, 0);
      }
    }
    return null;
  }

  function spawnCar(suspect: Suspect): PoliceCar | null {
    const mover = carFinder.spawn(
      suspect.east,
      suspect.north,
      CAR_SPAWN_METERS[0],
      CAR_SPAWN_METERS[1],
      10,
      () => 0,
      random,
    );
    if (!mover) {
      return null;
    }
    const pose = poseOf(mover, world.roads);
    const car = startPoliceCar(pose.east, pose.north, pose.heading);
    car.speed = 10;
    return car;
  }

  /** Puts officers who got out of a car beside it. */
  function letOut(car: PoliceCar, count: number): void {
    for (let officer = 0; officer < count; officer += 1) {
      const slot = officers.indexOf(null);
      if (slot < 0) {
        return;
      }
      const side = officer === 0 ? 1 : -1;
      const radians = ((car.heading + 90 * side) * Math.PI) / 180;
      officers[slot] = startOfficer(
        car.east + Math.sin(radians) * 1.6,
        car.north + Math.cos(radians) * 1.6,
        car.heading,
      );
    }
  }

  function drawOfficers(time: number): void {
    officers.forEach((officer, index) => {
      if (!officer) {
        for (const part of officerParts) {
          part.setMatrixAt(index, nowhere);
        }
        return;
      }
      turn.setFromAxisAngle(STRAIGHT_UP, (-officer.heading * Math.PI) / 180);
      let lift = 0;
      if (officer.state === "down") {
        // Falling over backwards, pivoting on the feet, until lying flat.
        turn.multiply(tilt.setFromAxisAngle(SIDEWAYS, (officer.fallen * Math.PI) / 2));
        lift = officer.fallen * 0.15;
      } else if (officer.state === "chasing") {
        lift = Math.abs(Math.sin(time * 0.022 + index)) * 0.1;
      }
      matrix.compose(spot.set(officer.east, lift, -officer.north), turn, one);
      for (const part of officerParts) {
        part.setMatrixAt(index, matrix);
      }
    });
    for (const part of officerParts) {
      part.instanceMatrix.needsUpdate = true;
    }
  }

  /** Places the police helicopters, turns their rotors, and points their searchlights. */
  function drawHelis(seconds: number, time: number, suspect: Suspect | null): void {
    let isLightUsed = false;
    helis.forEach((heli, index) => {
      const { model, beam } = heliModels[index];
      model.group.visible = heli !== null;
      beam.visible = false;
      if (!heli) {
        return;
      }
      // Banked into its circle, nose down when flying in or away.
      const roll = heli.state === "circling" ? -14 : 0;
      const pitch = heli.state === "circling" ? 4 : 10;
      placeHelicopter(
        model.group,
        heli.east,
        heli.altitude,
        -heli.north,
        heli.heading,
        pitch,
        roll,
      );
      model.spinRotors(1, seconds);
      model.blink(time / 1000);
      if (!suspect || heli.state === "leaving") {
        return;
      }
      lamp.set(heli.east, heli.altitude + 0.5, -heli.north);
      aim.set(suspect.east, suspect.altitude ?? 0, -suspect.north);
      const toTarget = aim.clone().sub(lamp);
      const length = toTarget.length();
      if (length > 400) {
        return;
      }
      beam.visible = true;
      beam.position.copy(lamp);
      beam.quaternion.setFromUnitVectors(beamUp, toTarget.divideScalar(length));
      const spread = Math.tan(SEARCHLIGHT.angle) * length;
      beam.scale.set(spread, length, spread);
      (beam.material as MeshBasicMaterial).opacity =
        BEAM_OPACITY.day + (BEAM_OPACITY.night - BEAM_OPACITY.day) * night;
      if (!isLightUsed) {
        isLightUsed = true;
        searchlight.position.copy(lamp);
        searchlight.target.position.copy(aim);
        searchlight.intensity = SEARCHLIGHT.day + (SEARCHLIGHT.night - SEARCHLIGHT.day) * night;
      }
    });
    if (!isLightUsed) {
      searchlight.intensity = 0;
    }
  }

  function drawCars(time: number, suspect: Suspect | null): void {
    const isRedOn = Math.floor(time / FLASH_MS) % 4 < 2;
    redMaterial.color.copy(isRedOn ? RED_ON : RED_OFF);
    blueMaterial.color.copy(isRedOn ? BLUE_OFF : BLUE_ON);
    let nearest: PoliceCar | null = null;
    let nearestMeters = Infinity;
    // A loop rather than forEach, so the type checker sees `nearest` change.
    for (const [index, car] of cars.entries()) {
      if (!car) {
        for (const part of Object.values(carParts)) {
          part.setMatrixAt(index, nowhere);
        }
        continue;
      }
      turn.setFromAxisAngle(STRAIGHT_UP, (-car.heading * Math.PI) / 180);
      matrix.compose(spot.set(car.east, 0, -car.north), turn, one);
      carParts.bodies.setMatrixAt(index, matrix);
      carParts.darks.setMatrixAt(index, matrix);
      carParts.lamps.setMatrixAt(index, matrix);
      // Driving off, the roof lights are switched off.
      const isFlashing = car.state !== "leaving";
      carParts.redBars.setMatrixAt(index, isFlashing ? matrix : nowhere);
      carParts.blueBars.setMatrixAt(index, isFlashing ? matrix : nowhere);
      const meters = suspect ? Math.hypot(car.east - suspect.east, car.north - suspect.north) : 0;
      if (isFlashing && meters < nearestMeters) {
        nearest = car;
        nearestMeters = meters;
      }
    }
    for (const part of Object.values(carParts)) {
      part.instanceMatrix.needsUpdate = true;
    }
    if (nearest) {
      flashLight.position.set(nearest.east, 2, -nearest.north);
      flashLight.color.copy(isRedOn ? RED_LIGHT : BLUE_LIGHT);
      flashLight.intensity =
        FLASH_INTENSITY.day + (FLASH_INTENSITY.night - FLASH_INTENSITY.day) * night;
    } else {
      flashLight.intensity = 0;
    }
  }

  /** The nearest standing officer on a line from the eye, within a distance, or -1. */
  function officerOnLine(from: Vector3, direction: Vector3, reach: number): number {
    let nearest = -1;
    let nearestAlong = reach;
    officers.forEach((officer, index) => {
      if (!officer || officer.state === "down") {
        return;
      }
      // From the eye to the officer's chest, in scene terms: north is minus z.
      toOfficer.set(officer.east - from.x, 1.2 - from.y, -officer.north - from.z);
      const along = toOfficer.dot(direction);
      if (along <= 0 || along >= nearestAlong) {
        return;
      }
      if (toOfficer.addScaledVector(direction, -along).length() < AIM_RADIUS_METERS) {
        nearest = index;
        nearestAlong = along;
      }
    });
    return nearest;
  }

  return {
    scenery,
    setNight(amount) {
      night = amount;
      lampMaterial.color.setScalar(0.12 + 0.88 * amount);
    },
    setStars(next) {
      stars = next;
    },
    update(seconds, suspect, time) {
      const chased = suspect && stars > 0 ? suspect : null;
      buildingsAge += seconds;
      if (suspect && buildingsAge > BUILDINGS_REFRESH_SECONDS) {
        buildingsAge = 0;
        nearbyBuildings = world.footprintsNear(
          world.toLngLat({ east: suspect.east, north: suspect.north }),
          BUILDINGS_REACH_METERS,
        );
      }
      if (chased) {
        updateNav(chased, seconds);
      }
      const centre = suspect ?? { east: 0, north: 0 };
      const isGone = (thing: { east: number; north: number }, isLeaving: boolean): boolean =>
        Math.hypot(thing.east - centre.east, thing.north - centre.north) >
        (isLeaving ? FORGET_LEAVING_BEYOND_METERS : FORGET_BEYOND_METERS);
      const isGoneFar = (thing: { east: number; north: number }): boolean =>
        Math.hypot(thing.east - centre.east, thing.north - centre.north) >
        HELI_FORGET_BEYOND_METERS;

      officers.forEach((officer, index) => {
        if (!officer) {
          return;
        }
        if (stepOfficer(officer, seconds, chased, isBlocked, wayToPlayer)) {
          report.arrested = true;
        }
        if (isGone(officer, officer.state !== "chasing")) {
          officers[index] = null;
        }
      });
      cars.forEach((car, index) => {
        if (!car) {
          return;
        }
        const result = stepPoliceCar(
          car,
          seconds,
          chased,
          stars >= RAMMING_STARS,
          isBlocked,
          wayToPlayer,
        );
        letOut(car, result.officersOut);
        if (result.ram > 0) {
          report.rams.push(result.ram);
        }
        if (isGone(car, car.state === "leaving")) {
          cars[index] = null;
        }
      });

      helis.forEach((heli, index) => {
        if (!heli) {
          return;
        }
        stepPoliceHeli(heli, seconds, chased);
        if (heli.state === "leaving" && isGoneFar(heli)) {
          helis[index] = null;
        }
      });
      // Helicopters join at four stars, from a random side.
      const helisWanted = chased ? policeFor(stars).helicopters : 0;
      const helisUp = helis.filter((heli) => heli && heli.state !== "leaving").length;
      if (chased && helisUp < helisWanted && helis.includes(null)) {
        helis[helis.indexOf(null)] = startPoliceHeli(chased, Math.random() * Math.PI * 2);
      } else if (helisUp > helisWanted) {
        const extra = helis.find((heli) => heli && heli.state !== "leaving");
        if (extra) {
          extra.state = "leaving";
        }
      }
      // More police join until there are as many as the wanted level calls for.
      spawnPause = Math.max(0, spawnPause - seconds);
      if (chased && spawnPause === 0) {
        const wanted = policeFor(stars);
        const chasing = officers.filter((officer) => officer?.state === "chasing").length;
        const carsOut = cars.filter((car) => car && car.state !== "leaving").length;
        if (chasing < wanted.officers && officers.includes(null)) {
          officers[officers.indexOf(null)] = spawnOfficer(chased);
          spawnPause = SPAWN_PAUSE_SECONDS;
        } else if (carsOut < wanted.cars && cars.includes(null)) {
          cars[cars.indexOf(null)] = spawnCar(chased);
          spawnPause = SPAWN_PAUSE_SECONDS;
        }
      }
      if (chased) {
        report.seesPlayer ||= canPoliceSee(
          officers.filter((officer): officer is Officer => officer !== null),
          cars.filter((car): car is PoliceCar => car !== null),
          chased,
          helis.filter((heli): heli is PoliceHeli => heli !== null),
        );
      }
      drawOfficers(time);
      drawCars(time, suspect);
      drawHelis(seconds, time, chased);
    },
    punch(from, direction, reach) {
      const index = officerOnLine(from, direction, reach);
      const officer = officers[index];
      if (!officer) {
        return false;
      }
      report.incidents.push(punchOfficer(officer, from.x, -from.z));
      return true;
    },
    isOfficerOnLine: (from, direction, reach) => officerOnLine(from, direction, reach) >= 0,
    boltHit(from, to) {
      const officer = officers.find(
        (candidate) =>
          candidate !== null &&
          candidate.state !== "down" &&
          distanceFromPath(from, to, candidate.east, CHEST_HEIGHT_METERS, candidate.north) <
            PERSON_RADIUS_METERS,
      );
      if (!officer) {
        return false;
      }
      report.incidents.push(punchOfficer(officer, from[0], from[2], WEAPON_PUNCHES));
      return true;
    },
    bladeSweep(east, north, eyeHeight, heading) {
      const facing = (heading * Math.PI) / 180;
      let reached = 0;
      for (const officer of officers) {
        const isReached =
          officer !== null &&
          officer.state !== "down" &&
          isInBladeArc(
            officer.east - east,
            officer.north - north,
            CHEST_HEIGHT_METERS - eyeHeight,
            Math.sin(facing),
            Math.cos(facing),
            BLADE_REACH_METERS,
          );
        if (officer && isReached) {
          report.incidents.push(punchOfficer(officer, east, north, WEAPON_PUNCHES));
          reached += 1;
        }
      }
      return reached;
    },
    carSweep(east, north, heading, speed) {
      const sweep = { knocked: 0, pushed: 0 };
      for (const officer of officers) {
        const isUnder =
          officer !== null &&
          officer.state !== "down" &&
          officer.staggerFor === 0 &&
          isUnderCar(
            east,
            north,
            heading,
            officer.east,
            officer.north,
            CAR_REACH.halfLength,
            CAR_REACH.halfWidth,
          );
        if (!officer || !isUnder) {
          continue;
        }
        const incident = hitOfficerWithCar(officer, heading, speed);
        if (incident) {
          report.incidents.push(incident);
          sweep.knocked += 1;
        } else if (officer.staggerFor > 0) {
          sweep.pushed += 1;
        }
      }
      return sweep;
    },
    takeReport() {
      const taken = report;
      report = { seesPlayer: false, arrested: false, rams: [], incidents: [] };
      return taken;
    },
    clear() {
      officers.fill(null);
      cars.fill(null);
      helis.fill(null);
      spawnPause = 0;
      report = { seesPlayer: false, arrested: false, rams: [], incidents: [] };
    },
    nearestSirenMeters(east, north) {
      return cars.reduce(
        (nearest, car) =>
          car && car.state === "chasing"
            ? Math.min(nearest, Math.hypot(car.east - east, car.north - north))
            : nearest,
        Infinity,
      );
    },
    positions() {
      const spots: { east: number; north: number }[] = [];
      for (const officer of officers) {
        if (officer?.state === "chasing") {
          spots.push({ east: officer.east, north: officer.north });
        }
      }
      for (const car of cars) {
        if (car && car.state !== "leaving") {
          spots.push({ east: car.east, north: car.north });
        }
      }
      for (const heli of helis) {
        if (heli && heli.state !== "leaving") {
          spots.push({ east: heli.east, north: heli.north });
        }
      }
      return spots;
    },
  };
}
