import { CanvasTexture, SRGBColorSpace } from "three";

/** Made-up shop names for the signs over shopfronts. Any resemblance to real shops is chance. */
export const SHOP_NAMES = [
  "Brew Haven Coffee",
  "Neon Noodle",
  "Illini Bytes",
  "Quad Slice Pizza",
  "Green St Grind",
  "Midnight Ramen",
  "Cosmic Tacos",
  "Chrome Bagels",
  "Corn Belt Diner",
  "Byte & Brew",
  "Pixel Pho",
  "Prairie Books",
  "Hex Arcade",
  "Lucky Dumpling",
  "Static Records",
  "Vapor Tea",
  "Circuit Thrift",
  "Nova Juice",
  "Synth Sushi",
  "Taco Nexus",
  "Golden Wok",
  "Moonlight Bakery",
  "Grid Gym",
  "Holo Optics",
  "Kilowatt Kafe",
  "Night Owl Deli",
  "Glitch Gaming",
  "Red Line Burgers",
  "Cyber Cuts",
  "Bluebird Florist",
  "Saffron House",
  "Third Shift Coffee",
  "Electric Elm",
  "Wired Wings",
  "Mango Mood",
  "Polar Scoops",
  "Prairie Shawarma",
  "Bit Bazaar",
  "Lumen Lamps",
  "Velvet Vinyl",
  "Oak & Ember Grill",
  "Turbo Tea",
  "Hyperloop Bikes",
  "Sparrow Paper Co.",
  "Chrono Watches",
  "Quantum Cleaners",
  "Fern & Fig",
  "Zero-G Yoga",
  "Spice Circuit",
  "Copper Kettle",
  "Neon Pretzel",
  "Boba Bot",
  "Starlight Cinema",
  "Mosaic Market",
  "Arcadia Games",
  "Pulse Pharmacy",
  "Ion Phones",
  "Ember Pizza",
  "Cobalt Cafe",
  "Prism Print Shop",
  "Gridlock Grill",
  "Afterhours Arcade",
  "Laser Lanes",
  "Overclock Repair",
] as const;

/** Words on the upright signs that stick out from shopfronts, read top to bottom. */
export const BLADE_WORDS = [
  "BAR",
  "CAFE",
  "BOOKS",
  "PHONES",
  "PIZZA",
  "OPEN",
  "BOBA",
  "RAMEN",
  "ARCADE",
  "TACOS",
  "24 HR",
  "DELI",
  "VINYL",
  "GAMES",
  "LOUNGE",
  "SUSHI",
] as const;

/** Made-up companies for the big glowing billboards on towers. */
export const BILLBOARD_NAMES = [
  "KORVEX",
  "HELIX DYNAMICS",
  "SYNAPSE",
  "VOLTAIC",
  "ORBITAL FOODS",
  "NEURALINE",
  "QUANTA BANK",
  "SKYGRID",
] as const;

/**
 * Fonts in the browser's own collection, each with fallbacks for computers that lack it,
 * so signs look different from shop to shop without downloading any fonts.
 */
const FONTS = [
  "900 72px Impact, 'Arial Black', sans-serif",
  "italic 700 70px Georgia, 'Times New Roman', serif",
  "700 64px 'Courier New', Courier, monospace",
  "700 78px 'Brush Script MT', 'Segoe Script', cursive",
  "700 66px 'Trebuchet MS', Verdana, sans-serif",
  "700 62px Copperplate, 'Copperplate Gothic Light', serif",
  "800 70px Futura, 'Century Gothic', 'Avenir Next', sans-serif",
  "700 68px 'Marker Felt', 'Comic Sans MS', cursive",
  "400 74px Didot, 'Bodoni MT', serif",
  "700 66px 'American Typewriter', 'Rockwell', serif",
];
/** Sign boards by day, each with the colour its letters are painted. */
const BOARDS: [string, string][] = [
  ["#1b1f3b", "#f7d25c"],
  ["#7a1f24", "#fdf2e1"],
  ["#f2efe6", "#1d2f57"],
  ["#103a2e", "#e9d8a6"],
  ["#2b2b2b", "#ff6f59"],
  ["#e8b23a", "#2a1a0b"],
  ["#0e4d64", "#f4f4f4"],
  ["#3d1d4e", "#ffd6f2"],
];
/** The colours neon letters glow at night. */
export const NEON_COLORS = [
  "#ff2a6d",
  "#05d9e8",
  "#f9f871",
  "#7cff6b",
  "#d16ba5",
  "#ff9f1c",
  "#b388ff",
  "#00ffc8",
];

/** Signs are laid out in a grid on one big picture, this many across and down. */
export const SIGN_COLUMNS = 4;
export const SIGN_ROWS = 16;
const SIGN_WIDTH_PIXELS = 512;
const SIGN_HEIGHT_PIXELS = 128;
/** Upright signs are laid out on their own picture, eight across and two down. */
export const BLADE_COLUMNS = 8;
export const BLADE_ROWS = 2;
const BLADE_WIDTH_PIXELS = 96;
const BLADE_HEIGHT_PIXELS = 384;
/** Billboards are laid out on their own picture, two across and four down. */
export const BILLBOARD_COLUMNS = 2;
export const BILLBOARD_ROWS = 4;
const BILLBOARD_WIDTH_PIXELS = 512;
const BILLBOARD_HEIGHT_PIXELS = 256;

/** Where a sign's picture is on the big picture, as texture coordinates from 0 to 1. */
export function signArea(
  index: number,
  columns = SIGN_COLUMNS,
  rows = SIGN_ROWS,
): { left: number; right: number; bottom: number; top: number } {
  const tile = ((index % (columns * rows)) + columns * rows) % (columns * rows);
  const column = tile % columns;
  const row = Math.floor(tile / columns);
  // Row 0 is at the top of the picture, which is the top of the texture.
  return {
    left: column / columns,
    right: (column + 1) / columns,
    top: 1 - row / rows,
    bottom: 1 - (row + 1) / rows,
  };
}

/** Writes a line of text as large as fits in a box, centred. */
function fitText(
  context: CanvasRenderingContext2D,
  text: string,
  font: string,
  middleX: number,
  middleY: number,
  maxWidth: number,
): void {
  context.font = font;
  const width = context.measureText(text).width;
  const scale = Math.min(1, maxWidth / width);
  context.save();
  context.translate(middleX, middleY);
  context.scale(scale, scale);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, 0, 0);
  context.restore();
}

function texture(canvas: HTMLCanvasElement): CanvasTexture {
  const result = new CanvasTexture(canvas);
  result.colorSpace = SRGBColorSpace;
  result.anisotropy = 8;
  return result;
}

/**
 * Every shop sign, twice: as painted boards seen by day, and as the glowing neon letters
 * that light up at night, each on a black background so only the letters glow.
 */
export function createShopSigns(): { boards: CanvasTexture; neon: CanvasTexture } {
  const width = SIGN_COLUMNS * SIGN_WIDTH_PIXELS;
  const height = SIGN_ROWS * SIGN_HEIGHT_PIXELS;
  const boards = document.createElement("canvas");
  const neon = document.createElement("canvas");
  for (const canvas of [boards, neon]) {
    canvas.width = width;
    canvas.height = height;
  }
  const boardContext = boards.getContext("2d");
  const neonContext = neon.getContext("2d");
  if (boardContext && neonContext) {
    neonContext.fillStyle = "#000";
    neonContext.fillRect(0, 0, width, height);
    SHOP_NAMES.forEach((name, index) => {
      const x = (index % SIGN_COLUMNS) * SIGN_WIDTH_PIXELS;
      const y = Math.floor(index / SIGN_COLUMNS) * SIGN_HEIGHT_PIXELS;
      const font = FONTS[index % FONTS.length];
      const [board, paint] = BOARDS[(index * 3) % BOARDS.length];
      const middleX = x + SIGN_WIDTH_PIXELS / 2;
      const middleY = y + SIGN_HEIGHT_PIXELS / 2;
      boardContext.fillStyle = board;
      boardContext.fillRect(x, y, SIGN_WIDTH_PIXELS, SIGN_HEIGHT_PIXELS);
      boardContext.strokeStyle = paint;
      boardContext.lineWidth = 4;
      boardContext.strokeRect(x + 8, y + 8, SIGN_WIDTH_PIXELS - 16, SIGN_HEIGHT_PIXELS - 16);
      boardContext.fillStyle = paint;
      fitText(boardContext, name, font, middleX, middleY + 4, SIGN_WIDTH_PIXELS - 50);
      // Neon: a soft glow round each letter, then a bright core.
      const glow = NEON_COLORS[index % NEON_COLORS.length];
      neonContext.shadowColor = glow;
      neonContext.shadowBlur = 18;
      neonContext.fillStyle = glow;
      fitText(neonContext, name, font, middleX, middleY + 4, SIGN_WIDTH_PIXELS - 50);
      neonContext.shadowBlur = 0;
      neonContext.fillStyle = "#ffffff";
      neonContext.globalAlpha = 0.45;
      fitText(neonContext, name, font, middleX, middleY + 4, SIGN_WIDTH_PIXELS - 50);
      neonContext.globalAlpha = 1;
      neonContext.strokeStyle = glow;
      neonContext.lineWidth = 3;
      neonContext.strokeRect(x + 10, y + 10, SIGN_WIDTH_PIXELS - 20, SIGN_HEIGHT_PIXELS - 20);
    });
  }
  return { boards: texture(boards), neon: texture(neon) };
}

/**
 * The upright signs: a dark board with a coloured border and its word in neon letters, one
 * above the next. The same picture is their colour by day and their glow at night.
 */
export function createBladeSigns(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = BLADE_COLUMNS * BLADE_WIDTH_PIXELS;
  canvas.height = BLADE_ROWS * BLADE_HEIGHT_PIXELS;
  const context = canvas.getContext("2d");
  if (context) {
    BLADE_WORDS.forEach((word, index) => {
      const x = (index % BLADE_COLUMNS) * BLADE_WIDTH_PIXELS;
      const y = Math.floor(index / BLADE_COLUMNS) * BLADE_HEIGHT_PIXELS;
      const glow = NEON_COLORS[index % NEON_COLORS.length];
      context.fillStyle = "#0b0a12";
      context.fillRect(x, y, BLADE_WIDTH_PIXELS, BLADE_HEIGHT_PIXELS);
      context.shadowColor = glow;
      context.shadowBlur = 14;
      context.strokeStyle = glow;
      context.lineWidth = 5;
      context.strokeRect(x + 7, y + 7, BLADE_WIDTH_PIXELS - 14, BLADE_HEIGHT_PIXELS - 14);
      const letters = [...word.replace(" ", "")];
      const step = (BLADE_HEIGHT_PIXELS - 40) / Math.max(letters.length, 3);
      context.font = `900 ${Math.min(64, step * 0.95)}px Impact, 'Arial Black', sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      letters.forEach((letter, place) => {
        const letterY =
          y + 20 + step * (place + 0.5) + (BLADE_HEIGHT_PIXELS - 40 - step * letters.length) / 2;
        context.fillStyle = glow;
        context.fillText(letter, x + BLADE_WIDTH_PIXELS / 2, letterY);
        // A pale core in each tube, as lit neon has.
        context.shadowBlur = 0;
        context.globalAlpha = 0.5;
        context.fillStyle = "#ffffff";
        context.fillText(letter, x + BLADE_WIDTH_PIXELS / 2, letterY);
        context.globalAlpha = 1;
        context.shadowBlur = 14;
      });
      context.shadowBlur = 0;
    });
  }
  return texture(canvas);
}

/** The tower billboards: bold made-up company names in neon, with a stripe of colour. */
export function createBillboards(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = BILLBOARD_COLUMNS * BILLBOARD_WIDTH_PIXELS;
  canvas.height = BILLBOARD_ROWS * BILLBOARD_HEIGHT_PIXELS;
  const context = canvas.getContext("2d");
  if (context) {
    BILLBOARD_NAMES.forEach((name, index) => {
      const x = (index % BILLBOARD_COLUMNS) * BILLBOARD_WIDTH_PIXELS;
      const y = Math.floor(index / BILLBOARD_COLUMNS) * BILLBOARD_HEIGHT_PIXELS;
      const color = NEON_COLORS[(index * 3 + 1) % NEON_COLORS.length];
      const gradient = context.createLinearGradient(x, y, x + BILLBOARD_WIDTH_PIXELS, y);
      gradient.addColorStop(0, "#0b0618");
      gradient.addColorStop(1, "#1a0b2e");
      context.fillStyle = gradient;
      context.fillRect(x, y, BILLBOARD_WIDTH_PIXELS, BILLBOARD_HEIGHT_PIXELS);
      context.fillStyle = color;
      context.fillRect(x, y + BILLBOARD_HEIGHT_PIXELS - 26, BILLBOARD_WIDTH_PIXELS, 10);
      context.shadowColor = color;
      context.shadowBlur = 24;
      fitText(
        context,
        name,
        FONTS[(index * 7) % FONTS.length].replace(/\d+px/, "96px"),
        x + BILLBOARD_WIDTH_PIXELS / 2,
        y + BILLBOARD_HEIGHT_PIXELS / 2 - 8,
        BILLBOARD_WIDTH_PIXELS - 40,
      );
      context.shadowBlur = 0;
    });
  }
  return texture(canvas);
}

/** A carved name for a campus building: dark capitals cut into pale limestone. */
export function createNamePlate(name: string): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#e9e0cf";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#b9ad97";
    context.lineWidth = 6;
    context.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
    context.fillStyle = "#3b342b";
    fitText(
      context,
      name.toUpperCase(),
      "600 64px 'Trajan Pro', 'Times New Roman', Georgia, serif",
      canvas.width / 2,
      canvas.height / 2 + 4,
      canvas.width - 80,
    );
  }
  return texture(canvas);
}
