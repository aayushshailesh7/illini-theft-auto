import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  Quaternion,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { RoofBeam, RoofProp, RoofSurface } from "./roofPlan";
import { DETAIL_LAYER } from "./worldShadows";
import { grainMaterial, type Surface } from "./worldSurfaces";

/** Props are drawn in squares of the map this big, so squares out of view are skipped. */
const CHUNK_METERS = 1000;
/** Squares further than this from the camera are not drawn at all: their props are specks. */
const FARTHEST_PROPS_METERS = 1700;
/** The red lights for aircraft flash this often, for this long, at night. */
const WARNING_FLASH_SECONDS = 1.5;
const WARNING_ON_SECONDS = 0.5;
const WARNING_GLOW = 7;
/** The glow round each aircraft light is this many pixels across, however far away it is. */
const WARNING_HALO_PIXELS = 11;
/** Skylights glow warm at night with the rooms under them. */
const SKYLIGHT_GLOW = 0.9;
/** Fans on the air-conditioning units turn this fast, in turns a second. */
const FAN_TURNS_PER_SECOND = 2.2;
const HVAC_SIZE: [number, number, number] = [2.4, 1.1, 1.5];
const BULKHEAD_CAP_COLOR = "#4b4e52";
const DOOR_COLOR = "#3a3f45";
const HATCH_LID_COLOR = "#a9aeb2";
const FRAME_COLOR = "#e6e6e3";
const TABLE_COLOR = "#f0eee8";

/** The shapes props are built from; each is one instanced mesh in each square of the map. */
type Part =
  | "box"
  | "beam"
  | "cylinder"
  | "cone"
  | "sphere"
  | "glass"
  | "hvac"
  | "fan"
  | "dish"
  | "solar"
  | "light"
  | "dormer";

/** Parts big enough to cast shadows, into the stretch of shadow nearest the camera. */
const SHADOW_PARTS: Part[] = ["box", "hvac", "dish", "solar", "dormer", "cone"];

/** Gives a geometry one colour at every vertex, for merging with others of other colours. */
function colored(geometry: BufferGeometry, color: string): BufferGeometry {
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let vertex = 0; vertex < count; vertex += 1) {
    colors.set([r, g, b], vertex * 3);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** Merges parts, each made non-indexed so any kinds of geometry can go together. */
function merge(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
  if (!merged) {
    throw new Error("Roof prop parts could not be merged");
  }
  return merged;
}

/** Louvres down the sides of an air-conditioning unit, as a small picture. */
function louvreTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#e8e9ea";
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = "#9da2a6";
    for (let y = 8; y < 58; y += 5) {
      context.fillRect(6, y, 52, 2);
    }
    context.strokeStyle = "#8a8f93";
    context.lineWidth = 2;
    context.strokeRect(2, 2, 60, 60);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A solar panel's cells in a grid, in a silver frame. */
function solarTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#b9bdc0";
    context.fillRect(0, 0, 64, 128);
    context.fillStyle = "#14203a";
    context.fillRect(4, 4, 56, 120);
    context.fillStyle = "#2a3c63";
    for (let column = 0; column < 6; column += 1) {
      for (let row = 0; row < 10; row += 1) {
        context.fillRect(6 + column * 9, 6 + row * 11.8, 7.5, 10.4);
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A soft round glow, bright in the middle, for the halo round each aircraft light. */
function haloTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext("2d");
  if (context) {
    const glow = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, "rgba(255, 255, 255, 1)");
    glow.addColorStop(0.25, "rgba(255, 255, 255, 0.6)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, 32, 32);
  }
  return new CanvasTexture(canvas);
}

/** A box-shaped air-conditioning unit on a curb, with two fans in shrouds on top. */
function hvacGeometry(): BufferGeometry {
  const [length, height, depth] = HVAC_SIZE;
  const parts = [
    colored(new BoxGeometry(length + 0.2, 0.12, depth + 0.2).translate(0, 0.06, 0), "#55595d"),
    colored(new BoxGeometry(length, height, depth).translate(0, 0.12 + height / 2, 0), "#ffffff"),
  ];
  for (const along of [-0.55, 0.55]) {
    parts.push(
      colored(
        new CylinderGeometry(0.5, 0.5, 0.18, 16, 1, true).translate(along, 1.31, 0),
        "#9aa0a4",
      ),
      colored(new CylinderGeometry(0.47, 0.47, 0.02, 16).translate(along, 1.25, 0), "#1c1e20"),
    );
  }
  return merge(parts);
}

/** A fan's three blades, turning about its middle (see spinFans). */
function fanGeometry(): BufferGeometry {
  const blades = [0, 1, 2].map((blade) =>
    new BoxGeometry(0.42, 0.015, 0.11).translate(0.21, 0, 0).rotateY((blade * Math.PI * 2) / 3),
  );
  return merge([...blades, new CylinderGeometry(0.07, 0.07, 0.05, 8)]);
}

/** A satellite dish 1 metre across, on a short post, pointing up and out along +x. */
function dishGeometry(): BufferGeometry {
  const points: Vector2[] = [];
  for (let step = 0; step <= 8; step += 1) {
    const radius = (step / 8) * 0.5;
    points.push(new Vector2(radius, (radius * radius) / 1.2));
  }
  const bowl = new LatheGeometry(points, 20)
    // Turned from facing up to facing 35 degrees above the horizon, towards +x.
    .rotateZ(-((90 - 35) * Math.PI) / 180)
    .translate(0, 0.75, 0);
  const post = new CylinderGeometry(0.03, 0.04, 0.75, 6).translate(0, 0.375, 0);
  return merge([colored(bowl, "#ffffff"), colored(post, "#7d8287")]);
}

/** A solar panel tilted 25 degrees to face -z, on legs. */
function solarGeometry(): BufferGeometry {
  const tilt = (-25 * Math.PI) / 180;
  const panel = new BoxGeometry(1.0, 0.04, 1.7).rotateX(tilt).translate(0, 0.62, 0);
  const legs = [
    [-0.45, -0.72, 0.28],
    [0.45, -0.72, 0.28],
    [-0.45, 0.72, 0.98],
    [0.45, 0.72, 0.98],
  ].map(([along, across, height]) => {
    const leg = new BoxGeometry(0.05, height, 0.05).translate(along, height / 2, across);
    // Legs take the panel picture's silver frame, at its corner.
    const uv = leg.getAttribute("uv");
    for (let vertex = 0; vertex < uv.count; vertex += 1) {
      uv.setXY(vertex, 0.01, 0.01);
    }
    return leg;
  });
  return merge([panel, ...legs]);
}

/**
 * A dormer window: a small gabled room standing out of a roof slope. Its front, with the
 * window, is at x = 0 facing +x; it runs back to x = -1 into the roof. 1 high, 1 wide.
 */
function dormerGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const corner = new Vector3();
  const quad = (points: number[][], facing: number[], color: string): void => {
    const [a, b, c, d] = points.map((point) => new Vector3(...point));
    const normal = new Vector3().subVectors(b, a).cross(corner.subVectors(c, a)).normalize();
    const isBackwards = normal.dot(new Vector3(...facing)) < 0;
    const order = isBackwards ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
    const { r, g, b: blue } = new Color(color);
    for (const point of order) {
      positions.push(point.x, point.y, point.z);
      colors.push(r, g, blue);
    }
  };
  const wall = "#ffffff";
  const slate = "#4f565d";
  quad(
    [
      [0, 0, -0.5],
      [0, 0, 0.5],
      [0, 0.6, 0.5],
      [0, 0.6, -0.5],
    ],
    [1, 0, 0],
    wall,
  );
  quad(
    [
      [0, 0.6, -0.5],
      [0, 0.6, 0.5],
      [0, 1, 0],
      [0, 1, 0],
    ],
    [1, 0, 0],
    wall,
  );
  quad(
    [
      [0, 0, 0.5],
      [-1, 0, 0.5],
      [-1, 0.6, 0.5],
      [0, 0.6, 0.5],
    ],
    [0, 0, 1],
    wall,
  );
  quad(
    [
      [0, 0, -0.5],
      [-1, 0, -0.5],
      [-1, 0.6, -0.5],
      [0, 0.6, -0.5],
    ],
    [0, 0, -1],
    wall,
  );
  quad(
    [
      [0.1, 0.56, -0.6],
      [0.1, 1.05, 0],
      [-1, 1.05, 0],
      [-1, 0.56, -0.6],
    ],
    [0, 1, -1],
    slate,
  );
  quad(
    [
      [0.1, 0.56, 0.6],
      [0.1, 1.05, 0],
      [-1, 1.05, 0],
      [-1, 0.56, 0.6],
    ],
    [0, 1, 1],
    slate,
  );
  quad(
    [
      [0.01, 0.1, -0.28],
      [0.01, 0.1, 0.28],
      [0.01, 0.55, 0.28],
      [0.01, 0.55, -0.28],
    ],
    [1, 0, 0],
    "#d9dcdf",
  );
  quad(
    [
      [0.02, 0.13, -0.24],
      [0.02, 0.13, 0.24],
      [0.02, 0.52, 0.24],
      [0.02, 0.52, -0.24],
    ],
    [1, 0, 0],
    "#1d2630",
  );
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Turns fan blades about their own middles, each fan at its own pace, on the graphics card. */
function spinFans(material: MeshStandardMaterial, time: { value: number }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fanTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float fanTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          float fanAngle = fanTime * ${(FAN_TURNS_PER_SECOND * Math.PI * 2).toFixed(3)}
            * ( 0.8 + 0.4 * fract( float( gl_InstanceID ) * 0.618 ) ) + float( gl_InstanceID );
          float fanCos = cos( fanAngle );
          float fanSin = sin( fanAngle );
          transformed.xz = mat2( fanCos, -fanSin, fanSin, fanCos ) * transformed.xz;
        }`,
      );
  };
  material.customProgramCacheKey = () => "roof fan";
}

export interface RoofProps {
  scenery: Group;
  /** Shows the props near the camera and hides those too far away to see. */
  showNear(camera: Vector3): void;
  /** Lights skylights at night (1) or not (0). */
  setNight(amount: number): void;
  /** Turns the fans and flashes the aircraft lights, at a moment in seconds. */
  animate(seconds: number): void;
}

/**
 * Draws everything planned on the roofs: each kind of shape is one instanced mesh in each
 * square kilometre of the map, so thousands of props cost a few dozen draws, and squares out
 * of view or far away are skipped.
 */
export function createRoofProps(props: RoofProp[], beams: RoofBeam[]): RoofProps {
  const scenery = new Group();
  const fanTime = { value: 0 };
  const generic = new MeshStandardMaterial({ roughness: 0.62, metalness: 0.25 });
  const glass = new MeshStandardMaterial({
    color: "#a9c2d1",
    metalness: 0.7,
    roughness: 0.08,
    emissive: "#ffd9a0",
    emissiveIntensity: 0,
  });
  const warning = new MeshStandardMaterial({
    color: "#5a0d0d",
    emissive: "#ff2a1a",
    emissiveIntensity: 0,
    roughness: 0.4,
  });
  const fan = new MeshStandardMaterial({ color: "#2b2e31", metalness: 0.5, roughness: 0.5 });
  spinFans(fan, fanTime);
  const geometries: Record<Part, BufferGeometry> = {
    box: new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    beam: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0),
    cone: new ConeGeometry(0.5, 1, 12).translate(0, 0.5, 0),
    sphere: new IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0),
    glass: new ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    hvac: hvacGeometry(),
    fan: fanGeometry(),
    dish: dishGeometry(),
    solar: solarGeometry(),
    light: new SphereGeometry(0.5, 10, 8).translate(0, 0.5, 0),
    dormer: dormerGeometry(),
  };
  const materials: Record<Part, Material> = {
    box: generic,
    beam: generic,
    cylinder: generic,
    cone: generic,
    sphere: new MeshStandardMaterial({ roughness: 0.9 }),
    glass,
    hvac: new MeshStandardMaterial({
      map: louvreTexture(),
      vertexColors: true,
      metalness: 0.45,
      roughness: 0.5,
    }),
    fan,
    dish: new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: DoubleSide }),
    solar: new MeshStandardMaterial({ map: solarTexture(), metalness: 0.35, roughness: 0.22 }),
    light: warning,
    dormer: new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
  };

  // Gathered by square of the map, then by part.
  const batches = new Map<string, { part: Part; matrices: number[]; colors: number[] }>();
  const chunkCentres = new Map<string, Vector3>();
  const matrix = new Matrix4();
  const place = new Matrix4();
  const turn = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const position = new Vector3();
  const scale = new Vector3();
  const noTurn = new Quaternion();
  const paint = new Color();
  let night = 0;

  function add(part: Part, east: number, north: number, transform: Matrix4, color: string): void {
    const chunk = `${Math.floor(east / CHUNK_METERS)},${Math.floor(north / CHUNK_METERS)}`;
    if (!chunkCentres.has(chunk)) {
      const [column, row] = chunk.split(",").map(Number);
      chunkCentres.set(
        chunk,
        new Vector3((column + 0.5) * CHUNK_METERS, 0, -(row + 0.5) * CHUNK_METERS),
      );
    }
    const key = `${chunk}|${part}`;
    const batch = batches.get(key) ?? { part, matrices: [], colors: [] };
    batches.set(key, batch);
    batch.matrices.push(...transform.elements);
    paint.set(color);
    batch.colors.push(paint.r, paint.g, paint.b);
  }

  /** Adds a part to a prop, `offset` [along, up, across] from its foot, at `size`. */
  function addPart(
    prop: RoofProp,
    part: Part,
    offset: [number, number, number],
    size: [number, number, number],
    color = prop.color,
  ): void {
    turn.setFromAxisAngle(up, prop.turn);
    place.compose(position.set(prop.east, prop.bottom, -prop.north), turn, scale.set(1, 1, 1));
    // The prop's across is to the left of along, which is -z in its own terms.
    matrix.compose(position.set(offset[0], offset[1], -offset[2]), noTurn, scale.set(...size));
    add(part, prop.east, prop.north, place.clone().multiply(matrix), color);
  }

  for (const prop of props) {
    const [along, height, across] = prop.size;
    switch (prop.kind) {
      case "hvac": {
        const stretch = along / HVAC_SIZE[0];
        addPart(prop, "hvac", [0, 0, 0], [stretch, height / HVAC_SIZE[1], across / HVAC_SIZE[2]]);
        for (const fanAlong of [-0.55, 0.55]) {
          addPart(
            prop,
            "fan",
            [fanAlong * stretch, 1.33 * (height / HVAC_SIZE[1]), 0],
            [stretch, 1, stretch],
          );
        }
        break;
      }
      case "exhaustFan":
        addPart(prop, "cylinder", [0, 0, 0], [along * 0.65, height * 0.6, across * 0.65]);
        addPart(prop, "cone", [0, height * 0.55, 0], [along * 1.05, height * 0.45, across * 1.05]);
        break;
      case "duct":
        addPart(prop, "box", [0, 0, 0], prop.size);
        break;
      case "bulkhead":
        addPart(prop, "box", [0, 0, 0], prop.size);
        addPart(
          prop,
          "box",
          [0, height, 0],
          [along + 0.25, 0.15, across + 0.25],
          BULKHEAD_CAP_COLOR,
        );
        addPart(prop, "box", [along / 2 + 0.02, 0, 0], [0.06, 2.05, 0.95], DOOR_COLOR);
        break;
      case "hatch":
        addPart(prop, "box", [0, 0, 0], [along, height * 0.75, across]);
        addPart(
          prop,
          "box",
          [0, height * 0.75, 0],
          [along + 0.06, height * 0.25, across + 0.06],
          HATCH_LID_COLOR,
        );
        break;
      case "skylight":
        addPart(prop, "box", [0, 0, 0], [along, 0.3, across], FRAME_COLOR);
        addPart(prop, "glass", [0, 0.3, 0], [along - 0.1, height, across - 0.1]);
        break;
      case "stack":
        addPart(prop, "cylinder", [0, 0, 0], prop.size);
        addPart(prop, "cylinder", [0, height, 0], [along * 1.8, 0.07, across * 1.8]);
        break;
      case "drain":
        addPart(prop, "cylinder", [0, 0, 0], prop.size);
        addPart(prop, "sphere", [0, 0, 0], [along * 0.55, 0.1, across * 0.55]);
        break;
      case "mast":
      case "downspout":
        addPart(prop, "cylinder", [0, 0, 0], prop.size);
        break;
      case "dish":
        addPart(prop, "dish", [0, 0, 0], prop.size);
        break;
      case "solar":
        addPart(prop, "solar", [0, 0, 0], [1, 1, 1]);
        break;
      case "planter":
        addPart(prop, "box", [0, 0, 0], prop.size);
        for (const shrubAlong of [-along / 4, along / 4]) {
          addPart(prop, "sphere", [shrubAlong, height - 0.1, 0], [0.75, 0.6, 0.75], "#4b7a3c");
        }
        break;
      case "umbrella":
        addPart(prop, "cylinder", [0, 0, 0], [0.06, height, 0.06], "#d9d6cf");
        addPart(prop, "cone", [0, height - 0.45, 0], [along, 0.5, across]);
        addPart(prop, "cylinder", [0, 0.7, 0], [0.9, 0.05, 0.9], TABLE_COLOR);
        break;
      case "table":
        addPart(prop, "cylinder", [0, 0.7, 0], [0.9, 0.05, 0.9], TABLE_COLOR);
        break;
      case "shrub":
        addPart(prop, "sphere", [0, 0, 0], prop.size);
        break;
      case "light":
        addPart(prop, "light", [0, 0, 0], prop.size);
        break;
      case "dormer":
        // A dormer's size is [width, height, depth]; its own shape runs depth along x.
        addPart(prop, "dormer", [0, 0, 0], [across, height, along]);
        break;
    }
  }
  const direction = new Vector3();
  const along = new Vector3(1, 0, 0);
  for (const beam of beams) {
    const [east0, height0, north0] = beam.from;
    const [east1, height1, north1] = beam.to;
    direction.set(east1 - east0, height1 - height0, -(north1 - north0));
    const length = direction.length();
    if (length < 0.05) {
      continue;
    }
    turn.setFromUnitVectors(along, direction.divideScalar(length));
    matrix.compose(
      position.set((east0 + east1) / 2, (height0 + height1) / 2, -(north0 + north1) / 2),
      turn,
      scale.set(length, beam.thickness, beam.thickness),
    );
    add("beam", (east0 + east1) / 2, (north0 + north1) / 2, matrix, beam.color);
  }

  const chunks = new Map<string, Group>();
  for (const [key, batch] of batches) {
    const chunk = key.split("|")[0];
    const count = batch.matrices.length / 16;
    const mesh = new InstancedMesh(geometries[batch.part], materials[batch.part], count);
    mesh.instanceMatrix.array.set(batch.matrices);
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(batch.colors), 3);
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    mesh.castShadow = SHADOW_PARTS.includes(batch.part);
    mesh.layers.set(DETAIL_LAYER);
    const group = chunks.get(chunk) ?? new Group();
    chunks.set(chunk, group);
    group.add(mesh);
  }
  for (const group of chunks.values()) {
    scenery.add(group);
  }
  // A halo round every aircraft light, the same size on screen near or far, as real ones are
  // seen from miles off.
  const haloSpots = props
    .filter((prop) => prop.kind === "light")
    .flatMap((prop) => [prop.east, prop.bottom + prop.size[1] / 2, -prop.north]);
  const halo = new PointsMaterial({
    color: "#ff3020",
    map: haloTexture(),
    size: WARNING_HALO_PIXELS,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: AdditiveBlending,
    // Seen through the night haze, as bright lights are, at full brightness.
    fog: false,
    toneMapped: false,
  });
  if (haloSpots.length > 0) {
    const haloGeometry = new BufferGeometry();
    haloGeometry.setAttribute("position", new Float32BufferAttribute(haloSpots, 3));
    const halos = new Points(haloGeometry, halo);
    scenery.add(halos);
  }

  return {
    scenery,
    showNear(camera) {
      for (const [chunk, group] of chunks) {
        const centre = chunkCentres.get(chunk);
        group.visible =
          !centre ||
          Math.hypot(centre.x - camera.x, centre.z - camera.z) <
            FARTHEST_PROPS_METERS + CHUNK_METERS * Math.SQRT1_2;
      }
    },
    setNight(amount) {
      glass.emissiveIntensity = SKYLIGHT_GLOW * amount;
      night = amount;
    },
    animate(seconds) {
      fanTime.value = seconds;
      const isOn = seconds % WARNING_FLASH_SECONDS < WARNING_ON_SECONDS;
      warning.emissiveIntensity = night * (isOn ? WARNING_GLOW : 0.08);
      halo.opacity = isOn ? night : 0;
    },
  };
}

/** How rough each roof surface is: gravel and plants are matte, membranes a little glossy. */
const SURFACE_ROUGHNESS: Record<RoofSurface, number> = {
  gravel: 0.95,
  white: 0.72,
  rubber: 0.8,
  bitumen: 0.9,
  green: 0.95,
  terrace: 0.8,
};

const ROOF_NOISE_GLSL = `
  float roofHash( vec2 p ) {
    return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
  }
  float roofNoise( vec2 p ) {
    vec2 i = floor( p );
    vec2 f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( roofHash( i ), roofHash( i + vec2( 1, 0 ) ), f.x ),
                mix( roofHash( i + vec2( 0, 1 ) ), roofHash( i + vec2( 1, 1 ) ), f.x ), f.y );
  }
  // 1 on a thin line where along crosses a multiple of every, 0 elsewhere.
  float roofLine( float along, float every, float width ) {
    float distance = abs( fract( along / every + 0.5 ) - 0.5 ) * every;
    return 1.0 - smoothstep( width * 0.5, width, distance );
  }
`;

/** GLSL giving each roof surface its colour, `roofColor`, at a spot (see flatRoofMaterial). */
const SURFACE_GLSL: Record<RoofSurface, string> = {
  // Pale gravel over a dark membrane: pebbles, and here and there the membrane scoured bare.
  gravel: `
    roofColor = mix( vec3( 0.48, 0.46, 0.42 ), vec3( 0.68, 0.66, 0.61 ), roofNoise( ground * 1.7 + seed * 17.0 ) );
    roofColor *= 0.78 + 0.44 * roofHash( floor( ground * 11.0 ) );
    roofColor *= 0.78 + 0.34 * roofNoise( ground * 0.09 + seed * 2.0 );
    roofColor = mix( roofColor, vec3( 0.16, 0.16, 0.17 ), smoothstep( 0.79, 0.88, roofNoise( ground * 0.3 + seed * 5.0 ) ) * 0.7 );
    roofColor *= mix( 1.0, 0.72, stain );`,
  // A white membrane in sheets 3 metres wide, its welded seams showing, greying with dirt.
  white: `
    roofColor = vec3( 0.86, 0.86, 0.83 );
    // Each sheet a shade of its own, so the sheets show from afar as well as their seams.
    roofColor *= 0.95 + 0.08 * roofHash( vec2( floor( local.y / 3.0 ), seed * 31.0 ) );
    roofColor *= 1.0 - 0.2 * roofLine( local.y, 3.0, 0.08 ) + 0.05 * roofLine( local.y - 0.1, 3.0, 0.06 );
    roofColor *= 1.0 - 0.12 * roofLine( local.x, 15.0, 0.08 );
    roofColor *= mix( 1.0, 0.58, stain ) * mix( 1.0, 0.8, grime );
    roofColor = mix( roofColor, vec3( 0.5, 0.47, 0.42 ), tide * 0.3 );`,
  // Black rubber, sheets glued at seams, with pale chalky rings where puddles dried.
  rubber: `
    roofColor = vec3( 0.16, 0.16, 0.17 ) * ( 0.88 + 0.2 * roofNoise( ground * 2.0 ) );
    roofColor += vec3( 0.08 ) * roofLine( local.y, 3.0, 0.1 );
    roofColor = mix( roofColor, vec3( 0.44, 0.43, 0.41 ), tide * 0.6 + stain * 0.25 + grime * 0.1 );`,
  // A bitumen cap sheet with mineral granules, laid in rolls a metre wide.
  bitumen: `
    roofColor = vec3( 0.36, 0.34, 0.31 ) * ( 0.8 + 0.4 * roofHash( floor( ground * 14.0 ) ) );
    roofColor *= 1.0 - 0.3 * roofLine( local.y, 1.0, 0.08 );
    roofColor *= mix( 1.0, 0.65, stain ) * mix( 1.0, 1.2, grime );`,
  // A green roof: trays of sedum, green with red patches, a few bare.
  green: `
    float sedum = roofNoise( ground * 0.9 + seed * 9.0 );
    roofColor = mix( vec3( 0.2, 0.33, 0.12 ), vec3( 0.38, 0.47, 0.17 ), sedum );
    roofColor = mix( roofColor, vec3( 0.45, 0.24, 0.16 ), smoothstep( 0.62, 0.8, roofNoise( ground * 0.4 + seed * 3.0 ) ) * 0.7 );
    roofColor *= 0.85 + 0.3 * roofHash( floor( ground * 6.0 ) );
    roofColor *= 1.0 - 0.18 * max( roofLine( local.x, 0.6, 0.04 ), roofLine( local.y, 0.6, 0.04 ) );
    roofColor = mix( roofColor, vec3( 0.5, 0.48, 0.44 ), smoothstep( 0.86, 0.92, roofNoise( ground * 0.25 + seed ) ) );`,
  // Terrace paving: square slabs, or timber decking on some.
  terrace: `
    if ( seed > 0.6 ) {
      float plank = floor( local.y / 0.15 );
      roofColor = vec3( 0.46, 0.33, 0.22 ) * ( 0.8 + 0.35 * roofHash( vec2( plank, floor( local.x / 2.4 + plank * 0.37 ) ) ) );
      roofColor *= 1.0 - 0.5 * roofLine( local.y, 0.15, 0.012 );
    } else {
      vec2 slab = floor( local / 0.6 );
      roofColor = vec3( 0.7, 0.68, 0.64 ) * ( 0.9 + 0.16 * roofHash( slab + seed ) );
      roofColor *= 1.0 - 0.35 * max( roofLine( local.x, 0.6, 0.02 ), roofLine( local.y, 0.6, 0.02 ) );
    }
    roofColor *= mix( 1.0, 0.85, stain * 0.5 );`,
};

/**
 * A flat roof's material for one kind of surface. Each roof's vertices carry, where colours
 * would be, a number of the building's own (0 to 1) and the way its longest wall runs, so
 * seams and sheets line up with the building and no two roofs are stained alike.
 */
export function flatRoofMaterial(grain: Surface, surface: RoofSurface): MeshStandardMaterial {
  const material = grainMaterial(grain, "#ffffff");
  material.roughness = SURFACE_ROUGHNESS[surface];
  material.metalness = 0;
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec3 roofInfo;
        varying vec3 vRoofInfo;
        varying vec2 vRoofGround;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vRoofInfo = roofInfo;
        vRoofGround = ( modelMatrix * vec4( transformed, 1.0 ) ).xz * vec2( 1.0, -1.0 );`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vRoofInfo;
        varying vec2 vRoofGround;
        ${ROOF_NOISE_GLSL}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          vec2 ground = vRoofGround;
          float seed = vRoofInfo.x;
          vec2 axis = vRoofInfo.yz * 2.0 - 1.0;
          // Along the longest wall, and across it.
          vec2 local = vec2( dot( ground, axis ), dot( ground, vec2( -axis.y, axis.x ) ) );
          // Big dirty blotches, and thin tide marks left where puddles dried.
          float stain = smoothstep( 0.5, 0.85, roofNoise( ground * 0.11 + seed * 7.0 ) );
          // Smaller grime and weathering, in between.
          float grime = smoothstep( 0.45, 0.9, roofNoise( ground * 0.45 + seed * 23.0 ) );
          float tideNoise = roofNoise( ground * 0.16 + seed * 3.0 ) * 5.0;
          float tide = 1.0 - smoothstep( 0.01, 0.04, abs( fract( tideNoise ) - 0.5 ) - 0.45 );
          tide *= smoothstep( 0.55, 0.8, roofNoise( ground * 0.07 + seed * 11.0 ) );
          vec3 roofColor;
          ${SURFACE_GLSL[surface]}
          // Patches: a few repaired rectangles of newer material, edged with a darker lap.
          vec2 cell = floor( local / 4.0 );
          vec2 inCell = fract( local / 4.0 );
          float isPatched = step( 0.92, roofHash( cell + seed * 13.0 ) )
            * step( 0.15, inCell.x ) * step( inCell.x, 0.8 ) * step( 0.2, inCell.y ) * step( inCell.y, 0.7 );
          roofColor = mix( roofColor, roofColor * ${surface === "rubber" ? "1.35" : "0.86"}, isPatched );
          // Every roof a little lighter or darker than the next.
          roofColor *= 0.9 + 0.2 * seed;
          diffuseColor.rgb *= roofColor;
        }`,
      );
  };
  material.customProgramCacheKey = () => `flat roof ${surface}`;
  return material;
}

/**
 * Draws slates or shingles on a pitched roof, course by course: each course a row of tiles,
 * every other row half a tile along, each tile a slightly different shade, with the shadow
 * under each course, streaks where rain runs down, and on old slate, patches of lichen.
 */
export function shadeRoofTiles(material: MeshStandardMaterial, kind: "slate" | "shingle"): void {
  const exposure = kind === "slate" ? 0.24 : 0.14;
  const tileWidth = kind === "slate" ? 0.3 : 0.33;
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vTileWorld;
        varying vec3 vTileNormal;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vTileWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vTileNormal = normalize( mat3( modelMatrix ) * objectNormal );`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vTileWorld;
        varying vec3 vTileNormal;
        ${ROOF_NOISE_GLSL}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          vec3 slope = normalize( vTileNormal );
          if ( slope.y < 0.97 ) {
            // Courses run level along the roof; distance up the slope comes from the height.
            vec3 level = normalize( cross( vec3( 0.0, 1.0, 0.0 ), slope ) );
            float alongEave = dot( vTileWorld, level );
            float upSlope = vTileWorld.y / max( sqrt( 1.0 - slope.y * slope.y ), 0.2 );
            float course = floor( upSlope / ${exposure.toFixed(2)} );
            float tileAlong = alongEave / ${tileWidth.toFixed(2)} + mod( course, 2.0 ) * 0.5;
            float tile = floor( tileAlong );
            float inCourse = fract( upSlope / ${exposure.toFixed(2)} );
            float shade = 0.82 + 0.3 * roofHash( vec2( tile, course ) );
            // The shadow just under the edge of the course above.
            shade *= mix( 1.0, 0.62, smoothstep( 0.8, 1.0, inCourse ) );
            // A dark gap between neighbouring tiles.
            float gap = abs( fract( tileAlong ) - 0.5 ) * ${tileWidth.toFixed(2)};
            shade *= mix( 0.7, 1.0, smoothstep( ${(tileWidth / 2 - 0.012).toFixed(3)}, ${(tileWidth / 2 - 0.03).toFixed(3)}, gap ) );
            // Streaks where rain runs down, and a few replaced tiles of another shade.
            shade *= 1.0 - 0.18 * smoothstep( 0.6, 0.9, roofNoise( vec2( alongEave * 1.3, upSlope * 0.12 ) ) );
            diffuseColor.rgb *= shade;
            diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.25, 1.1, 0.95 ),
              step( 0.985, roofHash( vec2( tile, course ) + 7.0 ) ) );
            ${
              kind === "slate"
                ? `// Lichen and moss in patches on old slate.
            float lichen = smoothstep( 0.7, 0.88, roofNoise( vTileWorld.xz * 0.35 ) ) * 0.35;
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.36, 0.4, 0.26 ), lichen );`
                : ""
            }
          } else {
            // The flat lead top where the slopes meet.
            diffuseColor.rgb *= 0.8;
          }
        }`,
      );
  };
  material.customProgramCacheKey = () => `roof tiles ${kind}`;
}
