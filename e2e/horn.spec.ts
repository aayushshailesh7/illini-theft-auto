import { expect, test, type Page } from "@playwright/test";

/** Opens the game and starts it from a main menu button, once the campus has loaded. */
async function startPlaying(page: Page, button: string, mode: RegExp): Promise<void> {
  await page.goto("/");
  await expect(page.locator(button)).toBeEnabled({ timeout: 60_000 });
  await page.locator(button).click();
  await expect(page.locator(".game-area")).toHaveClass(mode);
}

const honk = (page: Page) => page.locator("#honk-indicator");

/** Listens in on everything the game sends to the speakers, before the game starts. */
async function listenToSpeakers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as (...args: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) {
        const speakers = this.context as AudioContext & { listenerNode?: AnalyserNode };
        if (!speakers.listenerNode) {
          speakers.listenerNode = speakers.createAnalyser();
          (window as unknown as { heard: AnalyserNode }).heard = speakers.listenerNode;
          connect.call(speakers.listenerNode, speakers.destination);
        }
        connect.call(this, speakers.listenerNode);
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
  });
}

/** How loud the speakers are right now, from 0 for silence. */
function loudness(page: Page): Promise<number> {
  return page.evaluate(() => {
    const { heard } = window as unknown as { heard?: AnalyserNode };
    if (!heard) {
      return 0;
    }
    const samples = new Float32Array(heard.fftSize);
    heard.getFloatTimeDomainData(samples);
    return Math.max(...samples.map(Math.abs));
  });
}

test("holding H in the car honks until it is let go", async ({ page }) => {
  await startPlaying(page, "#start-driving", /driving/);
  await page.keyboard.down("KeyH");
  await expect(honk(page)).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(honk(page)).toBeVisible();
  await page.keyboard.up("KeyH");
  await expect(honk(page)).toBeHidden();
});

test("the horn really reaches the speakers, and goes quiet when let go", async ({ page }) => {
  await listenToSpeakers(page);
  await startPlaying(page, "#start-driving", /driving/);
  await page.keyboard.down("KeyH");
  await expect(honk(page)).toBeVisible();
  await expect.poll(() => loudness(page)).toBeGreaterThan(0.05);
  await page.keyboard.up("KeyH");
  await expect.poll(() => loudness(page)).toBeLessThan(0.01);
});

test("H on foot does nothing", async ({ page }) => {
  await startPlaying(page, "#start-walking", /walking/);
  await page.keyboard.down("KeyH");
  await page.waitForTimeout(500);
  await expect(honk(page)).toBeHidden();
  await page.keyboard.up("KeyH");
});

test("H in the pause menu does nothing, and opening the menu stops a honk", async ({ page }) => {
  await startPlaying(page, "#start-driving", /driving/);
  await page.keyboard.down("KeyH");
  await expect(honk(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#pause-menu")).toBeVisible();
  await expect(honk(page)).toBeHidden();
  await page.keyboard.up("KeyH");
  await page.keyboard.down("KeyH");
  await page.waitForTimeout(500);
  await expect(honk(page)).toBeHidden();
  await page.keyboard.up("KeyH");
});
