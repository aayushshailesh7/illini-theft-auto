import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Object3D,
} from "three";

/** The main rotor's reach, in metres. */
export const ROTOR_RADIUS_METERS = 5.1;
/** The rotor turns this fast at flying speed, in turns a second (much slower than real, so it reads). */
const ROTOR_TURNS_PER_SECOND = 6.5;
const TAIL_ROTOR_TURNS_PER_SECOND = 24;
/** Rotor wash kicks things up below this height. */
export const WASH_REACH_METERS = 24;
const WASH_PARTICLES = 700;
const WASH_LIFE_SECONDS = 1.7;
const WASH_PER_SECOND = 520;

/** How a helicopter is painted: the player's own, or the police's. */
export type Livery = "player" | "police";

const LIVERIES: Record<Livery, { body: string; lower: string; trim: string }> = {
  player: { body: "#ff5f05", lower: "#13294b", trim: "#13294b" },
  police: { body: "#14161a", lower: "#f2f2f0", trim: "#14161a" },
};

export interface HelicopterModel {
  group: Group;
  /**
   * Turns the rotors for a frame: `spin` is from 0 (still) to 1 (flying speed). The blades
   * blur into a disc as they speed up.
   */
  spinRotors(spin: number, seconds: number): void;
  /** Blinks the red beacon on top, at a moment in seconds. */
  blink(seconds: number): void;
}

/** A soft dark ring, for the blur of the turning blades. */
function blurTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    const blur = context.createRadialGradient(64, 64, 6, 64, 64, 64);
    blur.addColorStop(0, "rgba(30, 30, 34, 0.0)");
    blur.addColorStop(0.15, "rgba(30, 30, 34, 0.55)");
    blur.addColorStop(0.9, "rgba(30, 30, 34, 0.35)");
    blur.addColorStop(0.97, "rgba(30, 30, 34, 0.6)");
    blur.addColorStop(1, "rgba(30, 30, 34, 0)");
    context.fillStyle = blur;
    context.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}

/**
 * A light helicopter, nose to the north (-z), skids at y = 0 (painted `bodyColor` if given): a rounded cabin with a tinted
 * windscreen, the engine on top, a tail boom with a fin and a tail rotor, skids, and a
 * four-bladed main rotor that blurs into a disc as it speeds up.
 */
export function createHelicopterModel(livery: Livery, bodyColor?: string): HelicopterModel {
  const colors = { ...LIVERIES[livery], ...(bodyColor ? { body: bodyColor } : {}) };
  const group = new Group();
  const paint = new MeshStandardMaterial({ color: colors.body, metalness: 0.35, roughness: 0.35 });
  const lower = new MeshStandardMaterial({ color: colors.lower, metalness: 0.3, roughness: 0.4 });
  const trim = new MeshStandardMaterial({ color: colors.trim, metalness: 0.4, roughness: 0.45 });
  const glass = new MeshStandardMaterial({
    color: "#1c2733",
    metalness: 0.9,
    roughness: 0.05,
  });
  const metal = new MeshStandardMaterial({ color: "#6f757b", metalness: 0.8, roughness: 0.35 });
  const add = (
    geometry: BufferGeometry,
    material: MeshStandardMaterial | MeshBasicMaterial,
  ): Mesh => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  // The cabin: a stretched sphere, darker underneath, with the windscreen bulging at the front.
  add(new SphereGeometry(1, 24, 16).scale(0.78, 0.8, 1.65).translate(0, 1.35, 0.15), paint);
  add(
    new SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45)
      .scale(0.8, 0.82, 1.67)
      .translate(0, 1.35, 0.15),
    lower,
  );
  add(new SphereGeometry(1, 20, 14).scale(0.66, 0.58, 0.95).translate(0, 1.5, -0.7), glass);
  add(new BoxGeometry(0.7, 0.42, 1.5).translate(0, 2.05, 0.45), trim);
  // The tail: a tapering boom, a fin, a little wing, and the tail rotor on the left side.
  add(new CylinderGeometry(0.12, 0.26, 4.6, 12).rotateX(Math.PI / 2).translate(0, 1.5, 3.45), trim);
  add(new BoxGeometry(0.08, 1.15, 0.65).translate(0, 1.95, 5.6), paint);
  add(new BoxGeometry(1.5, 0.05, 0.36).translate(0, 1.5, 5.0), paint);
  // Skids and the struts that hold them.
  for (const side of [-0.78, 0.78]) {
    add(
      new CylinderGeometry(0.05, 0.05, 3.1, 8).rotateX(Math.PI / 2).translate(side, 0.06, 0.1),
      metal,
    );
    for (const along of [-0.8, 0.9]) {
      add(
        new CylinderGeometry(0.04, 0.04, 0.9, 6)
          .rotateZ(side * 0.35)
          .translate(side * 0.8, 0.45, along),
        metal,
      );
    }
  }
  // The main rotor: mast, hub and four blades, and the blur they make turning fast.
  add(new CylinderGeometry(0.08, 0.1, 0.4, 10).translate(0, 2.45, 0.35), metal);
  const rotor = new Group();
  rotor.position.set(0, 2.66, 0.35);
  group.add(rotor);
  const bladeMaterial = new MeshStandardMaterial({
    color: "#22252a",
    roughness: 0.6,
    transparent: true,
  });
  for (let blade = 0; blade < 4; blade += 1) {
    const mesh = new Mesh(
      new BoxGeometry(ROTOR_RADIUS_METERS, 0.04, 0.3).translate(ROTOR_RADIUS_METERS / 2, 0, 0),
      bladeMaterial,
    );
    mesh.rotation.y = (blade * Math.PI) / 2;
    mesh.castShadow = true;
    rotor.add(mesh);
  }
  rotor.add(new Mesh(new CylinderGeometry(0.22, 0.22, 0.12, 12), metal));
  const blurMaterial = new MeshBasicMaterial({
    map: blurTexture(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: DoubleSide,
  });
  const blur = new Mesh(
    new CircleGeometry(ROTOR_RADIUS_METERS, 48).rotateX(-Math.PI / 2),
    blurMaterial,
  );
  blur.position.set(0, 2.68, 0.35);
  group.add(blur);
  const tailRotor = new Group();
  tailRotor.position.set(-0.12, 1.95, 5.65);
  group.add(tailRotor);
  for (let blade = 0; blade < 2; blade += 1) {
    const mesh = new Mesh(new BoxGeometry(0.03, 1.1, 0.1), bladeMaterial);
    mesh.rotation.x = (blade * Math.PI) / 2;
    tailRotor.add(mesh);
  }
  // A red beacon on top, and, on the police one, a searchlight under the nose.
  const beaconMaterial = new MeshStandardMaterial({
    color: "#550000",
    emissive: "#ff2020",
    emissiveIntensity: 0,
  });
  add(new SphereGeometry(0.09, 10, 8).translate(0, 2.3, 1.2), beaconMaterial);
  if (livery === "police") {
    add(
      new CylinderGeometry(0.16, 0.2, 0.3, 12).rotateX(Math.PI / 2).translate(0, 0.62, -1.2),
      metal,
    );
  }
  let rotorTurn = 0;
  return {
    group,
    spinRotors(spin, seconds) {
      rotorTurn += spin * ROTOR_TURNS_PER_SECOND * Math.PI * 2 * seconds;
      rotor.rotation.y = rotorTurn;
      tailRotor.rotation.x = rotorTurn * (TAIL_ROTOR_TURNS_PER_SECOND / ROTOR_TURNS_PER_SECOND);
      // Blurred: the blades fade and the disc takes over as they speed up.
      const blurring = Math.min(1, Math.max(0, (spin - 0.35) / 0.5));
      bladeMaterial.opacity = 1 - 0.8 * blurring;
      blurMaterial.opacity = blurring;
    },
    blink(seconds) {
      beaconMaterial.emissiveIntensity = seconds % 1.2 < 0.15 ? 6 : 0;
    },
  };
}

/** Places a helicopter model: position in scene terms, and heading, pitch and roll in degrees. */
export function placeHelicopter(
  model: Object3D,
  x: number,
  y: number,
  z: number,
  heading: number,
  pitch: number,
  roll: number,
): void {
  model.position.set(x, y, z);
  model.rotation.order = "YXZ";
  model.rotation.set((-pitch * Math.PI) / 180, (-heading * Math.PI) / 180, (-roll * Math.PI) / 180);
}

/** What rotor wash kicks up: dust and leaves, snow, or spray off wet ground. */
export type WashKind = "dust" | "snow" | "spray";

const WASH_COLORS: Record<WashKind, string[]> = {
  dust: ["#b9a27c", "#a38a62", "#6b7f3a", "#8a6a3a", "#c4b08c"],
  snow: ["#f4f7fc", "#e6ecf5", "#ffffff"],
  spray: ["#c9d4df", "#dbe3ea", "#b4c0cc"],
};

/** A soft round speck, for each bit of dust, leaf, snow or spray. */
function speckTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    const speck = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    speck.addColorStop(0, "rgba(255, 255, 255, 1)");
    speck.addColorStop(0.5, "rgba(255, 255, 255, 0.5)");
    speck.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = speck;
    context.fillRect(0, 0, 32, 32);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export interface RotorWash {
  points: Points;
  /**
   * Moves the wash on for a frame. `x`, `y` and `z` are the spot on the ground (or roof)
   * under the rotor, `strength` from 0 (none) to 1 (hovering low), and `kind` what it kicks up.
   */
  update(seconds: number, x: number, y: number, z: number, strength: number, kind: WashKind): void;
}

/** Dust, leaves, snow or spray blown outwards along the ground from under a low rotor. */
export function createRotorWash(): RotorWash {
  const positions = new Float32Array(WASH_PARTICLES * 3);
  const colors = new Float32Array(WASH_PARTICLES * 3);
  const velocities = new Float32Array(WASH_PARTICLES * 3);
  const ages = new Float32Array(WASH_PARTICLES).fill(Infinity);
  const geometry = new BufferGeometry();
  // Attributes that share these arrays, so moving the specks moves them on screen.
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  const material = new PointsMaterial({
    size: 1.5,
    map: speckTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  let next = 0;
  let owed = 0;
  const paint = new Color();
  return {
    points,
    update(seconds, x, y, z, strength, kind) {
      owed += WASH_PER_SECOND * strength * seconds;
      while (owed >= 1) {
        owed -= 1;
        const index = next;
        next = (next + 1) % WASH_PARTICLES;
        const angle = Math.random() * Math.PI * 2;
        const start = 1 + Math.random() * 3;
        const outward = (4 + Math.random() * 7) * (0.5 + strength * 0.5);
        positions.set(
          [x + Math.cos(angle) * start, y + 0.1 + Math.random() * 0.3, z + Math.sin(angle) * start],
          index * 3,
        );
        velocities.set(
          [Math.cos(angle) * outward, 1 + Math.random() * 3, Math.sin(angle) * outward],
          index * 3,
        );
        paint.set(WASH_COLORS[kind][Math.floor(Math.random() * WASH_COLORS[kind].length)]);
        colors.set([paint.r, paint.g, paint.b], index * 3);
        ages[index] = 0;
      }
      let isAnyAlive = false;
      for (let index = 0; index < WASH_PARTICLES; index += 1) {
        ages[index] += seconds;
        if (ages[index] > WASH_LIFE_SECONDS) {
          positions[index * 3 + 1] = -1000;
          continue;
        }
        isAnyAlive = true;
        velocities[index * 3] *= 1 - 1.6 * seconds;
        velocities[index * 3 + 2] *= 1 - 1.6 * seconds;
        velocities[index * 3 + 1] -= 2.5 * seconds;
        positions[index * 3] += velocities[index * 3] * seconds;
        positions[index * 3 + 1] = Math.max(
          y + 0.05,
          positions[index * 3 + 1] + velocities[index * 3 + 1] * seconds,
        );
        positions[index * 3 + 2] += velocities[index * 3 + 2] * seconds;
      }
      points.visible = isAnyAlive;
      geometry.getAttribute("position").needsUpdate = true;
      geometry.getAttribute("color").needsUpdate = true;
    },
  };
}

/** A helipad's markings: a pale circle with a yellow ring and a big white H, as a picture. */
function helipadTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#6c6d6e";
    context.beginPath();
    context.arc(128, 128, 127, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#f2c230";
    context.lineWidth = 12;
    context.beginPath();
    context.arc(128, 128, 108, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = "#f4f4f2";
    context.fillRect(78, 66, 26, 124);
    context.fillRect(152, 66, 26, 124);
    context.fillRect(104, 115, 48, 26);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * The helipad: a marked circle on the ground with four lights round it that glow at night.
 * Returns the group and a way to light it.
 */
export function createHelipad(radius: number): { group: Group; setNight(amount: number): void } {
  const group = new Group();
  const pad = new Mesh(
    new CircleGeometry(radius, 48).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({
      map: helipadTexture(),
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  pad.position.y = 0.04;
  pad.receiveShadow = true;
  group.add(pad);
  const lightMaterial = new MeshStandardMaterial({
    color: "#3a3f2a",
    emissive: "#d8ff6a",
    emissiveIntensity: 0,
  });
  for (let light = 0; light < 8; light += 1) {
    const angle = (light / 8) * Math.PI * 2;
    const lamp = new Mesh(new ConeGeometry(0.12, 0.2, 8).translate(0, 0.1, 0), lightMaterial);
    lamp.position.set(Math.cos(angle) * (radius + 0.4), 0, Math.sin(angle) * (radius + 0.4));
    group.add(lamp);
  }
  return {
    group,
    setNight(amount) {
      lightMaterial.emissiveIntensity = 3 * amount;
    },
  };
}

/** A searchlight's beam: a faint cone of light from the lamp down to where it points. */
export function createSearchBeam(): Mesh {
  const beam = new Mesh(
    // A cone 1 long, its tip at the origin, opening along +y: placed and stretched each frame.
    new ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0).rotateX(Math.PI),
    new MeshBasicMaterial({
      color: "#fff6dc",
      transparent: true,
      opacity: 0.1,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  beam.visible = false;
  return beam;
}
