// Draws the game's title art as SVG, so it is sharp at any size:
//  - src/assets/title-scene.svg: campus at dusk, for the loading screen. Altgeld Hall's clock
//    tower, the Illini Union's dome, Green Street's towers and neon, Memorial Stadium, under a
//    sunset; a car drifting down a wet street, the player on foot, police lights far off.
//    Neon flickers, clouds drift, searchlights sweep.
//  - src/assets/title-logo.svg: the title on its own, for the menu, with a shine across it.
//  - docs/title-banner.svg: the two together, the full key-art banner.
// Then, if Google Chrome is installed, saves the banner as PNGs for the README and for
// sharing: docs/title-banner.png (1920 × 1080) and docs/social-preview.png (1280 × 640).
//
// Run with `npm run build:banner`. The art is the game's own design, not a copy of any
// existing game's cover or logo; every letter is drawn here, not set in a font, so the art
// looks the same on every device.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ORANGE = "#FF5F05";
const NAVY = "#13294B";
const INK = "#0b0a1a";
const WIDTH = 1920;
const HEIGHT = 1080;
const HORIZON = 712;
/** Where the street runs away to, right under Altgeld's clock tower. */
const VANISHING_EAST = 1000;
/** Where the road's edges reach the bottom of the picture. */
const ROAD_LEFT = -100;
const ROAD_RIGHT = 2100;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/** Random numbers from a seed, the same every time, so the art is the same on every build. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
const random = seeded(124);
const between = (low, high) => low + random() * (high - low);
const pick = (choices) => choices[Math.floor(random() * choices.length)];
const round = (value) => Math.round(value * 10) / 10;

/**
 * The title's letters, each drawn on a grid 160 tall: heavy, condensed and square-cut, with
 * chamfered corners. Counters (A's and O's holes) are cut out with the even-odd rule.
 */
const LETTERS = {
  I: { width: 40, d: "M6,0 H34 L40,6 V154 L34,160 H6 L0,154 V6 Z" },
  L: { width: 88, d: "M6,0 H38 V124 H88 V154 L82,160 H6 L0,154 V6 Z" },
  N: {
    width: 100,
    d: "M6,0 H40 L64,64 V0 H94 L100,6 V154 L94,160 H60 L36,96 V160 H6 L0,154 V6 Z",
  },
  T: { width: 100, d: "M6,0 H94 L100,6 V36 H67 V160 H33 V36 H0 V6 Z" },
  H: {
    width: 100,
    d: "M6,0 H36 V62 H64 V0 H94 L100,6 V154 L94,160 H64 V98 H36 V160 H6 L0,154 V6 Z",
  },
  E: { width: 88, d: "M6,0 H88 V34 H36 V62 H76 V96 H36 V126 H88 V160 H6 L0,154 V6 Z" },
  F: { width: 88, d: "M6,0 H88 V34 H36 V64 H76 V98 H36 V160 H6 L0,154 V6 Z" },
  A: {
    width: 100,
    d: "M30,0 H70 L100,154 L94,160 H68 L62,126 H38 L32,160 H6 L0,154 Z M44,96 H56 L50,52 Z",
  },
  U: { width: 100, d: "M6,0 H36 V126 H64 V0 H94 L100,6 V146 L86,160 H14 L0,146 V6 Z" },
  O: { width: 100, d: "M14,0 H86 L100,14 V146 L86,160 H14 L0,146 V14 Z M36,34 V126 H64 V34 Z" },
};
const LETTER_GAP = 12;
const WORD_GAP = 44;

/** A line of the title's letters as paths, and how wide it is on the letters' grid. */
function lettering(text, attributes = "") {
  let x = 0;
  const paths = [];
  for (const character of text) {
    if (character === " ") {
      x += WORD_GAP;
      continue;
    }
    const letter = LETTERS[character];
    paths.push(`<path ${attributes} transform="translate(${x} 0)" d="${letter.d}" />`);
    x += letter.width + LETTER_GAP;
  }
  return { markup: paths.join(""), width: x - LETTER_GAP };
}

const TOP_WORD = lettering("ILLINI");
const PLATE_WORDS = lettering("THEFT AUTO");
/** The navy plate under "ILLINI": as wide as it, with "THEFT AUTO" fitted inside. */
const PLATE_WIDTH = TOP_WORD.width + 24;
const PLATE_PADDING = 16;
const PLATE_TEXT_SCALE = (PLATE_WIDTH - 2 * 26) / PLATE_WORDS.width;
const PLATE_HEIGHT = 160 * PLATE_TEXT_SCALE + 2 * PLATE_PADDING;
const PLATE_TOP = 184;

/** The title's own definitions: the letters' faces, and their shapes for clipping the shine. */
function titleDefinitions() {
  return `
    <linearGradient id="orange-face" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffa062" />
      <stop offset="0.45" stop-color="${ORANGE}" />
      <stop offset="1" stop-color="#d84400" />
    </linearGradient>
    <linearGradient id="letter-face" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" />
      <stop offset="0.55" stop-color="#fff0de" />
      <stop offset="1" stop-color="#ffc79a" />
    </linearGradient>
    <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0" />
      <stop offset="0.5" stop-color="#fff" stop-opacity="0.9" />
      <stop offset="1" stop-color="#fff" stop-opacity="0" />
    </linearGradient>
    <clipPath id="letter-shapes">${lettering("ILLINI", 'clip-rule="evenodd"').markup}</clipPath>
    <clipPath id="letter-tops"><rect x="-20" y="-20" width="${TOP_WORD.width + 40}" height="34" /></clipPath>`;
}

/**
 * The title: "ILLINI" in huge Illini orange letters with a thick dark outline, a light rim
 * and a hard drop shadow, stacked over a navy plate with "THEFT AUTO" in the same letters.
 * About 480 wide and 300 tall.
 */
function title(x, y, scale, { shine = false } = {}) {
  const top = TOP_WORD.markup;
  const plateText = PLATE_WORDS.markup;
  const textX = (PLATE_WIDTH - PLATE_WORDS.width * PLATE_TEXT_SCALE) / 2;
  return `
  <g transform="translate(${x} ${y}) scale(${scale})">
    <g transform="skewX(-7)" fill-rule="evenodd">
      <g transform="translate(10 12)" fill="${INK}" opacity="0.85">${top}</g>
      <g fill="none" stroke="#fff1e0" stroke-width="22" stroke-linejoin="round" opacity="0.9">${top}</g>
      <g fill="url(#orange-face)" stroke="${INK}" stroke-width="12" stroke-linejoin="round"
         paint-order="stroke">${top}</g>
      <g fill="none" stroke="#ffd9b8" stroke-width="2.5" opacity="0.7" clip-path="url(#letter-tops)">${top}</g>
      ${shine ? `<g clip-path="url(#letter-shapes)"><rect class="shine" x="-160" y="-20" width="110" height="200" fill="url(#shine)" opacity="0.5" transform="skewX(-20)" /></g>` : ""}
    </g>
    <g transform="translate(-12 ${PLATE_TOP}) skewX(-7)">
      <rect x="7" y="9" width="${PLATE_WIDTH}" height="${round(PLATE_HEIGHT)}" rx="6" fill="${INK}" opacity="0.8" />
      <rect x="0" y="0" width="${PLATE_WIDTH}" height="${round(PLATE_HEIGHT)}" rx="6" fill="${NAVY}" stroke="${INK}" stroke-width="6" />
      <rect class="plate-glow" x="8" y="8" width="${PLATE_WIDTH - 16}" height="${round(PLATE_HEIGHT - 16)}" rx="3" fill="none" stroke="${ORANGE}" stroke-width="2.5" opacity="0.9" />
      <g transform="translate(${round(textX)} ${PLATE_PADDING}) scale(${round(PLATE_TEXT_SCALE * 1000) / 1000})" fill-rule="evenodd">
        <g transform="translate(6 8)" fill="${INK}" opacity="0.8">${plateText}</g>
        <g fill="url(#letter-face)" stroke="${INK}" stroke-width="12" stroke-linejoin="round" paint-order="stroke">${plateText}</g>
      </g>
    </g>
  </g>`;
}

/** A small square of grey noise, as a PNG, tiled over the art as film grain. */
function grainTile(size) {
  const rows = [];
  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(size + 1);
    for (let x = 0; x < size; x += 1) {
      row[x + 1] = Math.floor(random() * 256);
    }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // 8 bits per pixel
  header[9] = 0; // greyscale
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** The scene's animations. Only small things move, so the art is cheap to keep drawing. */
const SCENE_ANIMATIONS = `
  <style>
    .neon { animation: flicker 7s infinite steps(1); }
    .neon.late { animation-delay: -2.3s; animation-duration: 9s; }
    .cloud { animation: drift 70s ease-in-out infinite alternate; }
    .cloud.slow { animation-duration: 110s; animation-direction: alternate-reverse; }
    .searchlight { animation: sweep 9s ease-in-out infinite alternate; }
    .searchlight.second { animation-duration: 12s; animation-delay: -5s; }
    .police-red { animation: police 0.8s infinite steps(1); }
    .police-blue { animation: police 0.8s infinite steps(1); animation-delay: -0.4s; }
    .twinkle { animation: twinkle 2.6s ease-in-out infinite alternate; }
    @keyframes flicker { 0%, 100% { opacity: 1; } 41% { opacity: 0.3; } 42% { opacity: 1; } 43% { opacity: 0.45; } 44% { opacity: 1; } 78% { opacity: 0.75; } 79% { opacity: 1; } }
    @keyframes drift { from { transform: translateX(-70px); } to { transform: translateX(70px); } }
    @keyframes sweep { from { transform: rotate(-18deg); } to { transform: rotate(16deg); } }
    @keyframes police { 0% { opacity: 1; } 50% { opacity: 0.1; } }
    @keyframes twinkle { from { opacity: 0.2; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
  </style>`;

/** The logo's animations: a shine sweeping across the letters now and then, and the plate's neon. */
const LOGO_ANIMATIONS = `
  <style>
    .shine { animation: shine 7s ease-in-out infinite; animation-delay: 1.2s; }
    .plate-glow { animation: plate-flicker 9s infinite steps(1); }
    @keyframes shine { 0% { transform: skewX(-20deg) translateX(0); } 22%, 100% { transform: skewX(-20deg) translateX(760px); } }
    @keyframes plate-flicker { 0%, 100% { opacity: 0.9; } 61% { opacity: 0.25; } 62% { opacity: 0.9; } 63% { opacity: 0.4; } 64% { opacity: 0.9; } }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
  </style>`;

/** What the scene's drawing needs: gradients, glows and the grain. */
function sceneDefinitions() {
  return `
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="${HORIZON}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#07061a" />
      <stop offset="0.38" stop-color="#22114a" />
      <stop offset="0.62" stop-color="#5e2266" />
      <stop offset="0.8" stop-color="#b8433f" />
      <stop offset="0.93" stop-color="#f27a2c" />
      <stop offset="1" stop-color="#ffa040" />
    </linearGradient>
    <radialGradient id="sun-glow" cx="${VANISHING_EAST}" cy="${HORIZON}" r="640" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffc060" stop-opacity="0.75" />
      <stop offset="0.4" stop-color="#ff7a30" stop-opacity="0.3" />
      <stop offset="1" stop-color="#ff5a30" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="cloud-warm"><stop offset="0" stop-color="#ff9d70" stop-opacity="0.6" /><stop offset="1" stop-color="#ff9d70" stop-opacity="0" /></radialGradient>
    <radialGradient id="cloud-rose"><stop offset="0" stop-color="#c85a8c" stop-opacity="0.55" /><stop offset="1" stop-color="#c85a8c" stop-opacity="0" /></radialGradient>
    <radialGradient id="smoke"><stop offset="0" stop-color="#ece6f2" stop-opacity="0.7" /><stop offset="0.5" stop-color="#d8cce4" stop-opacity="0.3" /><stop offset="1" stop-color="#d8cce4" stop-opacity="0" /></radialGradient>
    <radialGradient id="lamp"><stop offset="0" stop-color="#ffe2a8" stop-opacity="0.9" /><stop offset="0.25" stop-color="#ffb760" stop-opacity="0.35" /><stop offset="1" stop-color="#ff9a40" stop-opacity="0" /></radialGradient>
    <radialGradient id="red-glow"><stop offset="0" stop-color="#ff3030" stop-opacity="0.9" /><stop offset="1" stop-color="#ff3030" stop-opacity="0" /></radialGradient>
    <radialGradient id="blue-glow"><stop offset="0" stop-color="#3070ff" stop-opacity="0.9" /><stop offset="1" stop-color="#3070ff" stop-opacity="0" /></radialGradient>
    <linearGradient id="road" x1="0" y1="${HORIZON}" x2="0" y2="${HEIGHT}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#5a2a3e" />
      <stop offset="0.08" stop-color="#22142c" />
      <stop offset="0.5" stop-color="#110c1a" />
      <stop offset="1" stop-color="#07060c" />
    </linearGradient>
    <linearGradient id="pavement" x1="0" y1="${HORIZON}" x2="0" y2="${HEIGHT}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#4a2a3c" />
      <stop offset="0.3" stop-color="#1e1626" />
      <stop offset="1" stop-color="#0e0b14" />
    </linearGradient>
    <linearGradient id="beam" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#fff3d6" stop-opacity="0.5" />
      <stop offset="1" stop-color="#fff3d6" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="headlight" x1="1" y1="0" x2="0" y2="0">
      <stop offset="0" stop-color="#fff8e4" stop-opacity="0.55" />
      <stop offset="1" stop-color="#fff8e4" stop-opacity="0" />
    </linearGradient>
    <linearGradient id="car-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#26283e" />
      <stop offset="0.5" stop-color="#121320" />
      <stop offset="1" stop-color="#07070d" />
    </linearGradient>
    <linearGradient id="car-glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff9a50" stop-opacity="0.8" />
      <stop offset="0.5" stop-color="#5a2a66" />
      <stop offset="1" stop-color="#1a1430" />
    </linearGradient>
    <radialGradient id="vignette" cx="0.5" cy="0.48" r="0.78"><stop offset="0.55" stop-color="#000" stop-opacity="0" /><stop offset="1" stop-color="#000" stop-opacity="0.72" /></radialGradient>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="5" result="blur" />
      <feMerge><feMergeNode in="blur" /><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
    </filter>
    <filter id="streak" x="-60%" y="-20%" width="220%" height="140%"><feGaussianBlur stdDeviation="6 3" /></filter>
    <linearGradient id="fade-down" x1="0" y1="${HORIZON}" x2="0" y2="${HEIGHT}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff" />
      <stop offset="0.75" stop-color="#fff" stop-opacity="0.25" />
      <stop offset="1" stop-color="#fff" stop-opacity="0" />
    </linearGradient>
    <pattern id="ripples" width="500" height="29" patternUnits="userSpaceOnUse">
      <path d="M0,4 H150 M230,4 H500 M70,13 H180 M260,13 H420 M0,22 H60 M140,22 H330" stroke="#000" stroke-width="2" opacity="0.45" />
    </pattern>
    <filter id="beam-soft" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="18" /></filter>
    <mask id="wet" maskUnits="userSpaceOnUse" x="0" y="${HORIZON}" width="${WIDTH}" height="${HEIGHT - HORIZON}">
      <rect x="0" y="${HORIZON}" width="${WIDTH}" height="${HEIGHT - HORIZON}" fill="url(#fade-down)" />
      <rect x="0" y="${HORIZON}" width="${WIDTH}" height="${HEIGHT - HORIZON}" fill="url(#ripples)" />
    </mask>
    <filter id="motion" x="-10%" y="-100%" width="120%" height="300%"><feGaussianBlur stdDeviation="8 1" /></filter>
    <pattern id="grain" width="128" height="128" patternUnits="userSpaceOnUse">
      <image href="${grainTile(128)}" width="128" height="128" />
    </pattern>`;
}

/** A dark block with a grid of windows, some lit warm, some cool, some pink. */
function litBlock(x, top, width, color, litShare, cell = 14) {
  let windows = "";
  for (let row = top + 12; row < HORIZON - 14; row += cell) {
    for (let column = x + 8; column < x + width - 10; column += cell * 0.8) {
      if (random() < litShare) {
        const tone = pick(["#ffd9a0", "#ffe8c4", "#ffcf8a", "#ffd9a0", "#bfe9ff", "#ffb0d8"]);
        windows += `<rect x="${round(column)}" y="${round(row)}" width="${round(cell * 0.42)}" height="${round(cell * 0.55)}" fill="${tone}" opacity="${round(between(0.5, 1))}" />`;
      }
    }
  }
  return `<rect x="${x}" y="${top}" width="${width}" height="${HORIZON - top}" fill="${color}" />${windows}`;
}

/** The sky: night overhead to sunset at the horizon, with stars, soft clouds and searchlights. */
function sky() {
  let stars = "";
  for (let star = 0; star < 170; star += 1) {
    const y = between(8, 460);
    const fade = Math.max(0, 1 - y / 520);
    stars += `<circle cx="${round(between(0, WIDTH))}" cy="${round(y)}" r="${round(between(0.6, 2))}" fill="#fff" opacity="${round(between(0.35, 0.95) * fade)}"${random() < 0.12 ? ' class="twinkle"' : ""} />`;
  }
  let clouds = "";
  for (let cloud = 0; cloud < 9; cloud += 1) {
    clouds += `<ellipse class="cloud${cloud % 2 ? " slow" : ""}" cx="${round(between(60, 1860))}" cy="${round(between(330, 600))}" rx="${round(between(200, 420))}" ry="${round(between(18, 40))}" fill="url(#${pick(["cloud-warm", "cloud-rose"])})" />`;
  }
  // Two searchlights at Memorial Stadium, sweeping slowly back and forth.
  const searchlight = (east, extra) =>
    `<path class="searchlight${extra}" style="transform-origin: ${east}px 480px" d="M${east - 8},480 L${east - 120},-40 L${east + 120},-40 L${east + 8},480 Z" fill="url(#beam)" />`;
  return `
    <rect width="${WIDTH}" height="${HORIZON + 2}" fill="url(#sky)" />
    <rect width="${WIDTH}" height="${HORIZON + 2}" fill="url(#sun-glow)" />
    ${stars}${clouds}
    <g opacity="0.55">${searchlight(1560, "")}${searchlight(1860, " second")}</g>`;
}

/** The skyline: the Union's dome, Altgeld's clock tower, Green Street's towers, the stadium. */
function skyline() {
  const dark = "#140c24";
  let far = "";
  for (let x = -20; x < WIDTH; x += between(40, 90)) {
    const height = between(30, 140);
    far += `<rect x="${round(x)}" y="${round(HORIZON - height)}" width="${round(between(40, 110))}" height="${round(height)}" />`;
  }
  // The Illini Union: a long Georgian front with a white cupola on top.
  const union = `
    <g fill="${dark}">
      <rect x="110" y="610" width="380" height="${HORIZON - 610}" />
      <path d="M100,612 L300,566 L500,612 Z" />
      <rect x="270" y="512" width="60" height="66" />
      <rect x="262" y="504" width="76" height="12" />
      <path d="M272,506 Q300,434 328,506 Z" />
      <rect x="297" y="404" width="6" height="44" />
    </g>
    <path d="M272,506 Q300,434 328,506" fill="none" stroke="#ffcf9a" stroke-width="2" opacity="0.6" />
    ${[278, 296, 314].map((x) => `<rect x="${x}" y="526" width="9" height="30" rx="4" fill="#ffc77a" opacity="0.8" />`).join("")}
    ${litBlock(124, 628, 352, dark, 0.32)}`;
  // Altgeld Hall: a long Romanesque hall, its square clock tower and steep pyramid roof lit.
  const altgeld = `
    <g fill="${dark}">
      <path d="M600,${HORIZON} V614 L650,580 H760 V600 H1000 V${HORIZON} Z" />
      <rect x="756" y="352" width="88" height="${HORIZON - 352}" />
      <rect x="750" y="452" width="100" height="12" />
      <path d="M748,358 L800,250 L852,358 Z" />
      <rect x="797" y="224" width="6" height="30" />
    </g>
    <path d="M748,358 L800,250 L852,358" fill="none" stroke="#ff9a5a" stroke-width="2" opacity="0.55" />
    <g class="neon late">
      <circle cx="800" cy="404" r="26" fill="#ffd28a" filter="url(#glow)" />
      <path d="M800,404 V384 M800,404 L814,411" stroke="${dark}" stroke-width="3.5" stroke-linecap="round" />
    </g>
    ${[772, 792, 812].map((x) => `<rect x="${x}" y="474" width="14" height="30" rx="7" fill="#ffb867" opacity="0.85" />`).join("")}
    ${litBlock(610, 618, 140, dark, 0.3)}
    ${litBlock(850, 612, 146, dark, 0.3)}`;
  // Green Street's towers, lit floor by floor, with neon down their sides and over the shops.
  let towers = "";
  for (const [x, top, width] of [
    [1050, 430, 120],
    [1180, 330, 150],
    [1340, 470, 110],
    [1458, 560, 70],
  ]) {
    towers += litBlock(x, top, width, "#110a20", 0.5, 16);
  }
  towers += `
    <rect class="neon" x="1180" y="322" width="150" height="9" fill="#05d9e8" filter="url(#glow)" />
    <rect class="neon" x="1162" y="420" width="13" height="160" rx="4" fill="#ff2a6d" filter="url(#glow)" />
    <rect class="neon late" x="1326" y="500" width="11" height="120" rx="4" fill="#05d9e8" filter="url(#glow)" />
    <rect class="neon" x="1076" y="636" width="84" height="22" rx="5" fill="none" stroke="#f9f871" stroke-width="4" filter="url(#glow)" />
    <rect class="neon late" x="1362" y="644" width="66" height="20" rx="5" fill="none" stroke="#ff2a6d" stroke-width="4" filter="url(#glow)" />`;
  // Memorial Stadium: a long colonnade, its arches lit from inside, floodlights above.
  let stadium = `<rect x="1530" y="592" width="400" height="${HORIZON - 592}" fill="${dark}" /><rect x="1530" y="584" width="400" height="14" fill="#1e1430" />`;
  for (let x = 1544; x < 1915; x += 34) {
    stadium += `<path d="M${x},${HORIZON - 6} V636 Q${x + 11},618 ${x + 22},636 V${HORIZON - 6} Z" fill="#ffb867" opacity="${round(between(0.4, 0.75))}" />`;
  }
  for (const x of [1560, 1860]) {
    stadium += `<rect x="${x - 4}" y="474" width="8" height="118" fill="${dark}" /><rect x="${x - 30}" y="462" width="60" height="16" rx="2" fill="#fff4d6" filter="url(#glow)" />`;
  }
  return `<g fill="#3a1d4a" opacity="0.7">${far}</g>${union}${altgeld}${towers}${stadium}`;
}

/** A point on the street, from the vanishing point (depth 0) out to the bottom edge (depth 1). */
function onStreet(east, depth) {
  return [
    round(VANISHING_EAST + (east - VANISHING_EAST) * depth),
    round(HORIZON + depth * (HEIGHT - HORIZON)),
  ];
}

/** The wet street running away to Altgeld: neon mirrored in it, lamps, police far off. */
function street() {
  const [leftFar, rightFar] = [onStreet(ROAD_LEFT, 0.02), onStreet(ROAD_RIGHT, 0.02)];
  const road = `M${onStreet(ROAD_LEFT, 0).join(",")} L${onStreet(ROAD_LEFT, 1).join(",")} L${onStreet(ROAD_RIGHT, 1).join(",")} L${onStreet(ROAD_RIGHT, 0).join(",")} Z`;
  const pavements = `
    <rect x="0" y="${HORIZON}" width="${WIDTH}" height="${HEIGHT - HORIZON}" fill="url(#pavement)" />
    <path d="${road}" fill="url(#road)" />
    <path d="M${leftFar.join(",")} L${onStreet(ROAD_LEFT, 1).join(",")}" stroke="#ffb27a" stroke-width="3" opacity="0.35" />
    <path d="M${rightFar.join(",")} L${onStreet(ROAD_RIGHT, 1).join(",")}" stroke="#ffb27a" stroke-width="3" opacity="0.35" />`;
  // Dashes down the middle of the road, longer and wider as they come nearer.
  let dashes = "";
  for (let start = 0.06; start < 1; start = start * 1.55 + 0.03) {
    const end = Math.min(1, start * 1.28 + 0.01);
    const [x0, y0] = onStreet(1080, start);
    const [x1, y1] = onStreet(1080, end);
    const half0 = 2 + start * 12;
    const half1 = 2 + end * 12;
    dashes += `<path d="M${x0 - half0},${y0} L${x0 + half0},${y0} L${x1 + half1},${y1} L${x1 - half1},${y1} Z" fill="#ffd166" opacity="0.55" />`;
  }
  // What the wet road mirrors: long soft streaks under each light, fading with distance and
  // broken up by ripples.
  const reflections = [
    [800, "#ffd28a", 30, 0.75],
    [1168, "#ff2a6d", 14, 0.9],
    [1255, "#05d9e8", 40, 0.45],
    [1331, "#05d9e8", 12, 0.85],
    [1118, "#f9f871", 56, 0.6],
    [1395, "#ff2a6d", 46, 0.7],
    [1560, "#fff4d6", 30, 0.5],
    [1860, "#fff4d6", 30, 0.5],
    [1720, "#ffb867", 260, 0.25],
    [300, "#ffc77a", 160, 0.2],
  ]
    .map(
      ([x, color, width, opacity]) =>
        `<path d="M${x - width / 2},${HORIZON + 2} H${x + width / 2} L${x + width * 0.9},${round(HORIZON + between(260, 360))} H${x - width * 0.9} Z" fill="${color}" opacity="${opacity}" />`,
    )
    .join("");
  // Street lamps down both sides of the road, smaller as they go away.
  let lamps = "";
  for (const depth of [0.12, 0.22, 0.4, 0.7]) {
    for (const side of [-1, 1]) {
      const [x, y] = onStreet(side < 0 ? ROAD_LEFT - 90 : ROAD_RIGHT + 90, depth);
      const height = 520 * depth;
      const arm = 60 * depth * -side;
      lamps += `
        <path d="M${x},${y} V${round(y - height)} h${round(arm)}" fill="none" stroke="#0c0912" stroke-width="${round(2 + depth * 9)}" />
        <circle cx="${round(x + arm)}" cy="${round(y - height + 4 * depth)}" r="${round(110 * depth)}" fill="url(#lamp)" />
        <ellipse cx="${round(x + arm * 1.4)}" cy="${round(y + 30 * depth)}" rx="${round(150 * depth)}" ry="${round(28 * depth)}" fill="url(#lamp)" opacity="0.5" />`;
    }
  }
  // Police far down the street: a car's red and blue lights flashing in turn, mirrored below.
  const police = `
    <g transform="translate(1032 716)">
      <rect x="-22" y="-12" width="44" height="14" rx="4" fill="#0a0810" />
      <circle class="police-red" cx="-8" cy="-14" r="44" fill="url(#red-glow)" />
      <circle class="police-blue" cx="8" cy="-14" r="44" fill="url(#blue-glow)" />
      <rect class="police-red" x="-14" y="6" width="10" height="90" fill="#ff3030" opacity="0.4" filter="url(#streak)" />
      <rect class="police-blue" x="4" y="6" width="10" height="90" fill="#3070ff" opacity="0.4" filter="url(#streak)" />
    </g>`;
  return `${pavements}<g mask="url(#wet)"><g filter="url(#streak)">${reflections}</g></g>${dashes}${lamps}${police}`;
}

/** The car's outline, nose to the left: low, wide and fast, wheel arches cut out underneath. */
const CAR_BODY =
  "M-210,30 L-216,8 Q-214,-6 -196,-10 L-84,-24 Q-50,-30 -28,-50 Q-10,-64 30,-67 L80,-66 Q120,-62 150,-40 L204,-30 Q214,-26 216,-10 L214,30 L172,30 A42,42 0 0 0 88,30 L-88,30 A42,42 0 0 0 -172,30 Z";

/** The car, drifting: headlights blazing, smoke and spray off the back wheels, skid marks behind. */
function car() {
  const wheel = (x) => `
    <circle cx="${x}" cy="32" r="35" fill="#060509" />
    <circle cx="${x}" cy="32" r="18" fill="#2c2c3a" stroke="#6a6a80" stroke-width="2" />
    <path d="M${x - 16},32 H${x + 16} M${x},16 V48 M${x - 11},21 L${x + 11},43 M${x + 11},21 L${x - 11},43" stroke="#16161f" stroke-width="3" />`;
  let streaks = "";
  for (let line = 0; line < 8; line += 1) {
    streaks += `<rect x="${round(between(200, 250))}" y="${round(-58 + line * 13)}" width="${round(between(160, 300))}" height="${round(between(2, 4))}" fill="#ffe0bd" opacity="${round(between(0.35, 0.75))}" />`;
  }
  let spray = "";
  for (let drop = 0; drop < 40; drop += 1) {
    const angle = between(-2.6, -0.6);
    const reach = between(40, 190);
    spray += `<circle cx="${round(130 + Math.cos(angle) * reach * -1)}" cy="${round(50 + Math.sin(angle) * reach * 0.5)}" r="${round(between(1, 3))}" fill="#e8eeff" opacity="${round(between(0.3, 0.8))}" />`;
  }
  return `
  <!-- Skid marks, arcing away behind the back wheels. -->
  <g fill="none" stroke="#020203" opacity="0.5" filter="url(#streak)">
    <path d="M1360,1010 Q1560,1000 1720,960 Q1830,930 1920,890" stroke-width="16" />
    <path d="M1300,1032 Q1520,1030 1700,990 Q1820,962 1920,930" stroke-width="18" />
  </g>
  <!-- Headlight beams, reaching away across the wet road: a wide soft cone and a brighter core. -->
  <g filter="url(#beam-soft)">
    <path d="M960,920 L200,760 L120,1080 L960,966 Z" fill="url(#headlight)" opacity="0.4" />
    <path d="M960,930 L380,850 L340,1010 L960,956 Z" fill="url(#headlight)" opacity="0.5" />
  </g>
  <ellipse cx="620" cy="975" rx="300" ry="42" fill="url(#lamp)" opacity="0.4" />
  <g transform="translate(1200 950) rotate(-4) scale(1.18)">
    <g filter="url(#motion)">${streaks}</g>
    <ellipse cx="0" cy="66" rx="250" ry="20" fill="#000" opacity="0.65" />
    <!-- Tyre smoke billowing off the back wheel. -->
    <circle cx="140" cy="40" r="70" fill="url(#smoke)" />
    <circle cx="170" cy="30" r="90" fill="url(#smoke)" />
    <circle cx="260" cy="0" r="140" fill="url(#smoke)" />
    <circle cx="390" cy="-40" r="180" fill="url(#smoke)" opacity="0.8" />
    <circle cx="520" cy="-90" r="200" fill="url(#smoke)" opacity="0.5" />
    ${spray}
    <!-- An orange rim of sunset along the top: the body drawn again, a little higher, beneath. -->
    <path d="${CAR_BODY}" transform="translate(0 -4)" fill="${ORANGE}" opacity="0.9" />
    <path d="${CAR_BODY}" fill="url(#car-body)" />
    <path d="M-22,-48 Q-6,-60 30,-61 L78,-60 Q108,-57 132,-40 Z" fill="url(#car-glass)" />
    <path d="M-150,-8 H170" stroke="${ORANGE}" stroke-width="3" opacity="0.8" />
    ${wheel(-130)}${wheel(130)}
    <ellipse cx="-206" cy="-2" rx="18" ry="9" fill="#fffbe8" filter="url(#glow)" />
    <rect x="200" y="-22" width="16" height="10" rx="2" fill="#ff2a2a" filter="url(#glow)" />
  </g>
  <!-- The car mirrored in the wet road, soft and faint. -->
  <g transform="translate(1200 1066) scale(1.18 -0.6) rotate(-4)" opacity="0.22" filter="url(#streak)">
    <path d="${CAR_BODY}" fill="#ff8a3d" />
  </g>`;
}

/** The player's outline from behind: hood up, hands in pockets, 132 wide and 304 tall. */
const PLAYER =
  "M0,0 C16,0 28,12 28,32 C28,42 26,50 24,54 C32,60 46,62 56,70 C64,78 66,100 66,130 L64,176 L52,190 L46,192 L44,240 L42,292 C46,296 50,300 46,304 L18,304 L16,292 L12,240 L4,200 L0,198 L-4,200 L-12,240 L-16,292 L-18,304 L-46,304 C-50,300 -46,296 -42,292 L-44,240 L-46,192 L-52,190 L-64,176 L-66,130 C-66,100 -64,78 -56,70 C-46,62 -32,60 -24,54 C-26,50 -28,42 -28,32 C-28,12 -16,0 0,0 Z";

/** The player, on foot on the pavement, watching the car: rimmed by the sunset, mirrored below. */
function player() {
  return `
  <g transform="translate(1790 736) scale(0.66)">
    <ellipse cx="-40" cy="304" rx="110" ry="14" fill="#000" opacity="0.6" />
    <path d="${PLAYER}" transform="translate(-4 -3)" fill="${ORANGE}" />
    <path d="${PLAYER}" fill="#06050c" />
    <path d="M-30,96 C-20,104 20,104 30,96" fill="none" stroke="#1c1828" stroke-width="3" />
    <g transform="translate(0 608) scale(1 -1)" opacity="0.2" filter="url(#streak)">
      <path d="${PLAYER}" fill="#ff9b5a" />
    </g>
  </g>`;
}

/** Film grain and a vignette over everything. */
function finish() {
  return `
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grain)" opacity="0.07" />
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#vignette)" />`;
}

/** The whole scene, without the title. */
function scene() {
  // The car sits a little up from the bottom, so a wide crop (the social preview) keeps its wheels.
  return `${sky()}${skyline()}${street()}<g transform="translate(0 -30)">${car()}</g>${player()}${finish()}`;
}

/** The scene alone, for the loading screen, where the menu shows the title over it. */
function sceneSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Campus at dusk: a car drifting down a wet, neon-lit street towards Altgeld Hall">
  ${SCENE_ANIMATIONS}
  <defs>${sceneDefinitions()}</defs>
  ${scene()}
</svg>
`;
}

/** The full banner: the scene with the title at the top left. */
function bannerSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illini Theft Auto">
  ${SCENE_ANIMATIONS}
  ${LOGO_ANIMATIONS}
  <defs>${sceneDefinitions()}${titleDefinitions()}</defs>
  ${scene()}
  ${title(120, 78, 1.1, { shine: true })}
</svg>
`;
}

/** The title on its own, for the menu. */
function logoSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-40 -18 534 ${round(PLATE_TOP + PLATE_HEIGHT + 34)}" role="img" aria-label="Illini Theft Auto">
  ${LOGO_ANIMATIONS}
  <defs>${titleDefinitions()}</defs>
  ${title(0, 0, 1, { shine: true })}
</svg>
`;
}

const assets = join(root, "src", "assets");
const docs = join(root, "docs");
mkdirSync(assets, { recursive: true });
mkdirSync(docs, { recursive: true });
writeFileSync(join(assets, "title-scene.svg"), sceneSvg());
writeFileSync(join(assets, "title-logo.svg"), logoSvg());
const bannerPath = join(docs, "title-banner.svg");
writeFileSync(bannerPath, bannerSvg());
console.log(
  "Wrote src/assets/title-scene.svg, src/assets/title-logo.svg and docs/title-banner.svg",
);

// Stills of the banner, for the README and for sharing, if Chrome is here to draw them.
if (existsSync(CHROME)) {
  for (const [name, width, height] of [
    ["title-banner.png", WIDTH, HEIGHT],
    ["social-preview.png", 1280, 640],
  ]) {
    execFileSync(
      CHROME,
      [
        "--headless=new",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        `--window-size=${width},${height}`,
        "--virtual-time-budget=3000",
        `--screenshot=${join(docs, name)}`,
        `file://${bannerPath}`,
      ],
      { stdio: "ignore" },
    );
    console.log(`Wrote docs/${name}`);
  }
} else {
  console.log("Google Chrome was not found, so no PNGs were made.");
}
