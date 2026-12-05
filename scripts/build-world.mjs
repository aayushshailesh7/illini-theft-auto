// Downloads the open data that the game's own 3D map is built from, and saves it under
// public/world so the game never has to fetch it while it runs:
//
//   - Buildings, streets, footpaths, trees, lawns, parking lots and water from OpenStreetMap
//     (© OpenStreetMap contributors, ODbL), through the Overpass API.
//   - Aerial photos of the ground from the USDA's NAIP programme (public domain), served by
//     the USGS.
//
// Run it with `npm run build:world`. It only needs running again to refresh the data or to
// change the area the map covers. Photos that are already there are kept; delete
// public/world/ground to download them afresh.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The part of Champaign-Urbana the map covers: campus, Campustown and west to downtown. */
const AREA = { west: -88.25, east: -88.215, south: 40.092, north: 40.122 };
/** The ground is photographed in a grid of tiles, each about 0.6 m to the pixel. */
const GROUND = { columns: 5, rows: 6, tileWidthPixels: 1024, tileHeightPixels: 960 };
const METERS_PER_DEGREE_LATITUDE = 111_320;
const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const AERIAL_URL =
  "https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage";
const USER_AGENT = "cs124-student-project-illini-theft-auto/0.1";
const FLOOR_HEIGHT_METERS = 3.3;
const ATTEMPTS = 4;

const outputFolder = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "world");
const origin = { lng: (AREA.west + AREA.east) / 2, lat: (AREA.south + AREA.north) / 2 };
const metersPerDegreeLongitude =
  METERS_PER_DEGREE_LATITUDE * Math.cos((origin.lat * Math.PI) / 180);

/** OpenStreetMap's many building types, grouped by how the game draws their walls. */
const KINDS = {
  campus: [
    "university",
    "college",
    "school",
    "dormitory",
    "public",
    "civic",
    "library",
    "hospital",
    "government",
    "kindergarten",
  ],
  home: [
    "house",
    "detached",
    "residential",
    "semidetached_house",
    "terrace",
    "bungalow",
    "static_caravan",
  ],
  apartments: ["apartments", "hotel"],
  shop: ["commercial", "retail", "office", "supermarket", "restaurant"],
  worship: ["church", "cathedral", "chapel", "mosque", "synagogue", "temple", "religious"],
  utility: [
    "garage",
    "garages",
    "shed",
    "industrial",
    "warehouse",
    "service",
    "parking",
    "carport",
    "hangar",
  ],
};
/** How tall a building is assumed to be when OpenStreetMap does not say. */
const DEFAULT_HEIGHT_METERS = {
  campus: 15,
  home: 6.5,
  apartments: 14,
  shop: 6,
  worship: 12,
  utility: 3.5,
  other: 8,
};

function pause(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchWithRetries(url, options, describe) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: { "User-Agent": USER_AGENT, ...options?.headers },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response;
    } catch (error) {
      if (attempt >= ATTEMPTS) {
        throw new Error(`${describe} failed after ${ATTEMPTS} attempts: ${error.message}`);
      }
      console.log(`  ${describe}: ${error.message}; trying again`);
      await pause(2500 * attempt);
    }
  }
}

function kindOf(buildingTag) {
  for (const [kind, tags] of Object.entries(KINDS)) {
    if (tags.includes(buildingTag)) {
      return kind;
    }
  }
  return "other";
}

function heightOf(tags, kind) {
  const height = Number.parseFloat(tags.height ?? "");
  if (Number.isFinite(height) && height > 1) {
    return height;
  }
  const levels = Number.parseFloat(tags["building:levels"] ?? "");
  if (Number.isFinite(levels) && levels > 0) {
    return levels * FLOOR_HEIGHT_METERS;
  }
  return DEFAULT_HEIGHT_METERS[kind];
}

/** A ring of OpenStreetMap points as flat [east, north, east, north, ...] metres from the origin. */
function toLocalRing(points) {
  const ring = [];
  for (const { lon, lat } of points) {
    ring.push(
      Math.round((lon - origin.lng) * metersPerDegreeLongitude * 10) / 10,
      Math.round((lat - origin.lat) * METERS_PER_DEGREE_LATITUDE * 10) / 10,
    );
  }
  return ring;
}

function isClosed(points) {
  const first = points[0];
  const last = points[points.length - 1];
  return points.length >= 4 && first.lat === last.lat && first.lon === last.lon;
}

/** Joins the separate ways that make up one outline of a large building into closed rings. */
function joinIntoRings(ways) {
  const rings = [];
  const open = ways.map((way) => [...way]);
  while (open.length > 0) {
    let ring = open.shift();
    let hasGrown = true;
    while (!isClosed(ring) && hasGrown) {
      hasGrown = false;
      const end = ring[ring.length - 1];
      for (let index = 0; index < open.length; index += 1) {
        const candidate = open[index];
        const startsHere = candidate[0].lat === end.lat && candidate[0].lon === end.lon;
        const last = candidate[candidate.length - 1];
        const endsHere = last.lat === end.lat && last.lon === end.lon;
        if (startsHere || endsHere) {
          ring = ring.concat((startsHere ? candidate : [...candidate].reverse()).slice(1));
          open.splice(index, 1);
          hasGrown = true;
          break;
        }
      }
    }
    if (isClosed(ring)) {
      rings.push(ring);
    }
  }
  return rings;
}

function ringArea(ring) {
  let twiceArea = 0;
  for (let index = 0; index + 3 < ring.length; index += 2) {
    twiceArea += ring[index] * ring[index + 3] - ring[index + 2] * ring[index + 1];
  }
  return Math.abs(twiceArea) / 2;
}

/** Each outline of an OpenStreetMap building, with the courtyards cut out of it. */
function outlinesOf(element) {
  if (element.type === "way") {
    return isClosed(element.geometry ?? []) ? [{ outer: element.geometry, holes: [] }] : [];
  }
  const waysWithRole = (role) =>
    (element.members ?? [])
      .filter((member) => member.type === "way" && member.role === role && member.geometry)
      .map((member) => member.geometry);
  const outers = joinIntoRings(waysWithRole("outer"));
  const holes = joinIntoRings(waysWithRole("inner"));
  // With a single outline, every courtyard belongs to it. With several, the courtyards are
  // left out: working out which outline each sits in is not worth it for a handful of cases.
  return outers.map((outer) => ({ outer, holes: outers.length === 1 ? holes : [] }));
}

function toBuildings(element) {
  const tags = element.tags ?? {};
  // Open-sided roofs and anything underground are not walls a player can run into.
  if (tags.building === "roof" || tags.location === "underground" || Number(tags.layer) < 0) {
    return [];
  }
  const kind = kindOf(tags.building);
  const buildings = [];
  for (const { outer, holes } of outlinesOf(element)) {
    const rings = [toLocalRing(outer), ...holes.map(toLocalRing)];
    if (ringArea(rings[0]) >= 8) {
      buildings.push({ kind, height: Math.round(heightOf(tags, kind) * 10) / 10, rings });
    }
  }
  return buildings;
}

/** How OpenStreetMap's kinds of road are drawn: which of the game's kinds, and how wide. */
const ROADS = {
  motorway: ["major", 14],
  trunk: ["major", 14],
  primary: ["major", 13],
  secondary: ["major", 11],
  tertiary: ["major", 10],
  motorway_link: ["major", 8],
  trunk_link: ["major", 8],
  primary_link: ["major", 8],
  secondary_link: ["major", 7],
  tertiary_link: ["major", 7],
  residential: ["street", 8],
  unclassified: ["street", 8],
  living_street: ["street", 7],
  service: ["service", 5],
  pedestrian: ["path", 5],
  footway: ["path", 2.2],
  path: ["path", 2],
  cycleway: ["path", 2.4],
  steps: ["path", 2.2],
};
const SERVICE_ROAD_WIDTHS = { parking_aisle: 6, driveway: 3.5, alley: 4.5 };
const LANE_WIDTH_METERS = 3.4;

/** A street or path as the game draws it, or null for ways that are not on the ground. */
function toRoad(element) {
  const tags = element.tags ?? {};
  const road = ROADS[tags.highway];
  const isOffTheGround =
    tags.tunnel || tags.covered === "yes" || tags.indoor === "yes" || Number(tags.layer) < 0;
  if (!road || isOffTheGround || tags.area === "yes" || (element.geometry ?? []).length < 2) {
    return null;
  }
  let [kind, width] = road;
  if (kind === "service") {
    width = SERVICE_ROAD_WIDTHS[tags.service] ?? width;
  }
  const lanes = Number.parseFloat(tags.lanes ?? "");
  if (kind !== "path" && Number.isFinite(lanes) && lanes > 0) {
    // On-street parking and shoulders add about a lane to what the lane count says.
    width = Math.max(width, (lanes + 0.8) * LANE_WIDTH_METERS);
  }
  return { kind, width, isOneWay: tags.oneway === "yes", points: toLocalRing(element.geometry) };
}

/** A lawn, car park, wood or pond as the game draws it, or null for anything else. */
function toArea(element) {
  const tags = element.tags ?? {};
  let kind = null;
  if (tags.amenity === "parking") {
    kind = tags.parking === "underground" || tags.parking === "multi-storey" ? null : "parking";
  } else if (tags.natural === "water") {
    kind = "water";
  } else if (tags.natural === "wood" || tags.natural === "scrub") {
    kind = "wood";
  } else if (tags.leisure === "pitch") {
    kind = "pitch";
  } else if (
    ["grass", "meadow", "recreation_ground", "village_green"].includes(tags.landuse) ||
    ["park", "garden", "playground"].includes(tags.leisure)
  ) {
    kind = "grass";
  }
  if (kind === null || !isClosed(element.geometry ?? [])) {
    return null;
  }
  const ring = toLocalRing(element.geometry);
  return ringArea(ring) >= 20 ? { kind, rings: [ring] } : null;
}

async function downloadMapData() {
  console.log("Buildings, streets, trees and green spaces from OpenStreetMap…");
  const box = `${AREA.south},${AREA.west},${AREA.north},${AREA.east}`;
  const query = `[out:json][timeout:180];(
    way["building"](${box});relation["building"]["type"="multipolygon"](${box});
    way["highway"](${box});
    node["natural"="tree"](${box});
    way["landuse"~"^(grass|meadow|recreation_ground|village_green)$"](${box});
    way["leisure"~"^(park|pitch|garden|playground)$"](${box});
    way["natural"~"^(wood|scrub|water)$"](${box});
    way["amenity"="parking"](${box});
  );out geom;`;
  const response = await fetchWithRetries(
    OVERPASS_URL,
    { method: "POST", body: new URLSearchParams({ data: query }) },
    "The OpenStreetMap download",
  );
  const { elements } = await response.json();

  const buildings = [];
  const roads = [];
  const areas = [];
  const trees = [];
  for (const element of elements) {
    const tags = element.tags ?? {};
    if (element.type === "node") {
      trees.push(...toLocalRing([element]));
    } else if (tags.building) {
      buildings.push(...toBuildings(element));
    } else if (tags.highway) {
      const road = toRoad(element);
      if (road) {
        roads.push(road);
      }
    } else {
      const area = toArea(element);
      if (area) {
        areas.push(area);
      }
    }
  }
  writeFileSync(join(outputFolder, "buildings.json"), JSON.stringify(buildings));
  writeFileSync(join(outputFolder, "roads.json"), JSON.stringify(roads));
  writeFileSync(join(outputFolder, "areas.json"), JSON.stringify(areas));
  writeFileSync(join(outputFolder, "trees.json"), JSON.stringify(trees));
  console.log(
    `  ${buildings.length} buildings, ${roads.length} streets and paths, ${areas.length} green spaces and car parks, ${trees.length / 2} trees`,
  );
  return buildings.length;
}

async function downloadGround() {
  console.log("Aerial photos of the ground from the USGS…");
  mkdirSync(join(outputFolder, "ground"), { recursive: true });
  const tileWidth = (AREA.east - AREA.west) / GROUND.columns;
  const tileHeight = (AREA.north - AREA.south) / GROUND.rows;
  for (let row = 0; row < GROUND.rows; row += 1) {
    for (let column = 0; column < GROUND.columns; column += 1) {
      const west = AREA.west + column * tileWidth;
      const south = AREA.south + row * tileHeight;
      const parameters = new URLSearchParams({
        bbox: `${west},${south},${west + tileWidth},${south + tileHeight}`,
        bboxSR: "4326",
        imageSR: "4326",
        size: `${GROUND.tileWidthPixels},${GROUND.tileHeightPixels}`,
        format: "jpg",
        f: "image",
      });
      const name = `tile-${row}-${column}.jpg`;
      if (existsSync(join(outputFolder, "ground", name))) {
        continue;
      }
      const response = await fetchWithRetries(`${AERIAL_URL}?${parameters}`, {}, `Photo ${name}`);
      const image = Buffer.from(await response.arrayBuffer());
      // A JPEG file always starts with these two bytes; an error page would not.
      if (image[0] !== 0xff || image[1] !== 0xd8) {
        throw new Error(`Photo ${name} did not come back as a JPEG image`);
      }
      writeFileSync(join(outputFolder, "ground", name), image);
      console.log(`  ${name} ${Math.round(image.length / 1024)} KB`);
      await pause(300);
    }
  }
}

mkdirSync(outputFolder, { recursive: true });
const buildingCount = await downloadMapData();
await downloadGround();
writeFileSync(
  join(outputFolder, "world.json"),
  JSON.stringify(
    {
      area: AREA,
      origin,
      ground: { columns: GROUND.columns, rows: GROUND.rows },
      buildingCount,
      downloaded: new Date().toISOString().slice(0, 10),
    },
    null,
    2,
  ),
);
console.log("Done.");
