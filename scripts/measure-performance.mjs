/**
 * Measures how the game runs at three fixed spots (Green Street, the Main Quad and an open
 * lawn), in a real Chrome using this computer's graphics card, and how much swinging the
 * energy blade costs. Run it before and after a change to see what the change did:
 *
 *   npm run measure -- --label "after fixing the blade"
 *
 * It prints a table and adds it to docs/performance.md. Options: --weather neon|rainy|sunny|
 * winter (default neon), --quality low|medium|high (default medium), --headed to watch it,
 * --uncapped to let frames come faster than the screen's 60 a second (for comparing two
 * versions that both already reach 60), --no-log to print without writing the file.
 */

import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

/** The checkout this script belongs to: the code that is measured is always this one. */
const PROJECT_ROOT = fileURLToPath(new URL("..", import.meta.url));
/**
 * A port of its own, not the 5173 of `npm run dev`, so a game server left running from another
 * folder or an older session can never be measured by mistake.
 */
const MEASURE_PORT = 5199;
const GAME_URL = `http://localhost:${MEASURE_PORT}/`;
const LOG_PATH = `${PROJECT_ROOT}docs/performance.md`;
/** The size of the game in Aayush's screenshots, on a Retina screen. */
const VIEWPORT = { width: 1536, height: 784 };

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const has = (name) => args.includes(`--${name}`);
const label = option("label", "unlabelled");
const weather = option("weather", "neon");
const quality = option("quality", "medium");

async function isServing() {
  try {
    return (await fetch(GAME_URL)).ok;
  } catch {
    return false;
  }
}

/** The commit being measured, marked "+ changes" when files differ from it, for the log. */
function measuredVersion() {
  const git = (...gitArgs) => execFileSync("git", gitArgs, { cwd: PROJECT_ROOT }).toString().trim();
  try {
    const commit = git("rev-parse", "--short", "HEAD");
    const changed = git(
      "status",
      "--porcelain",
      "--",
      ".",
      ":!.claude-sessions",
      ":!docs/performance.md",
    );
    return changed ? `${commit} + changes` : commit;
  } catch {
    return "unknown version";
  }
}

/**
 * Starts a fresh game server from this checkout and waits for it. Its port must be free:
 * reusing whatever already answers there is how a measurement once timed the wrong code.
 * Returns how to stop it.
 */
async function startServer() {
  if (await isServing()) {
    throw new Error(
      `Something is already serving on port ${MEASURE_PORT}, so what it serves cannot be trusted ` +
        `to be this checkout. Stop it (lsof -iTCP:${MEASURE_PORT} shows which process) and run again.`,
    );
  }
  // Vite itself, not through npx, so stopping it really stops the server.
  const server = spawn(
    process.execPath,
    [
      `${PROJECT_ROOT}node_modules/vite/bin/vite.js`,
      "--port",
      String(MEASURE_PORT),
      "--strictPort",
    ],
    { cwd: PROJECT_ROOT, stdio: "ignore" },
  );
  let exited = false;
  server.on("exit", () => {
    exited = true;
  });
  for (let attempt = 0; attempt < 60 && !exited && !(await isServing()); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (exited || !(await isServing())) {
    server.kill();
    throw new Error(`The game server did not start on port ${MEASURE_PORT}.`);
  }
  return () => server.kill();
}

const version = measuredVersion();
const stopServer = await startServer();
let browser;
try {
  browser = await chromium.launch({
    channel: "chrome",
    headless: !has("headed"),
    args: [
      // Without these a headless Chrome draws in software, many times slower than the game is.
      "--use-angle=metal",
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      ...(has("uncapped") ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : []),
    ],
  });
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
  await context.addInitScript(
    ([chosenQuality]) => {
      // The picture's sharpness is fixed, so a slow run cannot hide by drawing fewer pixels.
      window.localStorage.setItem(
        "illini-theft-auto-settings",
        JSON.stringify({ quality: chosenQuality, sharpness: "fast", showFps: true, sound: false }),
      );
    },
    [quality],
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(GAME_URL);
  await page.locator("#start-walking:not(:disabled)").waitFor({ timeout: 120_000 });
  const graphicsCard = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  });

  const rows = await page.evaluate((chosen) => window.illiniTheftAutoProfiler.run(chosen), weather);

  // The energy blade, back on Green Street: empty hands first, then the blade swung over and over.
  const blade = await page.evaluate(async () => {
    const profiler = window.illiniTheftAutoProfiler;
    const press = (code) => window.dispatchEvent(new KeyboardEvent("keydown", { code }));
    window.illiniTheftAutoGame.start("walking", {
      position: { lng: -88.2297, lat: 40.1103 },
      heading: 270,
    });
    await new Promise((resolve) => setTimeout(resolve, 6000));
    press("Digit1");
    const hands = await profiler.measure(3, "Hands");
    // Picking the blade up is measured on its own: that is when shaders used to be built again.
    press("Digit3");
    const pickUp = await profiler.measure(1.5, "Energy blade: picking it up");
    const swinging = window.setInterval(() => press("KeyQ"), 300);
    const swings = await profiler.measure(4, "Energy blade: swinging");
    window.clearInterval(swinging);
    press("Digit1");
    return [hands, pickUp, swings];
  });

  const all = [...rows, ...blade];
  const table = [
    "| Spot | FPS | Typical frame | Worst frame | Game's work, typical | Game's work, worst | Draw calls | Triangles | Lights | Shaders |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...all.map(
      (row) =>
        `| ${row.spot} | ${row.framesPerSecond.toFixed(0)} | ${row.medianMs.toFixed(1)} ms | ${row.worstMs.toFixed(1)} ms | ${row.workMedianMs.toFixed(1)} ms | ${row.workWorstMs.toFixed(1)} ms | ${row.drawCalls} | ${(row.triangles / 1e6).toFixed(2)}M | ${row.lights} | ${row.shaders} |`,
    ),
  ].join("\n");
  const when = new Date().toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" });
  const heading = `## ${when} · ${label}`;
  const setup = `${version}: ${weather} weather, ${quality} quality, ${VIEWPORT.width}×${VIEWPORT.height} at 1 picture pixel per page pixel${has("uncapped") ? ", frame rate uncapped" : ""}. ${graphicsCard}`;
  console.log(`\n${heading}\n\n${setup}\n\n${table}\n`);
  if (errors.length > 0) {
    console.log(`Errors on the page:\n${[...new Set(errors)].join("\n")}`);
  }
  if (!has("no-log")) {
    if (!existsSync(LOG_PATH)) {
      writeFileSync(
        LOG_PATH,
        "# Performance log\n\nWritten by `npm run measure` (scripts/measure-performance.mjs): the same three spots, measured the same way each time, newest last.\n",
      );
    }
    appendFileSync(LOG_PATH, `\n${heading}\n\n${setup}\n\n${table}\n`);
  }
} finally {
  await browser?.close();
  stopServer();
}
