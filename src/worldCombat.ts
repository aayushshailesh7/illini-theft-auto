import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import {
  droneHitAlong,
  dronesInBladeReach,
  RESPAWN_SECONDS,
  stepBolt,
  stepDrone,
  type Bolt,
  type Drone,
  type Item,
} from "./combat";
import { steadyRandom } from "./worldTrees";

const DRONES = 6;
const MOST_BOLTS = 24;
const SPARKS = 240;
const SPARKS_PER_HIT = 60;
const SPARKS_PER_STUN = 18;
const SPARK_LIFE_SECONDS = 1.1;
/** How long a downed drone takes to fall out of the sky before it disappears. */
const FALL_SECONDS = 1.4;
const SWING_SECONDS = 0.28;
const RECOIL_SECONDS = 0.12;
/** A jab: out to the middle of the view and back. */
const PUNCH_SECONDS = 0.26;
/** Colours brighter than white glow: the blaster's bolts, the blade, and drones' eyes. */
const BOLT_COLOR = new Color(0.6, 3.2, 4);
const BLADE_COLOR = new Color(0.45, 2.2, 0.8);
const EYE_COLOR = new Color(4, 0.3, 0.3);
const STRAIGHT_UP = new Vector3(0, 1, 0);
/** A drone that swoops this close to the player zaps them, then waits a moment to zap again. */
const ZAP_REACH_METERS = 3.4;
const ZAP_PAUSE_SECONDS = 1.6;

/** The people the gear can be used on, besides drones: the crowd and the police. */
export interface CombatTargets {
  /** The blaster was fired from a spot, for those who hear it. */
  fired(east: number, north: number): void;
  /** A stun bolt flew from one point to another, each [east, up, north]: true if it hit someone. */
  boltHit(from: [number, number, number], to: [number, number, number]): boolean;
  /** The blade swung from the eye, facing a compass heading. */
  bladeSweep(east: number, north: number, eyeHeight: number, heading: number): void;
}

export interface Combat {
  /** The drones, bolts and sparks, which live in the world. */
  scenery: Group;
  /** The item in the player's hands, which is fixed in front of the camera. */
  heldItem: Group;
  /** Shows an item in the player's hands, or nothing, for a view this many times wider than tall. */
  hold(item: Item | null, aspect?: number): void;
  /**
   * Uses the item in hand: fires a bolt from the eye along the way the camera looks, swings
   * the blade, or throws a jab with empty hands. `heading` is in compass degrees.
   */
  use(eye: Vector3, looking: Vector3, heading: number): void;
  /** Moves drones, bolts and sparks on for one frame, around the player. */
  update(seconds: number, east: number, north: number, time: number): void;
  /** How many drones the player has knocked out of the sky. */
  dronesDown(): number;
  /** Where the player's eyes are while on foot, for drones to zap; null in a car or off play. */
  setPlayerOnFoot(eye: Vector3 | null): void;
  /** How many zaps have landed on the player since this was last asked. */
  takeHits(): number;
}

function createDroneModel(): Group {
  const drone = new Group();
  const shell = new MeshStandardMaterial({ color: "#2b2f36", metalness: 0.7, roughness: 0.35 });
  const body = new Mesh(new BoxGeometry(0.9, 0.3, 0.9), shell);
  const eye = new Mesh(
    new SphereGeometry(0.14, 12, 8),
    new MeshBasicMaterial({ color: EYE_COLOR }),
  );
  eye.position.set(0, -0.08, -0.46);
  drone.add(body, eye);
  for (const [east, south] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const arm = new Mesh(new BoxGeometry(0.08, 0.06, 0.8), shell);
    arm.position.set(east * 0.45, 0.05, south * 0.45);
    arm.rotation.y = (east * south * Math.PI) / 4;
    const rotor = new Mesh(
      new CylinderGeometry(0.32, 0.32, 0.02, 16),
      new MeshStandardMaterial({ color: "#9aa3ad", transparent: true, opacity: 0.45 }),
    );
    rotor.position.set(east * 0.7, 0.14, south * 0.7);
    rotor.name = "rotor";
    drone.add(arm, rotor);
  }
  for (const part of drone.children) {
    part.castShadow = true;
  }
  return drone;
}

function createBlaster(): Group {
  const blaster = new Group();
  const metal = new MeshStandardMaterial({ color: "#59616d", metalness: 0.4, roughness: 0.5 });
  const body = new Mesh(new BoxGeometry(0.09, 0.11, 0.34), metal);
  const barrel = new Mesh(new CylinderGeometry(0.022, 0.026, 0.22, 12).rotateX(Math.PI / 2), metal);
  barrel.position.set(0, 0.02, -0.26);
  const grip = new Mesh(new BoxGeometry(0.07, 0.16, 0.08), metal);
  grip.position.set(0, -0.11, 0.08);
  grip.rotation.x = -0.25;
  const strip = new Mesh(
    new BoxGeometry(0.095, 0.015, 0.22),
    new MeshBasicMaterial({ color: BOLT_COLOR }),
  );
  strip.position.set(0, 0.035, -0.02);
  blaster.add(body, barrel, grip, strip);
  return blaster;
}

/** A fist in a jacket sleeve, seen only while it jabs. */
function createFist(): Group {
  const fist = new Group();
  const knuckles = new Mesh(
    new BoxGeometry(0.1, 0.085, 0.11),
    new MeshStandardMaterial({ color: "#c99a74", roughness: 0.7 }),
  );
  const sleeve = new Mesh(
    new CylinderGeometry(0.06, 0.07, 0.5, 12).rotateX(Math.PI / 2).translate(0, -0.01, 0.3),
    new MeshStandardMaterial({ color: "#2f3a4a", roughness: 0.85 }),
  );
  fist.add(knuckles, sleeve);
  return fist;
}

/** The blade's glowing part runs from just above the hilt to its tip, in the blade's own space. */
const BLADE_GLOW = { from: 0.14, to: 0.92 };

/**
 * The soft glow round the blade: a rounded tube that is brightest where it faces the eye and
 * fades to nothing at its edges, so it has no outline. (A plain see-through tube showed as a
 * flat green slab with hard edges.)
 */
function createBladeHalo(length: number): Mesh {
  return new Mesh(
    new CapsuleGeometry(0.075, length, 6, 20),
    new ShaderMaterial({
      uniforms: { glowColor: { value: new Color("#6dff9a") }, strength: { value: 0.5 } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vToEye;
        void main() {
          vec4 inView = modelViewMatrix * vec4( position, 1.0 );
          vNormal = normalMatrix * normal;
          vToEye = -inView.xyz;
          gl_Position = projectionMatrix * inView;
        }`,
      fragmentShader: `
        uniform vec3 glowColor;
        uniform float strength;
        varying vec3 vNormal;
        varying vec3 vToEye;
        void main() {
          float facing = clamp( dot( normalize( vNormal ), normalize( vToEye ) ), 0.0, 1.0 );
          gl_FragColor = vec4( glowColor * strength * pow( facing, 3.0 ), 1.0 );
        }`,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
}

/**
 * The energy blade. Its glow is faked: a core brighter than white, which the night's bloom
 * spreads, inside a soft halo. It carries no real light: a light that comes and goes with
 * the blade makes three.js build every shader in the scene again, which froze the game for
 * seconds each time the blade was picked up.
 */
function createBlade(): Group {
  const blade = new Group();
  // Brushed rather than mirror-bright, and faintly lit green by the blade above it: with no
  // real light on it, a mirror-bright hilt had nothing to reflect and showed black.
  const hilt = new Mesh(
    new CylinderGeometry(0.03, 0.034, 0.26, 12),
    new MeshStandardMaterial({
      color: "#c7ccd2",
      metalness: 0.45,
      roughness: 0.5,
      emissive: "#1f6b3a",
      emissiveIntensity: 0.35,
    }),
  );
  const length = BLADE_GLOW.to - BLADE_GLOW.from;
  const middle = (BLADE_GLOW.from + BLADE_GLOW.to) / 2;
  const glow = new Mesh(
    new CapsuleGeometry(0.018, length - 0.036, 4, 12),
    new MeshBasicMaterial({ color: BLADE_COLOR }),
  );
  glow.position.y = middle;
  const halo = createBladeHalo(length);
  halo.position.y = middle;
  blade.add(hilt, glow, halo);
  return blade;
}

/** How many past positions of the blade its trail is drawn through. */
const TRAIL_STEPS = 8;

/**
 * The streak the blade leaves through the air as it swings: one ribbon, made once, whose
 * corners are moved to where the blade has just been. Nothing is made or thrown away per swing.
 */
function createBladeTrail(): {
  mesh: Mesh;
  /** Forgets where the blade has been, at the start of a swing. */
  reset(): void;
  /** Adds where the blade's glow now starts and ends, and fades the streak by `strength`. */
  follow(from: Vector3, to: Vector3, strength: number): void;
} {
  const corners = new Float32Array(TRAIL_STEPS * 2 * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(corners, 3));
  const indices: number[] = [];
  for (let step = 0; step + 1 < TRAIL_STEPS; step += 1) {
    const corner = step * 2;
    indices.push(corner, corner + 1, corner + 2, corner + 1, corner + 3, corner + 2);
  }
  geometry.setIndex(indices);
  const material = new MeshBasicMaterial({
    color: "#6dff9a",
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  const mesh = new Mesh(geometry, material);
  // Its corners move every frame, so its bounds are never right: it is always drawn.
  mesh.frustumCulled = false;
  mesh.visible = false;
  let steps = 0;
  return {
    mesh,
    reset() {
      steps = 0;
      mesh.visible = false;
    },
    follow(from, to, strength) {
      // Older positions move down the ribbon; the newest goes at its head.
      corners.copyWithin(6, 0, (TRAIL_STEPS - 1) * 6);
      from.toArray(corners, 0);
      to.toArray(corners, 3);
      steps = Math.min(TRAIL_STEPS, steps + 1);
      // Until the ribbon is full, the rest of it is folded onto its last real position.
      for (let step = steps; step < TRAIL_STEPS; step += 1) {
        corners.copyWithin(step * 6, (steps - 1) * 6, steps * 6);
      }
      geometry.getAttribute("position").needsUpdate = true;
      material.opacity = 0.4 * strength;
      mesh.visible = steps > 1 && strength > 0.01;
    },
  };
}

/**
 * Hostile security drones circling the player, the blaster's bolts and the sparks when a
 * drone is hit, and the item in the player's hands.
 */
export function createCombat(targets: CombatTargets): Combat {
  const scenery = new Group();
  const heldItem = new Group();
  // Low and to the right of the view, as held items are shown in first-person games, and
  // beyond the nearest distance the camera draws. How far right depends on the screen's shape.
  heldItem.position.set(0.3, -0.34, -0.95);
  const blaster = createBlaster();
  const blade = createBlade();
  blade.rotation.set(-1.0, 0, -0.45);
  const fist = createFist();
  fist.visible = false;
  const trail = createBladeTrail();
  heldItem.add(blaster, blade, fist, trail.mesh);
  const bladeFrom = new Vector3();
  const bladeTo = new Vector3();
  let held: Item | null = null;
  let swingLeft = 0;
  let punchLeft = 0;
  let recoilLeft = 0;
  let downed = 0;
  let hits = 0;
  let playerEye: Vector3 | null = null;
  const zapPause: number[] = [];
  let draws = 0;
  const random = (): number => steadyRandom(23, (draws += 1));

  const drones: Drone[] = [];
  const droneModels: Group[] = [];
  const fallingFor: number[] = [];
  for (let index = 0; index < DRONES; index += 1) {
    drones.push({
      east: 0,
      north: 0,
      height: 10,
      angle: random() * Math.PI * 2,
      radius: 14 + random() * 26,
      downFor: 0,
    });
    const model = createDroneModel();
    droneModels.push(model);
    fallingFor.push(0);
    zapPause.push(0);
    scenery.add(model);
  }
  let isPlaced = false;

  const bolts: Bolt[] = [];
  const boltGeometry = new CapsuleGeometry(0.05, 1.4, 4, 8);
  const boltMaterial = new MeshBasicMaterial({ color: BOLT_COLOR });
  const boltModels = Array.from({ length: MOST_BOLTS }, () => {
    const model = new Mesh(boltGeometry, boltMaterial);
    model.visible = false;
    scenery.add(model);
    return model;
  });

  // Sparks: a pool of glowing points, each flying out and falling for a moment.
  const sparkPositions = new Float32Array(SPARKS * 3);
  const sparkVelocities = new Float32Array(SPARKS * 3);
  const sparkLife = new Float32Array(SPARKS);
  const sparkGeometry = new BufferGeometry();
  sparkGeometry.setAttribute("position", new Float32BufferAttribute(sparkPositions, 3));
  const sparks = new Points(
    sparkGeometry,
    new PointsMaterial({
      color: "#ffb347",
      size: 0.22,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  sparks.frustumCulled = false;
  scenery.add(sparks);
  let nextSpark = 0;

  function knockDown(index: number): void {
    const drone = drones[index];
    drone.downFor = RESPAWN_SECONDS;
    fallingFor[index] = FALL_SECONDS;
    downed += 1;
    burstSparks(drone.east, drone.height, drone.north, SPARKS_PER_HIT);
  }

  /** Sends sparks flying from a spot, reusing the oldest sparks in the pool. */
  function burstSparks(east: number, height: number, north: number, count: number): void {
    for (let spark = 0; spark < count; spark += 1) {
      const at = nextSpark * 3;
      sparkPositions[at] = east;
      sparkPositions[at + 1] = height;
      sparkPositions[at + 2] = -north;
      sparkVelocities[at] = (random() - 0.5) * 12;
      sparkVelocities[at + 1] = random() * 8;
      sparkVelocities[at + 2] = (random() - 0.5) * 12;
      sparkLife[nextSpark] = SPARK_LIFE_SECONDS * (0.5 + random() * 0.5);
      nextSpark = (nextSpark + 1) % SPARKS;
    }
  }

  const turn = new Quaternion();
  const direction = new Vector3();

  return {
    scenery,
    heldItem,

    hold(item, aspect = 1.6) {
      held = item;
      // Far enough right to be clear of the middle of the view, near enough to stay on screen.
      heldItem.position.x = Math.min(0.34, Math.max(0.12, aspect * 0.2));
      blaster.visible = item === "blaster";
      blade.visible = item === "blade";
    },

    use(eye, looking, heading) {
      if (held === "blaster") {
        recoilLeft = RECOIL_SECONDS;
        if (bolts.length < MOST_BOLTS) {
          // Scene x is east and z is south, so north is minus z.
          bolts.push({
            east: eye.x + looking.x * 0.8,
            north: -(eye.z + looking.z * 0.8),
            height: eye.y + looking.y * 0.8 - 0.15,
            direction: [looking.x, looking.y, -looking.z],
            flown: 0,
          });
          targets.fired(eye.x, -eye.z);
        }
      } else if (held === "hands" && punchLeft <= 0) {
        punchLeft = PUNCH_SECONDS;
      } else if (held === "blade" && swingLeft <= 0) {
        swingLeft = SWING_SECONDS;
        trail.reset();
        for (const index of dronesInBladeReach(eye.x, -eye.z, eye.y, heading, drones)) {
          knockDown(index);
        }
        targets.bladeSweep(eye.x, -eye.z, eye.y, heading);
      }
    },

    update(seconds, east, north, time) {
      if (!isPlaced) {
        // Drones first appear round wherever the player is.
        for (const drone of drones) {
          drone.east = east + Math.cos(drone.angle) * drone.radius;
          drone.north = north + Math.sin(drone.angle) * drone.radius;
        }
        isPlaced = true;
      }
      drones.forEach((drone, index) => {
        const wasDown = drone.downFor > 0;
        stepDrone(drone, seconds, east, north, time);
        const model = droneModels[index];
        if (wasDown && drone.downFor === 0) {
          // A new drone arrives from far off.
          drone.east = east + Math.cos(drone.angle) * 120;
          drone.north = north + Math.sin(drone.angle) * 120;
        }
        if (fallingFor[index] > 0) {
          fallingFor[index] = Math.max(0, fallingFor[index] - seconds);
          model.position.y -= 9 * seconds;
          model.rotation.z += 6 * seconds;
          model.visible = fallingFor[index] > 0;
          return;
        }
        model.visible = drone.downFor === 0;
        model.rotation.z = 0;
        zapPause[index] = Math.max(0, zapPause[index] - seconds);
        const isClose =
          playerEye !== null &&
          drone.downFor === 0 &&
          Math.hypot(
            drone.east - playerEye.x,
            drone.height - playerEye.y,
            drone.north + playerEye.z,
          ) < ZAP_REACH_METERS;
        if (isClose && zapPause[index] === 0) {
          hits += 1;
          zapPause[index] = ZAP_PAUSE_SECONDS;
        }
        model.position.set(drone.east, drone.height, -drone.north);
        // Face the player.
        model.rotation.y = Math.atan2(drone.east - east, -(drone.north - north)) + Math.PI;
        for (const part of model.children) {
          if (part.name === "rotor") {
            part.rotation.y += 40 * seconds;
          }
        }
      });

      for (let index = bolts.length - 1; index >= 0; index -= 1) {
        const bolt = bolts[index];
        const from: [number, number, number] = [bolt.east, bolt.height, bolt.north];
        const isFlying = stepBolt(bolt, seconds);
        const hit = droneHitAlong(from, [bolt.east, bolt.height, bolt.north], drones);
        if (hit >= 0) {
          knockDown(hit);
        }
        const hitPerson = hit < 0 && targets.boltHit(from, [bolt.east, bolt.height, bolt.north]);
        if (hitPerson) {
          burstSparks(bolt.east, bolt.height, bolt.north, SPARKS_PER_STUN);
        }
        if (!isFlying || hit >= 0 || hitPerson) {
          bolts.splice(index, 1);
        }
      }
      boltModels.forEach((model, index) => {
        const bolt = bolts[index];
        model.visible = bolt !== undefined;
        if (bolt) {
          model.position.set(bolt.east, bolt.height, -bolt.north);
          direction.set(bolt.direction[0], bolt.direction[1], -bolt.direction[2]);
          model.quaternion.copy(turn.setFromUnitVectors(STRAIGHT_UP, direction));
        }
      });

      for (let spark = 0; spark < SPARKS; spark += 1) {
        if (sparkLife[spark] <= 0) {
          sparkPositions[spark * 3 + 1] = -100;
          continue;
        }
        sparkLife[spark] -= seconds;
        sparkVelocities[spark * 3 + 1] -= 14 * seconds;
        for (let axis = 0; axis < 3; axis += 1) {
          sparkPositions[spark * 3 + axis] += sparkVelocities[spark * 3 + axis] * seconds;
        }
      }
      sparkGeometry.getAttribute("position").needsUpdate = true;

      // The blade sweeps across the view; the blaster kicks back.
      swingLeft = Math.max(0, swingLeft - seconds);
      const swing = swingLeft > 0 ? Math.sin((1 - swingLeft / SWING_SECONDS) * Math.PI) : 0;
      blade.rotation.set(-1.0 - swing * 0.5, swing * 1.6, -0.45 - swing * 0.8);
      if (swingLeft > 0 && held === "blade") {
        // Where the glow now is, in the held item's own space, which the trail is drawn in.
        blade.updateMatrix();
        bladeFrom.set(0, BLADE_GLOW.from, 0).applyMatrix4(blade.matrix);
        bladeTo.set(0, BLADE_GLOW.to, 0).applyMatrix4(blade.matrix);
        trail.follow(bladeFrom, bladeTo, swing);
      } else if (trail.mesh.visible) {
        trail.reset();
      }
      recoilLeft = Math.max(0, recoilLeft - seconds);
      blaster.position.z = (recoilLeft / RECOIL_SECONDS) * 0.07;
      blaster.rotation.x = (recoilLeft / RECOIL_SECONDS) * 0.2;
      // The fist comes up from low right to the middle of the view, then pulls back.
      punchLeft = Math.max(0, punchLeft - seconds);
      const reach = punchLeft > 0 ? Math.sin((1 - punchLeft / PUNCH_SECONDS) * Math.PI) : 0;
      fist.visible = punchLeft > 0;
      fist.position.set(
        (0.04 - heldItem.position.x) * reach,
        -0.08 + 0.3 * reach,
        0.35 - 0.6 * reach,
      );
      fist.rotation.set(0.2 - 0.2 * reach, 0.3 * reach, -0.3 * reach);
    },

    dronesDown: () => downed,

    setPlayerOnFoot(eye) {
      playerEye = eye ? eye.clone() : null;
    },

    takeHits() {
      const landed = hits;
      hits = 0;
      return landed;
    },
  };
}
