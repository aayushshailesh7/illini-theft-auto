// Downloads the photo-scanned surfaces and the sky photo that make the world look real, from
// Poly Haven (https://polyhaven.com). Everything on Poly Haven is public domain (CC0), so it
// can be bundled with the game freely and needs no credit.
//
// Run it with `npm run fetch:textures`. Files already downloaded are kept.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Each surface, by its Poly Haven name and the name the game uses for it. */
const SURFACES = {
  brick: "red_brick_03",
  stone: "beige_wall_001",
  asphalt: "asphalt_02",
  pavement: "gravel_embedded_concrete",
  grass: "leafy_grass",
  bark: "bark_brown_02",
};
/** A cloudless-to-partly-cloudy sky with no ground in it, used to light the whole scene. */
const SKY = "kloofendal_48d_partly_cloudy_puresky";
const SURFACE_RESOLUTION = "1k";
const SKY_RESOLUTION = "2k";
/** Poly Haven's names for the images that make up a surface, and the file name each gets here. */
const MAPS = { Diffuse: "color.jpg", nor_gl: "normal.jpg", Rough: "roughness.jpg" };
const API = "https://api.polyhaven.com";
const USER_AGENT = "cs124-student-project-illini-theft-auto/0.1";

const outputFolder = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "textures");

async function getJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`${url} answered HTTP ${response.status}`);
  }
  return response.json();
}

async function download(url, destination) {
  if (existsSync(destination)) {
    return;
  }
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) {
    throw new Error(`${url} answered HTTP ${response.status}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  writeFileSync(destination, bytes);
  console.log(
    `  ${destination.slice(outputFolder.length + 1)} ${Math.round(bytes.length / 1024)} KB`,
  );
}

mkdirSync(outputFolder, { recursive: true });
console.log("Surfaces from Poly Haven…");
for (const [name, polyHavenName] of Object.entries(SURFACES)) {
  const files = await getJson(`${API}/files/${polyHavenName}`);
  mkdirSync(join(outputFolder, name), { recursive: true });
  for (const [map, fileName] of Object.entries(MAPS)) {
    const file = files[map]?.[SURFACE_RESOLUTION]?.jpg;
    if (!file) {
      throw new Error(`Poly Haven has no ${SURFACE_RESOLUTION} ${map} image for ${polyHavenName}`);
    }
    await download(file.url, join(outputFolder, name, fileName));
  }
}
console.log("Sky from Poly Haven…");
const skyFiles = await getJson(`${API}/files/${SKY}`);
await download(skyFiles.hdri[SKY_RESOLUTION].hdr.url, join(outputFolder, "sky.hdr"));
console.log("Done.");
