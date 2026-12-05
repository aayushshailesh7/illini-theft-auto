import { expect, test, type Page } from "@playwright/test";

/**
 * The Grainger Dash: J puts the car at the Illini Union with a clock running towards Grainger
 * Library, and running out of time puts it back at the Union with the clock full again.
 */

interface Pose {
  mode: string;
  lng: number;
  lat: number;
}

const ILLINI_UNION_DROP_OFF = { lng: -88.227193, lat: 40.110382 };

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

function metresFromUnion(at: Pose): number {
  const metresPerDegree = 111_320;
  const east =
    (at.lng - ILLINI_UNION_DROP_OFF.lng) *
    metresPerDegree *
    Math.cos((ILLINI_UNION_DROP_OFF.lat * Math.PI) / 180);
  const north = (at.lat - ILLINI_UNION_DROP_OFF.lat) * metresPerDegree;
  return Math.hypot(east, north);
}

test("J starts the Grainger Dash at the Union, and running out of time starts it again", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  await expect(page.locator("#start-driving")).toBeEnabled({ timeout: 60_000 });
  await page.locator("#start-driving").click();
  await expect(page.locator(".game-area")).toHaveClass(/driving/);

  await page.keyboard.press("KeyJ");
  const panel = page.locator("#hud-mission");
  await expect(panel).toContainText("Grainger Dash");
  await expect(panel).toContainText("To Grainger Engineering Library");
  await expect(panel.locator(".hud-clock")).toHaveText(/^1:1\d left$/);
  expect(metresFromUnion(await pose(page))).toBeLessThan(15);

  // Sitting still until the clock runs out puts the car back at the Union with a full clock.
  // (Driving off is left out: on Green Street the car soon hits someone and the police come.)
  const clock = panel.locator(".hud-clock");
  await expect(clock).toHaveText(/^0:0\d left$/, { timeout: 80_000 });
  await expect(clock).toHaveText(/^1:1\d left$/, { timeout: 15_000 });
  await expect(page.locator("#hud-mission")).toContainText("Grainger Dash");
  expect(metresFromUnion(await pose(page))).toBeLessThan(15);

  expect(errors).toEqual([]);
});

test("reaching Grainger Library finishes the Grainger Dash", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/");
  await expect(page.locator("#start-driving")).toBeEnabled({ timeout: 60_000 });
  await page.locator("#start-driving").click();
  await expect(page.locator(".game-area")).toHaveClass(/driving/);
  await page.keyboard.press("KeyJ");
  const panel = page.locator("#hud-mission");
  await expect(panel).toContainText("Grainger Dash");

  // Skips the drive itself, which would need steering through traffic: the car is moved, still
  // driving, to Grainger's drop-off on Springfield Avenue.
  await page.evaluate(() => {
    const { illiniTheftAutoGame } = window as unknown as {
      illiniTheftAutoGame: {
        start(mode: string, at: { position: { lng: number; lat: number }; heading: number }): void;
      };
    };
    illiniTheftAutoGame.start("driving", {
      position: { lng: -88.226862, lat: 40.11276 },
      heading: 90,
    });
  });
  await expect(panel).toContainText(/Grainger Dash done with \d:\d\d to spare\./);
  await expect(panel.locator(".hud-clock")).toHaveCount(0);

  expect(errors).toEqual([]);
});
