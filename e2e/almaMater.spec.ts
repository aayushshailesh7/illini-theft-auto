import { expect, test, type Page } from "@playwright/test";

/**
 * The Alma Mater at Green and Wright, looked at from the plaza in front of her by day and by
 * night. Screenshots go to test-results/alma-mater/ for looking at.
 */
const STATUE = { lng: -88.2283981, lat: 40.1099161 };

async function lookAtStatue(page: Page, name: string, fromSouth = false): Promise<void> {
  await page.evaluate(
    ([statue, isFromSouth]) => {
      const hooks = window as unknown as {
        illiniTheftAutoStage: {
          viewFrom(
            from: { lng: number; lat: number },
            height: number,
            at: { lng: number; lat: number },
            atHeight: number,
          ): void;
        };
      };
      // Eleven metres north of her and a little west, at eye height, looking at her face.
      const north = (isFromSouth ? -9 : 11) / 111_320;
      hooks.illiniTheftAutoStage.viewFrom(
        { lng: statue.lng - 4 / 85_000, lat: statue.lat + north },
        1.8,
        statue,
        3.6,
      );
    },
    [STATUE, fromSouth] as const,
  );
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `test-results/alma-mater/${name}.png` });
}

async function setWeather(page: Page, weather: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.locator("[data-open=weather]").first().click();
  await page.locator(`[data-weather=${weather}]`).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
}

test("the Alma Mater stands in her plaza at Green and Wright, by day and by night", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await expect(page.locator("#start-driving")).toBeEnabled({ timeout: 120_000 });
  test.skip(
    !(await page.evaluate(() => "illiniTheftAutoStage" in window)),
    "Needs the game's test-only controls",
  );
  await page.locator("#start-walking").click();
  await expect(page.locator("#game-hud")).toBeVisible();
  for (const weather of ["sunny", "neon"]) {
    await setWeather(page, weather);
    await page.waitForTimeout(3000);
    await lookAtStatue(page, weather);
  }
  // From behind, in the afternoon sun: Learning and Labor clasping hands over the chair.
  await setWeather(page, "sunny");
  await page.waitForTimeout(3000);
  await lookAtStatue(page, "sunny-behind", true);
});
