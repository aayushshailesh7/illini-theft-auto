import { expect, test, type Page } from "@playwright/test";

/**
 * A quick check that solo play still works end to end: the campus loads, the game starts from
 * the main menu, the player can drive and walk, and nothing throws an error along the way.
 */

interface Pose {
  mode: string;
  lng: number;
  lat: number;
  speed: number;
}

/** Collects every uncaught error the page throws, from before it loads. */
function watchForErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function startPlaying(page: Page, button: string, mode: RegExp): Promise<void> {
  await page.goto("/");
  await expect(page.locator(button)).toBeEnabled({ timeout: 60_000 });
  await page.locator(button).click();
  await expect(page.locator(".game-area")).toHaveClass(mode);
  await expect(page.locator("#game-hud")).toBeVisible();
}

/** Where the player is and how fast they are going, read from the game's test-only controls. */
function pose(page: Page): Promise<Pose> {
  return page.evaluate(() => {
    const { illiniTheftAutoGame } = window as unknown as {
      illiniTheftAutoGame: { snapshot(): Pose | null };
    };
    const snapshot = illiniTheftAutoGame.snapshot();
    if (!snapshot) {
      throw new Error("The game is not being played");
    }
    return snapshot;
  });
}

/** Metres between two poses, near enough over a short distance. */
function metresBetween(from: Pose, to: Pose): number {
  const metresPerDegree = 111_320;
  const east = (to.lng - from.lng) * metresPerDegree * Math.cos((from.lat * Math.PI) / 180);
  const north = (to.lat - from.lat) * metresPerDegree;
  return Math.hypot(east, north);
}

/** Holds a key for a while, as a player would. */
async function hold(page: Page, key: string, milliseconds: number): Promise<void> {
  await page.keyboard.down(key);
  await page.waitForTimeout(milliseconds);
  await page.keyboard.up(key);
}

/**
 * Holds W until the player has gone `metres` from where they started. It waits on distance
 * rather than a fixed time because the game runs slower when the computer is busy (as when
 * several browser tests draw the campus at once), and that must not fail the test.
 */
async function moveForward(page: Page, metres: number): Promise<void> {
  const start = await pose(page);
  await page.keyboard.down("KeyW");
  await expect
    .poll(async () => metresBetween(start, await pose(page)), { timeout: 20_000 })
    .toBeGreaterThan(metres);
  await page.keyboard.up("KeyW");
}

test("driving: W moves the car forward and the HUD shows the minimap", async ({ page }) => {
  const errors = watchForErrors(page);
  await startPlaying(page, "#start-driving", /driving/);
  await expect(page.locator("#minimap")).toBeVisible();

  expect((await pose(page)).mode).toBe("driving");
  await moveForward(page, 5);

  expect(errors).toEqual([]);
});

test("walking: W moves the player on foot", async ({ page }) => {
  const errors = watchForErrors(page);
  await startPlaying(page, "#start-walking", /walking/);

  expect((await pose(page)).mode).toBe("walking");
  await moveForward(page, 2);

  expect(errors).toEqual([]);
});

test("Esc pauses the game and Esc again carries on", async ({ page }) => {
  const errors = watchForErrors(page);
  await startPlaying(page, "#start-driving", /driving/);

  await page.keyboard.press("Escape");
  await expect(page.locator("#pause-menu")).toBeVisible();
  const paused = await pose(page);
  await hold(page, "KeyW", 1_000);
  expect(metresBetween(paused, await pose(page))).toBeLessThan(0.5);

  await page.keyboard.press("Escape");
  await expect(page.locator("#pause-menu")).toBeHidden();
  await expect(page.locator(".game-area")).toHaveClass(/driving/);

  expect(errors).toEqual([]);
});

test("M opens the map, a landmark sets a waypoint, and Backspace clears it", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#start-walking")).toBeEnabled({ timeout: 120_000 });
  await page.locator("#start-walking").click();
  await expect(page.locator(".game-area")).toHaveClass(/walking/);
  // Only the waypoint, never the landmarks, is named in the world while playing.
  await expect(page.locator(".place-label:visible")).toHaveCount(0);

  await page.keyboard.press("KeyM");
  await expect(page.locator("#big-map")).toBeVisible();
  await page.locator(".big-map-pin", { hasText: "Foellinger Auditorium" }).click();
  await expect(page.locator("#big-map-hint")).toContainText("Waypoint: Foellinger Auditorium");

  // Esc closes the map and goes straight back to play, not to the pause menu.
  await page.keyboard.press("Escape");
  await expect(page.locator("#big-map")).toBeHidden();
  await expect(page.locator("#pause-menu")).toBeHidden();
  await expect(page.locator(".waypoint-label")).toHaveText(/^Foellinger Auditorium · \d+ m$/);

  await page.keyboard.press("Backspace");
  await expect(page.locator(".waypoint-label")).toHaveCount(0);

  // Clicking the marked landmark a second time clears it too.
  await page.keyboard.press("KeyM");
  const pin = page.locator(".big-map-pin", { hasText: "Illini Union" });
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("KeyM");
  await expect(page.locator("#big-map")).toBeHidden();
});
