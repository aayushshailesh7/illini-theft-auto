import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  ShapeUtils,
  Vector2,
} from "three";
import { pushUpwardTriangle } from "./meshWinding";
import type { PaintQuad } from "./streetFurniture";
import type { AreaKind, Road, World } from "./worldData";
import { wetSurface, type WetUniforms } from "./worldWetness";
import { grainMaterial, surfaceMaterial, type SurfaceName, type Surfaces } from "./worldSurfaces";

const CENTER_LINE_WIDTH_METERS = 0.3;
const EDGE_LINE_WIDTH_METERS = 0.15;
/** How far in from the edge of a main road its white edge line is painted. */
const EDGE_LINE_INSET_METERS = 0.5;
const DASH_METERS = 3;
const DASH_GAP_METERS = 9;
/** A sharp bend may not stretch the corner of a road further than this many times its half width. */
const SHARPEST_CORNER_STRETCH = 2;

/** One surface drawn on the ground, with the numbers that make up its mesh. */
interface Layer {
  positions: number[];
  indices: number[];
  /**
   * For each vertex, how far across its road or path it is, from 0 at the left edge to 1 at
   * the right, and how far along it, in metres; for snowbanks, tyre tracks and footprints.
   */
  across: number[];
  along: number[];
}

/**
 * The surfaces, from the ground up. Each sits a hair above the one before, so that a path
 * crossing a lawn, or a main road crossing a side street, is drawn on top of it.
 */
const LAYER_ORDER = [
  "water",
  "grass",
  "wood",
  "pitch",
  "parking",
  "dirtPath",
  "path",
  "brickPath",
  "service",
  "street",
  "major",
  "whitePaint",
  "yellowPaint",
] as const;
type LayerName = (typeof LAYER_ORDER)[number];
const LAYER_HEIGHT_STEP_METERS = 0.012;
/** How rough wet surfaces are, as a share of how rough they are when dry. */
const WET_ROUGHNESS = 0.28;
/** Hard surfaces that hold puddles when wet; paint only shines. Lawns and water are left be. */
const PUDDLE_LAYERS: LayerName[] = [
  "parking",
  "dirtPath",
  "path",
  "brickPath",
  "service",
  "street",
  "major",
];
const PAINT_LAYERS: LayerName[] = ["whitePaint", "yellowPaint"];
/** How snow lies on each layer in winter, by what is done to it; see worldWeather.ts. */
const SNOW_KIND: Partial<Record<LayerName, "road" | "path" | "lawn">> = {
  service: "road",
  street: "road",
  major: "road",
  parking: "road",
  path: "path",
  brickPath: "path",
  dirtPath: "path",
  grass: "lawn",
  pitch: "lawn",
  wood: "lawn",
};
/** Roads and paint: they are kept clearer of snow. */
const ROAD_LAYERS: LayerName[] = [
  "parking",
  "service",
  "street",
  "major",
  "whitePaint",
  "yellowPaint",
];
/** How much snow lies on roads, as a share of how much lies on everything else. */
const ROAD_SNOW_SHARE = 0.3;

/**
 * What each layer is made of: a photo-scanned surface tinted a colour; a colour with a
 * surface's grain; or for water and paint a plain colour. Paint takes the bumps and wear of
 * the asphalt it is painted on.
 */
const LOOKS: Record<
  LayerName,
  { surface?: SurfaceName; grain?: SurfaceName; bumps?: SurfaceName; color: string }
> = {
  water: { color: "#2f4c5a" },
  grass: { grain: "grass", color: "#5d7f3a" },
  wood: { grain: "grass", color: "#475f2e" },
  pitch: { grain: "grass", color: "#6a8f40" },
  parking: { surface: "asphalt", color: "#f2f2f2" },
  // Narrow paths are worn dirt; ordinary footways are concrete slabs; wide pedestrian
  // walks are laid in brick.
  dirtPath: { grain: "grass", color: "#7a6248" },
  path: { surface: "pavement", color: "#ffffff" },
  brickPath: { surface: "brick", color: "#d6aa98" },
  service: { surface: "asphalt", color: "#ffffff" },
  street: { surface: "asphalt", color: "#ffffff" },
  major: { surface: "asphalt", color: "#e6e6e6" },
  whitePaint: { bumps: "asphalt", color: "#e9e9e4" },
  yellowPaint: { bumps: "asphalt", color: "#e3b93a" },
};

/** Concrete pavement is laid in slabs about this big, with a dark joint between them. */
const SLAB_METERS = 1.5;

/** Draws the joints between concrete slabs, along the map's grid, as Champaign's streets are. */
function addSlabJoints(material: MeshStandardMaterial): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>
      // The texture repeats every 2 m, so a slab is ${SLAB_METERS} / 2 of a repeat.
      vec2 slab = fract( vMapUv / ${(SLAB_METERS / 2).toFixed(3)} );
      float joint = min( min( slab.x, 1.0 - slab.x ), min( slab.y, 1.0 - slab.y ) );
      diffuseColor.rgb *= mix( 0.55, 1.0, smoothstep( 0.0, 0.025, joint ) );`,
    );
  };
  return material;
}

/** Which layer a road or path is drawn in. */
function layerOf(road: Road): LayerName {
  if (road.kind !== "path") {
    return road.kind;
  }
  if (road.width <= 2.05) {
    return "dirtPath";
  }
  return road.width >= 4.5 ? "brickPath" : "path";
}

/** The material for one layer of ground. */
function layerMaterial(name: LayerName, surfaces: Surfaces): MeshStandardMaterial {
  const { surface, grain, bumps, color } = LOOKS[name];
  if (name === "path") {
    return addSlabJoints(surfaceMaterial(surfaces.pavement, color));
  }
  if (surface) {
    return surfaceMaterial(surfaces[surface], color);
  }
  if (grain) {
    return grainMaterial(surfaces[grain], color);
  }
  if (bumps) {
    return new MeshStandardMaterial({
      color,
      normalMap: surfaces[bumps].normal,
      roughnessMap: surfaces[bumps].roughness,
    });
  }
  // Still water: smooth, so it mirrors the sky at a low angle as a real pond does.
  return new MeshStandardMaterial({ color, roughness: 0.05 });
}

/**
 * A flat strip that follows a line: two points for every point of the line, one each side.
 * Returned as flat [east, north, ...] pairs in the order left, right, left, right, where
 * left and right are as seen when travelling along the line. `offsetMeters` moves the whole
 * strip sideways, to the right if positive.
 */
export function stripAlong(points: number[], widthMeters: number, offsetMeters = 0): number[] {
  const count = points.length / 2;
  const edges: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const east = points[index * 2];
    const north = points[index * 2 + 1];
    // The direction of travel at this point: along the bend, half way between the way in and the way out.
    const before = Math.max(0, index - 1) * 2;
    const after = Math.min(count - 1, index + 1) * 2;
    let inEast = east - points[before];
    let inNorth = north - points[before + 1];
    let outEast = points[after] - east;
    let outNorth = points[after + 1] - north;
    const inLength = Math.hypot(inEast, inNorth) || 1;
    const outLength = Math.hypot(outEast, outNorth) || 1;
    inEast /= inLength;
    inNorth /= inLength;
    outEast /= outLength;
    outNorth /= outLength;
    if (index === 0) {
      inEast = outEast;
      inNorth = outNorth;
    } else if (index === count - 1) {
      outEast = inEast;
      outNorth = inNorth;
    }
    let alongEast = inEast + outEast;
    let alongNorth = inNorth + outNorth;
    const alongLength = Math.hypot(alongEast, alongNorth);
    if (alongLength < 1e-6) {
      // A hairpin: the way in and the way out cancel, so just use the way in.
      alongEast = inEast;
      alongNorth = inNorth;
    } else {
      alongEast /= alongLength;
      alongNorth /= alongLength;
    }
    // On a bend the strip has to be wider across the corner to keep its width either side.
    const cosHalfBend = alongEast * inEast + alongNorth * inNorth;
    const stretch = Math.min(SHARPEST_CORNER_STRETCH, 1 / Math.max(cosHalfBend, 1e-3));
    // To the right of the direction of travel (east, north) is (north, -east).
    const rightEast = alongNorth * stretch;
    const rightNorth = -alongEast * stretch;
    const left = offsetMeters - widthMeters / 2;
    const right = offsetMeters + widthMeters / 2;
    edges.push(
      east + rightEast * left,
      north + rightNorth * left,
      east + rightEast * right,
      north + rightNorth * right,
    );
  }
  return edges;
}

/**
 * Cuts a line into dashes. Each dash comes back as its own short line of two points, as
 * flat [east, north, east, north].
 */
export function dashesAlong(points: number[], dashMeters: number, gapMeters: number): number[][] {
  const dashes: number[][] = [];
  const cycle = dashMeters + gapMeters;
  // Where the next dash starts, measured along the line from its beginning.
  let travelled = 0;
  for (let index = 0; index + 3 < points.length; index += 2) {
    const east = points[index];
    const north = points[index + 1];
    const stepEast = points[index + 2] - east;
    const stepNorth = points[index + 3] - north;
    const length = Math.hypot(stepEast, stepNorth);
    if (length < 1e-6) {
      continue;
    }
    // Dashes are placed at whole cycles along the line, so they stay evenly spaced round bends.
    const firstCycle = Math.ceil((travelled - dashMeters) / cycle);
    for (let start = firstCycle * cycle; start < travelled + length; start += cycle) {
      const from = Math.max(start, travelled) - travelled;
      const to = Math.min(start + dashMeters, travelled + length) - travelled;
      if (to - from > 0.2) {
        dashes.push([
          east + (stepEast * from) / length,
          north + (stepNorth * from) / length,
          east + (stepEast * to) / length,
          north + (stepNorth * to) / length,
        ]);
      }
    }
    travelled += length;
  }
  return dashes;
}

function addStrip(layer: Layer, edges: number[], height: number): void {
  const firstVertex = layer.positions.length / 3;
  let along = 0;
  for (let index = 0; index + 1 < edges.length; index += 2) {
    // The scene's x axis points east and its z axis points south, so north is minus z.
    layer.positions.push(edges[index], height, -edges[index + 1]);
    // Edges come in pairs, left then right; the distance along is measured down the left.
    const isLeft = (index / 2) % 2 === 0;
    if (isLeft && index >= 4) {
      along += Math.hypot(edges[index] - edges[index - 4], edges[index + 1] - edges[index - 3]);
    }
    layer.across.push(isLeft ? 0 : 1);
    layer.along.push(along);
  }
  const pairs = edges.length / 4;
  for (let pair = 0; pair + 1 < pairs; pair += 1) {
    const left = firstVertex + pair * 2;
    pushUpwardTriangle(layer.positions, layer.indices, left, left + 1, left + 3);
    pushUpwardTriangle(layer.positions, layer.indices, left, left + 3, left + 2);
  }
}

function addPolygon(layer: Layer, ring: number[], height: number): void {
  const outline: Vector2[] = [];
  // The last point repeats the first, which the triangulator does not want.
  for (let index = 0; index + 3 < ring.length; index += 2) {
    outline.push(new Vector2(ring[index], ring[index + 1]));
  }
  const firstVertex = layer.positions.length / 3;
  for (const point of outline) {
    layer.positions.push(point.x, height, -point.y);
    // Areas have no edges to bank snow against: they count as the middle of a path.
    layer.across.push(0.5);
    layer.along.push(0);
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(outline, [])) {
    pushUpwardTriangle(
      layer.positions,
      layer.indices,
      firstVertex + a,
      firstVertex + b,
      firstVertex + c,
    );
  }
}

function addPaint(
  layers: Record<LayerName, Layer>,
  road: Road,
  heights: Record<LayerName, number>,
): void {
  if (road.kind === "major") {
    // A solid yellow line down the middle, or dashed white where traffic all goes one way,
    // and a white line along each edge.
    const center = road.isOneWay ? "whitePaint" : "yellowPaint";
    if (road.isOneWay) {
      for (const dash of dashesAlong(road.points, DASH_METERS, DASH_GAP_METERS)) {
        addStrip(layers[center], stripAlong(dash, CENTER_LINE_WIDTH_METERS), heights[center]);
      }
    } else {
      addStrip(layers[center], stripAlong(road.points, CENTER_LINE_WIDTH_METERS), heights[center]);
    }
    const inset = road.width / 2 - EDGE_LINE_INSET_METERS;
    for (const side of [-inset, inset]) {
      addStrip(
        layers.whitePaint,
        stripAlong(road.points, EDGE_LINE_WIDTH_METERS, side),
        heights.whitePaint,
      );
    }
  } else if (road.kind === "street" && !road.isOneWay) {
    for (const dash of dashesAlong(road.points, DASH_METERS, DASH_GAP_METERS)) {
      addStrip(
        layers.yellowPaint,
        stripAlong(dash, CENTER_LINE_WIDTH_METERS * 0.6),
        heights.yellowPaint,
      );
    }
  }
}

/** Makes one value for every layer, keyed by the layer's name. */
function perLayer<T>(make: (name: LayerName, index: number) => T): Record<LayerName, T> {
  const values: Partial<Record<LayerName, T>> = {};
  LAYER_ORDER.forEach((name, index) => {
    values[name] = make(name, index);
  });
  return values as Record<LayerName, T>;
}

export interface Streets {
  scenery: Group;
  /**
   * Sets how solid the drawn surfaces are, from 0 (gone) to 1. They are faded out when the
   * camera is high up, where the aerial photo underneath looks better than anything drawn.
   */
  setOpacity(opacity: number): void;
  /** Makes the surfaces glossy, with puddles on the roads, from 0 (dry) to 1 (soaked). */
  setWetness(amount: number): void;
}

/**
 * Builds the crisp ground the player sees up close: streets with painted lines, footpaths,
 * lawns, car parks and water. All of it lies just above the aerial photo.
 */
export function createStreets(
  world: World,
  surfaces: Surfaces,
  wet: WetUniforms,
  crosswalks: PaintQuad[] = [],
): Streets {
  const layers = perLayer((): Layer => ({ positions: [], indices: [], across: [], along: [] }));
  const heights = perLayer((_name, index) => (index + 1) * LAYER_HEIGHT_STEP_METERS);

  const areaLayers: Record<AreaKind, LayerName> = {
    grass: "grass",
    parking: "parking",
    water: "water",
    pitch: "pitch",
    wood: "wood",
  };
  for (const area of world.areas) {
    const name = areaLayers[area.kind];
    addPolygon(layers[name], area.rings[0], heights[name]);
  }
  for (const road of world.roads) {
    const layer = layerOf(road);
    addStrip(layers[layer], stripAlong(road.points, road.width), heights[layer]);
    addPaint(layers, road, heights);
  }
  for (const bar of crosswalks) {
    const ring = [...bar.flat(), bar[0][0], bar[0][1]];
    addPolygon(layers.whitePaint, ring, heights.whitePaint);
  }

  const scenery = new Group();
  const materials: MeshStandardMaterial[] = [];
  LAYER_ORDER.forEach((name, index) => {
    const layer = layers[name];
    if (layer.indices.length === 0) {
      return;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(layer.positions, 3));
    // Every surface is flat and faces up; its texture is laid out in metres east and north,
    // so it carries on without a seam from one street into the next.
    const uvs: number[] = [];
    const normals: number[] = [];
    for (let vertex = 0; vertex < layer.positions.length; vertex += 3) {
      uvs.push(layer.positions[vertex], -layer.positions[vertex + 2]);
      normals.push(0, 1, 0);
    }
    geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    geometry.setAttribute("snowAcross", new Float32BufferAttribute(layer.across, 1));
    geometry.setAttribute("snowAlong", new Float32BufferAttribute(layer.along, 1));
    geometry.setIndex(layer.indices);

    const material = layerMaterial(name, surfaces);
    if (PUDDLE_LAYERS.includes(name) || PAINT_LAYERS.includes(name)) {
      const isRoad = SNOW_KIND[name] === "road";
      wetSurface(
        material,
        wet,
        isRoad ? "road" : PUDDLE_LAYERS.includes(name) ? "puddles" : "sheen",
      );
      material.userData.isWetShaded = true;
    }
    if (ROAD_LAYERS.includes(name)) {
      material.userData.snowShare = ROAD_SNOW_SHARE;
    }
    // In winter roads are ploughed, with slush, tyre tracks and banks at the edges; paths
    // are shovelled, with banks at the sides and footprints down the middle.
    material.userData.snowKind = SNOW_KIND[name] ?? "plain";
    material.transparent = true;
    // Surfaces this close together would flicker if each tried to hide the ones below it;
    // instead they are simply drawn in order, lowest first.
    material.depthWrite = false;
    materials.push(material);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = index + 1;
    mesh.receiveShadow = true;
    scenery.add(mesh);
  });

  return {
    scenery,
    setOpacity(opacity) {
      for (const material of materials) {
        material.opacity = opacity;
      }
      scenery.visible = opacity > 0.01;
    },
    setWetness(amount) {
      for (const material of materials) {
        // Hard ground gets its wet look from its wet shading; lawns get a little sheen here.
        // Water is already smooth.
        if ((material.map || material.normalMap) && !material.userData.isWetShaded) {
          material.roughness = 1 - (1 - WET_ROUGHNESS) * amount;
        }
      }
    },
  };
}
