import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
  type Material,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Interior, Prop } from "./interiors";
import { steadyRandom } from "./worldTrees";

/** At most this many ceiling lights really light the room; the rest only glow. */
const MOST_LIGHTS = 4;
const LIGHT_INTENSITY = 22;
const LIGHT_REACH_METERS = 18;
/** A soft light from all round, so no corner is black. */
const FILL_LIGHT = 1.15;
const SKIN_TONES = ["#f1c9a5", "#e0ac83", "#c68a5e", "#8d5a3b", "#5c3a24", "#f5d6bd"];
const PANTS = ["#1f2a44", "#2b2b2b", "#4a4f57", "#6b5a45", "#24313a"];
const STRAIGHT_UP = new Vector3(0, 1, 0);

/** Where the building's entrance is: its middle on the ground, in metres, and the way in. */
export interface Entrance {
  east: number;
  north: number;
  /** The way on into the building, as a unit [east, north]. */
  inward: [number, number];
}

/** What the weather and time of day outside look like through the windows. */
export interface Outside {
  /** From 0 (day) to 1 (night). */
  night: number;
  skyColor: [number, number, number];
}

export interface InteriorScene {
  scene: Scene;
  interior: Interior;
  /** Matches the windows to the weather outside and moves the people a little. */
  update(seconds: number, outside: Outside): void;
  /** Frees the graphics card's copies of everything inside, once the player has left. */
  dispose(): void;
}

/**
 * Boxes gathered into one mesh per kind of surface, each box with its own colour, so a whole
 * interior is drawn in a handful of batches.
 */
function createBoxBatch() {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new Color();
  const corner = new Vector3();
  const turn = new Quaternion();
  return {
    /**
     * Adds a box: its middle (plan x to the right, y up, z on in), size, turn about the
     * upright in radians, and colour. Brightness above 1 makes glowing boxes glow harder.
     */
    add(
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      depth: number,
      facing: number,
      paint: string,
      brightness = 1,
    ): void {
      color.set(paint).multiplyScalar(brightness);
      turn.setFromAxisAngle(STRAIGHT_UP, facing);
      const faces: [number[], number[][]][] = [
        [
          [1, 0, 0],
          [
            [1, -1, -1],
            [1, 1, -1],
            [1, 1, 1],
            [1, -1, 1],
          ],
        ],
        [
          [-1, 0, 0],
          [
            [-1, -1, 1],
            [-1, 1, 1],
            [-1, 1, -1],
            [-1, -1, -1],
          ],
        ],
        [
          [0, 1, 0],
          [
            [-1, 1, -1],
            [-1, 1, 1],
            [1, 1, 1],
            [1, 1, -1],
          ],
        ],
        [
          [0, -1, 0],
          [
            [-1, -1, 1],
            [-1, -1, -1],
            [1, -1, -1],
            [1, -1, 1],
          ],
        ],
        [
          [0, 0, 1],
          [
            [1, -1, 1],
            [1, 1, 1],
            [-1, 1, 1],
            [-1, -1, 1],
          ],
        ],
        [
          [0, 0, -1],
          [
            [-1, -1, -1],
            [-1, 1, -1],
            [1, 1, -1],
            [1, -1, -1],
          ],
        ],
      ];
      for (const [normal, corners] of faces) {
        const first = positions.length / 3;
        const turned = new Vector3(...normal).applyQuaternion(turn);
        for (const [cx, cy, cz] of corners) {
          corner.set((cx * width) / 2, (cy * height) / 2, (cz * depth) / 2).applyQuaternion(turn);
          // Plans have x to the right; the scene's local x runs the other way (see placeInScene).
          positions.push(-(x + corner.x), y + corner.y, z + corner.z);
          normals.push(-turned.x, turned.y, turned.z);
          colors.push(color.r, color.g, color.b);
        }
        indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
      }
    },
    toMesh(material: Material): Mesh | null {
      if (indices.length === 0) {
        return null;
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
      geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      return new Mesh(geometry, material);
    },
  };
}

type BoxBatch = ReturnType<typeof createBoxBatch>;

/** The batches props are drawn in: plain surfaces, shiny ones, glowing ones and glass. */
interface Batches {
  matte: BoxBatch;
  shiny: BoxBatch;
  glow: BoxBatch;
  glass: BoxBatch;
}

/**
 * Draws one prop from boxes, in its own frame: `at` places a box given relative to the prop's
 * middle on the floor, with x to its right and z towards its front.
 */
function drawProp(item: Prop, batches: Batches, salt: number): void {
  const { matte, shiny, glow, glass } = batches;
  const [width, depth, height] = item.size;
  const cos = Math.cos(item.facing);
  const sin = Math.sin(item.facing);
  const random = (index: number): number => steadyRandom(salt, index);
  /** A box relative to the prop: across, up, forward, and its size. */
  const at = (
    batch: BoxBatch,
    across: number,
    up: number,
    forward: number,
    w: number,
    h: number,
    d: number,
    paint: string,
    brightness = 1,
  ): void => {
    // The prop's front faces its `facing` way: forward is (sin, cos) on the plan, right is (cos, -sin).
    const x = item.x + across * cos + forward * sin;
    const z = item.z - across * sin + forward * cos;
    batch.add(x, item.y + up + h / 2, z, w, h, d, item.facing, paint, brightness);
  };
  const legs = (top: number, inset: number, paint: string): void => {
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      at(matte, sx * (width / 2 - inset), 0, sz * (depth / 2 - inset), 0.05, top, 0.05, paint);
    }
  };
  const darker = (paint: string, share: number): string =>
    `#${new Color(paint).multiplyScalar(share).getHexString()}`;

  switch (item.kind) {
    case "desk":
    case "table":
    case "displayTable":
    case "workbench":
      at(
        item.kind === "workbench" ? shiny : matte,
        0,
        height - 0.04,
        0,
        width,
        0.04,
        depth,
        item.color,
      );
      if (item.kind === "displayTable") {
        at(matte, 0, 0, 0, width * 0.9, height - 0.04, depth * 0.85, darker(item.color, 0.8));
      } else {
        legs(height - 0.04, 0.05, darker(item.color, 0.6));
      }
      if (item.kind === "workbench") {
        at(matte, width / 3, 0.15, 0, width / 3, 0.5, depth * 0.9, "#9aa3a8");
      }
      break;
    case "roundTable":
      at(matte, 0, height - 0.04, 0, width, 0.04, depth, item.color);
      at(shiny, 0, 0, 0, 0.08, height - 0.04, 0.08, "#3a3f46");
      at(shiny, 0, 0, 0, 0.5, 0.03, 0.5, "#3a3f46");
      break;
    case "chair":
      at(matte, 0, 0.42, 0, 0.45, 0.05, 0.45, item.color);
      at(matte, 0, 0.47, -0.2, 0.45, 0.45, 0.05, item.color);
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        at(shiny, sx * 0.19, 0, sz * 0.19, 0.03, 0.42, 0.03, "#3a3f46");
      }
      break;
    case "stool":
      at(matte, 0, height - 0.06, 0, width, 0.06, depth, item.color);
      at(shiny, 0, 0, 0, 0.05, height - 0.06, 0.05, "#3a3f46");
      break;
    case "sofa":
    case "armchair":
    case "booth":
      at(matte, 0, 0, 0, width, 0.42, depth, item.color);
      at(matte, 0, 0.42, -depth / 2 + 0.12, width, height - 0.42, 0.24, darker(item.color, 0.85));
      if (item.kind !== "booth") {
        for (const side of [-1, 1]) {
          at(matte, side * (width / 2 - 0.1), 0.42, 0, 0.2, 0.22, depth, darker(item.color, 0.9));
        }
      }
      break;
    case "coffeeTable":
      at(matte, 0, height - 0.05, 0, width, 0.05, depth, item.color);
      legs(height - 0.05, 0.08, darker(item.color, 0.7));
      break;
    case "rug":
      at(matte, 0, 0.005, 0, width, 0.015, depth, item.color);
      at(matte, 0, 0.006, 0, width * 0.8, 0.015, depth * 0.75, darker(item.color, 1.35));
      break;
    case "bookshelf": {
      // A case of shelves, filled with books of every colour.
      const sides = darker(item.color, 0.9);
      at(matte, -width / 2 + 0.02, 0, 0, 0.04, height, depth, sides);
      at(matte, width / 2 - 0.02, 0, 0, 0.04, height, depth, sides);
      at(matte, 0, 0, 0, width, height, 0.02, darker(item.color, 0.7));
      const shelves = Math.max(2, Math.floor(height / 0.42));
      const long = Math.max(width, depth);
      const isAcross = width >= depth;
      for (let shelf = 0; shelf <= shelves; shelf += 1) {
        const up = (shelf * (height - 0.04)) / shelves;
        at(matte, 0, up, 0, width, 0.03, depth, item.color);
        if (shelf === shelves) continue;
        let along = -long / 2 + 0.06;
        let book = 0;
        while (along < long / 2 - 0.08) {
          const thick = 0.03 + random(shelf * 97 + book) * 0.05;
          const tall = 0.22 + random(shelf * 89 + book + 7) * 0.12;
          const paint = [
            "#8a2f3c",
            "#2f4f7a",
            "#3c7a4e",
            "#e0a33a",
            "#6b4a2f",
            "#efe6d2",
            "#3a3a4a",
            "#a8541a",
          ][Math.floor(random(shelf * 71 + book + 3) * 8)];
          if (random(shelf * 13 + book + 5) > 0.06) {
            const across = isAcross ? along + thick / 2 : 0;
            const forward = isAcross ? 0 : along + thick / 2;
            at(
              matte,
              across,
              up + 0.03,
              forward,
              isAcross ? thick : Math.min(width, depth) * 0.8,
              tall,
              isAcross ? Math.min(width, depth) * 0.8 : thick,
              paint,
            );
          }
          along += thick + 0.004;
          book += 1;
        }
      }
      break;
    }
    case "lockers":
      at(shiny, 0, 0, 0, width, height, depth, item.color);
      for (let door = -1; door <= 1; door += 2) {
        at(
          matte,
          door * width * 0.25,
          height * 0.82,
          depth / 2,
          width * 0.3,
          0.08,
          0.01,
          darker(item.color, 0.6),
        );
        at(matte, door * width * 0.25, height * 0.45, depth / 2, 0.03, 0.12, 0.02, "#c9ccd0");
      }
      at(matte, 0, 0, depth / 2, 0.015, height, 0.012, darker(item.color, 0.5));
      break;
    case "noticeboard":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      for (let note = 0; note < 7; note += 1) {
        at(
          matte,
          (random(note) - 0.5) * width * 0.8,
          (random(note + 9) * 0.7 + 0.1) * height,
          depth / 2 + 0.005,
          0.18,
          0.22,
          0.005,
          ["#ffffff", "#fff3a8", "#ffd1dc", "#cde7ff"][note % 4],
        );
      }
      break;
    case "seatRow": {
      // A step of the tiered floor, with a row of seats along it.
      const step = height - 0.85;
      if (step > 0.02) {
        at(matte, 0, 0, 0, width, step, depth, "#4a3a36");
      }
      for (let across = -width / 2 + 0.3; across < width / 2 - 0.2; across += 0.6) {
        at(matte, across, step + 0.4, 0.05, 0.5, 0.08, 0.45, item.color);
        at(matte, across, step + 0.45, -0.2, 0.5, 0.45, 0.06, darker(item.color, 0.8));
      }
      break;
    }
    case "screen":
    case "bigScreen":
    case "tv":
      at(matte, 0, 0, 0, width + 0.1, height + 0.1, depth, "#15181c");
      at(
        glow,
        0,
        0.05,
        depth / 2 + 0.01,
        width,
        height,
        0.01,
        item.kind === "screen" ? "#e8eeff" : "#2a6fdb",
        item.kind === "screen" ? 1.2 : 1.4,
      );
      if (item.kind !== "screen") {
        at(
          glow,
          -width * 0.2,
          height * 0.35,
          depth / 2 + 0.02,
          width * 0.4,
          height * 0.3,
          0.005,
          "#e84a27",
          1.3,
        );
      }
      break;
    case "podium":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      at(matte, 0, height - 0.05, 0.05, width + 0.06, 0.05, depth + 0.1, darker(item.color, 1.2));
      break;
    case "whiteboard":
      at(shiny, 0, 0, 0, width + 0.08, height + 0.08, depth, "#9aa3a8");
      at(shiny, 0, 0.04, depth / 2 + 0.005, width, height, 0.005, item.color);
      for (let line = 0; line < 4; line += 1) {
        at(
          matte,
          -width * 0.2 + random(line) * 0.3,
          0.25 + line * 0.22,
          depth / 2 + 0.01,
          width * 0.4 * (0.5 + random(line + 4)),
          0.02,
          0.003,
          line % 2 ? "#2a5db0" : "#2b2b2b",
        );
      }
      break;
    case "counter":
      at(matte, 0, 0, 0, width, height - 0.05, depth, item.color);
      at(shiny, 0, height - 0.05, 0, width + 0.08, 0.05, depth + 0.08, "#e9e4dc");
      break;
    case "menuBoard":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      for (let line = 0; line < 5; line += 1) {
        for (const column of [-1, 1]) {
          at(
            glow,
            column * width * 0.24,
            height * (0.15 + line * 0.15),
            depth / 2 + 0.005,
            width * 0.38 * (0.6 + random(line * 3 + column) * 0.4),
            0.05,
            0.005,
            line === 0 ? "#ffd166" : "#fdfdfd",
            1.1,
          );
        }
      }
      break;
    case "shelf": {
      at(shiny, 0, 0, 0, width * 0.15, height, depth, "#c9ccd0");
      const products = [
        "#e63946",
        "#f4a261",
        "#2a9d8f",
        "#e9c46a",
        "#457b9d",
        "#f1faee",
        "#8338ec",
        "#ff006e",
      ];
      for (let shelf = 0; shelf < 4; shelf += 1) {
        const up = 0.1 + shelf * 0.42;
        at(shiny, 0, up, 0, width, 0.03, depth, item.color);
        for (let along = -depth / 2 + 0.15; along < depth / 2 - 0.1; along += 0.22) {
          for (const side of [-1, 1]) {
            if (random(shelf * 131 + along * 17 + side) > 0.12) {
              at(
                matte,
                side * width * 0.28,
                up + 0.03,
                along,
                width * 0.38,
                0.18 + random(shelf + along) * 0.14,
                0.18,
                products[Math.floor(random(shelf * 7 + along * 3 + side) * products.length)],
              );
            }
          }
        }
      }
      break;
    }
    case "fridge":
      at(shiny, 0, 0, 0, width, height, depth, item.color);
      at(glow, 0, 0.1, depth / 2 + 0.01, width * 0.85, height - 0.25, 0.01, "#dff3ff", 0.9);
      for (let shelf = 0; shelf < 4; shelf += 1) {
        at(
          matte,
          0,
          0.3 + shelf * 0.42,
          depth / 2 + 0.015,
          width * 0.8,
          0.16,
          0.01,
          ["#e63946", "#2a9d8f", "#f4a261", "#457b9d"][(shelf + Math.floor(random(shelf) * 4)) % 4],
        );
      }
      break;
    case "computer":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      at(
        glow,
        0,
        0.02,
        depth / 2 + 0.005,
        width * 0.9,
        height * 0.85,
        0.005,
        random(1) < 0.5 ? "#6fb7ff" : "#f2f6ff",
        1.1,
      );
      break;
    case "lamp":
      at(shiny, 0, 0, 0, width * 0.8, 0.03, depth * 0.8, item.color);
      at(shiny, 0, 0.03, 0, 0.02, height - 0.15, 0.02, "#3a3f46");
      at(glow, 0, height - 0.15, 0, width, 0.12, depth, "#ffd59a", 1.6);
      break;
    case "bed":
      at(matte, 0, 0, 0, width, 0.3, depth, "#6b4a2f");
      at(matte, 0, 0.3, 0, width * 0.96, 0.18, depth * 0.98, "#f2f2f2");
      at(matte, 0, 0.47, 0.15, width, 0.06, depth * 0.7, item.color);
      at(matte, 0, 0.48, -depth / 2 + 0.25, width * 0.6, 0.12, 0.35, "#ffffff");
      break;
    case "wardrobe":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      at(matte, 0, 0.1, depth / 2, 0.015, height - 0.2, 0.01, darker(item.color, 0.6));
      break;
    case "clutter":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      break;
    case "plant":
      at(matte, 0, 0, 0, width * 0.55, height * 0.3, depth * 0.55, "#7a4a2a");
      for (let leaf = 0; leaf < 5; leaf += 1) {
        at(
          matte,
          (random(leaf) - 0.5) * width * 0.5,
          height * (0.3 + random(leaf + 3) * 0.4),
          (random(leaf + 6) - 0.5) * depth * 0.5,
          width * 0.5,
          height * 0.35,
          depth * 0.5,
          leaf % 2 ? item.color : darker(item.color, 0.75),
        );
      }
      break;
    case "equipment":
      at(shiny, 0, 0, 0, width, height, depth, item.color);
      at(
        glow,
        0,
        height * 0.3,
        depth / 2 + 0.005,
        width * 0.5,
        height * 0.35,
        0.005,
        random(2) < 0.5 ? "#7cff6b" : "#05d9e8",
        1.2,
      );
      break;
    case "stage":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      at(matte, 0, height - 0.04, 0, width + 0.1, 0.04, depth + 0.1, "#6b4a2f");
      break;
    case "curtain":
      for (let fold = 0; fold < 6; fold += 1) {
        at(
          matte,
          -width / 2 + (fold + 0.5) * (width / 6),
          0,
          (fold % 2) * 0.12,
          width / 6 + 0.02,
          height,
          depth * 0.6,
          fold % 2 ? item.color : darker(item.color, 0.8),
        );
      }
      break;
    case "oven":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      at(
        glow,
        0,
        height * 0.35,
        depth / 2 + 0.01,
        width * 0.5,
        height * 0.22,
        0.01,
        "#ff7a1a",
        2.2,
      );
      break;
    case "register":
      at(shiny, 0, 0, 0, width, height * 0.5, depth, item.color);
      at(glow, 0, height * 0.5, 0, width * 0.8, height * 0.4, 0.02, "#7cff6b", 1.1);
      break;
    case "espresso":
      at(shiny, 0, 0, 0, width, height, depth, item.color);
      at(matte, 0, height * 0.3, depth / 2, width * 0.7, 0.06, 0.08, "#2b2b2b");
      break;
    case "pastryCase":
      at(glass, 0, 0, 0, width, height, depth, "#e9f3f8");
      at(glow, 0, 0.02, 0, width * 0.95, 0.02, depth * 0.9, "#ffe2b0", 1.2);
      for (let pastry = 0; pastry < 6; pastry += 1) {
        at(
          matte,
          -width / 2 + 0.15 + pastry * (width / 6.2),
          0.04,
          0,
          0.14,
          0.07,
          0.14,
          pastry % 2 ? "#c58940" : "#8a4a2a",
        );
      }
      break;
    case "bottles":
      at(matte, 0, 0, 0, width, height, depth, "#1a1210");
      for (let shelf = 0; shelf < 3; shelf += 1) {
        for (let along = -width / 2 + 0.1; along < width / 2 - 0.05; along += 0.13) {
          at(
            glow,
            along,
            0.05 + shelf * 0.45,
            depth / 2 - 0.08,
            0.07,
            0.25 + random(shelf * 31 + along * 11) * 0.08,
            0.07,
            ["#e0a33a", "#7cff6b", "#b388ff", "#ff6f59"][
              Math.floor(random(shelf * 7 + along * 5) * 4)
            ],
            0.9,
          );
        }
      }
      break;
    case "neonSign":
      at(glow, 0, 0, 0, width, 0.05, depth, item.color, 2.5);
      at(glow, 0, height - 0.05, 0, width, 0.05, depth, item.color, 2.5);
      at(glow, -width / 2, 0, 0, 0.05, height, depth, item.color, 2.5);
      at(glow, width / 2, 0, 0, 0.05, height, depth, item.color, 2.5);
      at(glow, 0, height * 0.35, 0, width * 0.7, 0.06, depth, item.color, 2.5);
      break;
    case "vending":
      at(shiny, 0, 0, 0, width, height, depth, item.color);
      at(
        glow,
        -width * 0.12,
        0.3,
        depth / 2 + 0.01,
        width * 0.65,
        height - 0.5,
        0.01,
        "#f2f6ff",
        1.1,
      );
      break;
    case "poster":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      at(
        glow,
        0,
        height * 0.55,
        depth / 2 + 0.005,
        width * 0.8,
        height * 0.3,
        0.005,
        "#fdf0d5",
        0.7,
      );
      break;
    case "door":
      at(matte, 0, 0, 0, width, height, depth, item.color);
      at(matte, 0, 0, 0, width + 0.12, height + 0.08, depth * 0.6, darker(item.color, 0.7));
      at(shiny, width * 0.35, height * 0.45, depth / 2 + 0.02, 0.12, 0.04, 0.04, "#c9ccd0");
      break;
    case "glassWall":
      at(glass, 0, 0, 0, width, height, depth, item.color);
      at(shiny, 0, height - 0.06, 0, width, 0.06, depth * 2, "#3a3f46");
      break;
    case "bench":
      at(matte, 0, height - 0.08, 0, width, 0.08, depth, item.color);
      legs(height - 0.08, 0.1, "#3a3f46");
      break;
  }
}

/** A sign over the way out, in green, as public buildings have. */
function createExitSign(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#0b3d1a";
    context.fillRect(0, 0, 256, 96);
    context.fillStyle = "#6dff8f";
    context.font = "900 64px Impact, 'Arial Black', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("EXIT", 128, 50);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** People inside, sitting or standing, drawn in batches by part. */
function createOccupants(interior: Interior): Mesh[] {
  const count = Math.max(1, interior.occupants.length);
  const material = (): MeshStandardMaterial => new MeshStandardMaterial({ roughness: 0.8 });
  const shirts = new InstancedMesh(
    new BoxGeometry(0.46, 0.62, 0.26).translate(0, 1.18, 0),
    material(),
    count,
  );
  const standingLegs = new InstancedMesh(
    mergeGeometries([
      new BoxGeometry(0.16, 0.86, 0.2).translate(-0.11, 0.43, 0),
      new BoxGeometry(0.16, 0.86, 0.2).translate(0.11, 0.43, 0),
    ]),
    material(),
    count,
  );
  const seatedLegs = new InstancedMesh(
    mergeGeometries([
      new BoxGeometry(0.16, 0.18, 0.5).translate(-0.11, 0.86, 0.18),
      new BoxGeometry(0.16, 0.18, 0.5).translate(0.11, 0.86, 0.18),
      new BoxGeometry(0.16, 0.46, 0.18).translate(-0.11, 0.6, 0.4),
      new BoxGeometry(0.16, 0.46, 0.18).translate(0.11, 0.6, 0.4),
    ]),
    material(),
    count,
  );
  const heads = new InstancedMesh(
    new SphereGeometry(0.13, 10, 7).translate(0, 1.66, 0),
    material(),
    count,
  );
  const matrix = new Matrix4();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const turn = new Quaternion();
  const color = new Color();
  interior.occupants.forEach((person, index) => {
    const isSeated = person.pose === "sitting";
    // In the scene, local x runs opposite to plan x (see placeInScene), so turns mirror too.
    turn.setFromAxisAngle(STRAIGHT_UP, -person.facing);
    const height = 0.9 + steadyRandom(index, 5) * 0.2;
    matrix.compose(
      new Vector3(-person.x, person.y + (isSeated ? -0.4 : 0), person.z),
      turn,
      new Vector3(1, height, 1),
    );
    for (const part of [shirts, heads]) {
      part.setMatrixAt(index, matrix);
    }
    standingLegs.setMatrixAt(index, isSeated ? hidden : matrix);
    seatedLegs.setMatrixAt(index, isSeated ? matrix : hidden);
    shirts.setColorAt(index, color.set(person.shirt));
    heads.setColorAt(
      index,
      color.set(SKIN_TONES[Math.floor(steadyRandom(index, 7) * SKIN_TONES.length)]),
    );
    const pants = PANTS[Math.floor(steadyRandom(index, 9) * PANTS.length)];
    standingLegs.setColorAt(index, color.set(pants));
    seatedLegs.setColorAt(index, color.set(pants));
  });
  const parts = [shirts, standingLegs, seatedLegs, heads];
  for (const part of parts) {
    part.count = interior.occupants.length;
    part.frustumCulled = false;
  }
  return parts;
}

/**
 * Builds the inside of a building as a scene of its own, drawn instead of the town while
 * the player is inside. It is placed where the building's entrance is, turned to match, so
 * the camera that follows the player round town works inside without change.
 */
export function buildInterior(interior: Interior, entrance: Entrance): InteriorScene {
  const scene = new Scene();
  scene.background = new Color("#05060a");
  const group = new Group();
  // Local +z points on into the building; local x then points to the left of the way in,
  // which is why plans' x (to the right) is drawn as -x.
  group.position.set(entrance.east, 0, -entrance.north);
  group.rotation.y = Math.atan2(entrance.inward[0], -entrance.inward[1]);
  scene.add(group);

  const materials = {
    matte: new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
    shiny: new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.35 }),
    glow: new MeshBasicMaterial({ vertexColors: true }),
    glass: new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    }),
    floor: new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
    window: new MeshBasicMaterial({ color: "#bcd4f0" }),
  };
  const batches: Batches = {
    matte: createBoxBatch(),
    shiny: createBoxBatch(),
    glow: createBoxBatch(),
    glass: createBoxBatch(),
  };
  const floors = createBoxBatch();
  const windows = createBoxBatch();

  for (const room of interior.rooms) {
    const { box, height } = room;
    floors.add(box.x, -0.05, box.z, box.width, 0.1, box.depth, 0, room.floor);
    batches.matte.add(box.x, height + 0.05, box.z, box.width, 0.1, box.depth, 0, room.ceiling);
  }
  for (const wall of interior.walls) {
    batches.matte.add(
      wall.x,
      (wall.bottom + wall.height) / 2,
      wall.z,
      wall.width,
      wall.height - wall.bottom,
      wall.depth,
      0,
      wall.color,
    );
  }
  for (const window of interior.windows) {
    windows.add(
      window.x,
      (window.bottom + window.top) / 2,
      window.z,
      window.width,
      window.top - window.bottom,
      0.04,
      window.facing,
      "#ffffff",
    );
    batches.shiny.add(
      window.x,
      window.bottom - 0.05,
      window.z,
      window.width + 0.1,
      0.1,
      0.12,
      window.facing,
      "#d8d4cc",
    );
  }
  interior.props.forEach((item, index) => drawProp(item, batches, index * 31 + 7));
  // Ceiling lights glow whether or not they light the room.
  for (const ceilingLight of interior.lights) {
    batches.glow.add(
      ceilingLight.x,
      ceilingLight.y,
      ceilingLight.z,
      1.2,
      0.05,
      0.6,
      0,
      ceilingLight.color,
      1.6,
    );
  }

  const meshes = [
    batches.matte.toMesh(materials.matte),
    batches.shiny.toMesh(materials.shiny),
    batches.glow.toMesh(materials.glow),
    batches.glass.toMesh(materials.glass),
    floors.toMesh(materials.floor),
    windows.toMesh(materials.window),
  ];
  for (const mesh of meshes) {
    if (mesh) {
      group.add(mesh);
    }
  }
  // The way out: an EXIT sign over the entrance door.
  // A flat sign facing on in, towards the player as they turn back to the door.
  const exitSign = new Mesh(
    new PlaneGeometry(0.9, 0.34),
    new MeshBasicMaterial({ map: createExitSign() }),
  );
  exitSign.position.set(0, 2.75, 0.2);
  group.add(exitSign);
  const occupants = createOccupants(interior);
  group.add(...occupants);

  // Light: a soft fill from all round, and the brightest ceiling lights lighting the room.
  const fill = new HemisphereLight("#fff4e6", "#5a5048", FILL_LIGHT);
  scene.add(fill);
  const strongest = [...interior.lights]
    .sort((a, b) => b.strength - a.strength)
    .slice(0, MOST_LIGHTS);
  for (const ceilingLight of strongest) {
    const light = new PointLight(
      ceilingLight.color,
      ceilingLight.strength * LIGHT_INTENSITY,
      LIGHT_REACH_METERS,
      1.6,
    );
    light.position.set(-ceilingLight.x, ceilingLight.y - 0.3, ceilingLight.z);
    group.add(light);
  }

  const daylight = new Color();
  return {
    scene,
    interior,
    update(_seconds, outside) {
      // Through the windows: the sky by day, a dark blue night with the city's glow after dark.
      daylight.setRGB(...outside.skyColor).lerp(new Color("#0d1530"), outside.night);
      materials.window.color.copy(daylight).multiplyScalar(1.4 - outside.night * 0.9);
      fill.intensity = FILL_LIGHT + (1 - outside.night) * 0.5;
    },
    dispose() {
      scene.traverse((part) => {
        if (part instanceof Mesh) {
          part.geometry.dispose();
          const partMaterials = Array.isArray(part.material) ? part.material : [part.material];
          for (const material of partMaterials) {
            (material as Material & { map?: { dispose(): void } | null }).map?.dispose();
            material.dispose();
          }
        }
      });
    },
  };
}
