import { expect, test, type Page } from "@playwright/test";

/** Opens the game and waits until the campus has loaded and the main menu can be used. */
async function openMainMenu(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator("#start-driving")).toBeEnabled({ timeout: 60_000 });
}

async function expectOnlyMainMenu(page: Page): Promise<void> {
  await expect(page.locator("#start-settings")).toBeVisible();
  await expect(page.locator("#start-screen")).not.toHaveClass(/is-away/);
  await expect(page.locator("#pause-menu")).toBeHidden();
  await expect(page.locator("#settings-title")).toBeHidden();
}

test("Esc on Settings returns to only the main menu", async ({ page }) => {
  await openMainMenu(page);
  await page.locator("#start-settings").click();
  await expect(page.locator("#settings-title")).toBeVisible();
  await page.keyboard.press("Escape");
  await expectOnlyMainMenu(page);
});

test("a setting changed before Esc is still there on reopening Settings", async ({ page }) => {
  await openMainMenu(page);
  await page.locator("#start-settings").click();
  await expect(page.locator("#setting-labels")).toBeChecked();
  await page.locator("#setting-labels").click();
  await page.keyboard.press("Escape");
  await page.locator("#start-settings").click();
  await expect(page.locator("#setting-labels")).not.toBeChecked();
});

test("Esc on the main menu does nothing: no blank screen and no game starting", async ({
  page,
}) => {
  await openMainMenu(page);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expectOnlyMainMenu(page);
  await expect(page.locator(".game-area")).not.toHaveClass(/playing/);
});
