import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

/** Each campus takes a while to load, and these tests load two or three at once. */
const CAMPUS_LOADS_WITHIN_MS = 120_000;
test.setTimeout(300_000);

const chip = (page: Page) => page.locator("#online-chip");
const tag = (page: Page, name: string) => page.locator(".player-tag", { hasText: name });
const notice = (page: Page) => page.locator("#online-notice");

/**
 * A name nobody else in the world has: every test shares the one world, and players from the
 * test before can still be there for a few seconds, their places kept for reconnecting.
 */
function freshName(base: string): string {
  return `${base} ${Math.floor(100 + Math.random() * 900)}`;
}

/** Waits until the campus has loaded and the main menu can be used. */
async function loaded(page: Page): Promise<Page> {
  await expect(page.locator("#start-driving")).toBeEnabled({ timeout: CAMPUS_LOADS_WITHIN_MS });
  return page;
}

/** Every window opened by the test running, to close afterwards: each one keeps drawing. */
const openBrowsers: BrowserContext[] = [];

test.afterEach(async () => {
  await Promise.all(openBrowsers.splice(0).map((context) => context.close()));
});

/** A browser of its own, as a second person would have. */
async function openBrowser(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  openBrowsers.push(context);
  return context;
}

/** A window in a browser of its own. */
async function openWindow(browser: Browser): Promise<Page> {
  return openWindowIn(await openBrowser(browser));
}

/** Another window in the same browser, which shares saved settings but not its session. */
async function openWindowIn(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto("/");
  return loaded(page);
}

/** Plays online from the main menu: a name, then Play, and the player is out walking. */
async function goOnline(page: Page, name: string): Promise<void> {
  await page.locator("#start-online").click();
  await page.locator("#join-name").fill(name);
  await page.locator("#join-submit").click();
  await expect(chip(page)).toBeVisible();
  await expect(page.locator("#game-hud")).toBeVisible();
}

/** The names in the Tab list, read while Tab is held down. */
async function namesInTabList(page: Page): Promise<string[]> {
  await page.keyboard.down("Tab");
  await expect(page.locator("#player-list")).toBeVisible();
  const names = await page.locator("#player-list-items .player-name").allTextContents();
  await page.keyboard.up("Tab");
  await expect(page.locator("#player-list")).toBeHidden();
  return names;
}

/** The number of players online, as the chip at the top says it. */
async function countOnline(page: Page): Promise<number> {
  const text = (await chip(page).textContent()) ?? "";
  return Number(/(\d+) players? online/.exec(text)?.[1] ?? NaN);
}

/** Puts the player somewhere, with the game's test-only controls, as a respawn would. */
function standAt(page: Page, lng: number, lat: number, heading: number): Promise<void> {
  return page.evaluate(
    ([atLng, atLat, facing]) => {
      const game = (window as unknown as { illiniTheftAutoGame: { start: Function } })
        .illiniTheftAutoGame;
      game.start("walking", { position: { lng: atLng, lat: atLat }, heading: facing });
    },
    [lng, lat, heading],
  );
}

/** The server allows a player to be put somewhere new only every few seconds. */
const PLACEMENT_WAIT_MS = 3200;

/**
 * Stands two players eight metres apart in the middle of Green Street, facing each other, so
 * each has the other on screen whatever way they started facing.
 */
async function faceEachOther(first: Page, second: Page): Promise<void> {
  await first.waitForTimeout(PLACEMENT_WAIT_MS);
  const lat = 40.1103;
  const metersOfLongitude = 111_320 * Math.cos((lat * Math.PI) / 180);
  await standAt(first, -88.2297, lat, 270);
  await standAt(second, -88.2297 - 8 / metersOfLongitude, lat, 90);
}

/**
 * Whether the page has the game's test-only controls, which the hosted game leaves out; steps
 * that need them are skipped when testing the live site.
 */
const hasTestControls = (page: Page) =>
  page.evaluate(() => "illiniTheftAutoGame" in window && "illiniTheftAutoStage" in window);

/** Whether a WebSocket is the game's own, rather than the development server's. */
const isMultiplayer = (url: string) => new URL(url).pathname === "/ws";

/**
 * Before the page loads: the multiplayer server is made unreachable, wherever it is (on its
 * own port while developing, or the page's own address as hosted). The rest of the page works.
 */
async function withoutServer(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const RealWebSocket = window.WebSocket;
    window.WebSocket = class extends RealWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        const address = new URL(url);
        if (address.pathname === "/ws") {
          address.host = "localhost:8799";
        }
        super(address, protocols);
      }
    };
  });
}

test("no connection is made to the server for playing alone", async ({ page }) => {
  const sockets: string[] = [];
  page.on("websocket", (socket) => {
    if (isMultiplayer(socket.url())) {
      sockets.push(socket.url());
    }
  });
  await page.goto("/");
  await loaded(page);
  await expect(chip(page)).toBeHidden();
  await page.locator("#start-walking").click();
  await expect(page.locator("#game-hud")).toBeVisible();
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(800);
  await page.keyboard.up("KeyW");
  await expect(chip(page)).toBeHidden();
  expect(sockets).toEqual([]);
});

test("with no server running, Play online says so and the game still plays", async ({ page }) => {
  await withoutServer(page);
  await page.goto("/");
  await loaded(page);
  await page.locator("#start-online").click();
  await page.locator("#join-name").fill("Alone");
  await page.locator("#join-submit").click();
  await expect(page.locator("#join-status")).toHaveText(
    "The multiplayer server could not be reached.",
    { timeout: 15_000 },
  );
  await page.keyboard.press("Escape");
  await expect(chip(page)).toBeHidden();
  await page.locator("#start-driving").click();
  await expect(page.locator("#game-hud")).toBeVisible();
});

test("a used-up daily allowance says when multiplayer is back; single player still works", async ({
  page,
}) => {
  // What Cloudflare does once the free plan's daily requests are used up: it stops running the
  // server, so the connection fails, and answers with its own error 1027 instead.
  await withoutServer(page);
  await page.route("**/health", (route) =>
    route.fulfill({ status: 429, body: "error code: 1027" }),
  );
  await page.goto("/");
  await loaded(page);
  await page.locator("#start-online").click();
  await page.locator("#join-name").fill("Alone");
  await page.locator("#join-submit").click();
  await expect(page.locator("#join-status")).toHaveText(
    /^Multiplayer is unavailable until \d{1,2} (am|pm) Central\.$/,
    { timeout: 15_000 },
  );
  await expect(page.locator("#join-status")).toHaveClass(/is-error/);
  await page.keyboard.press("Escape");
  await page.locator("#start-walking").click();
  await expect(page.locator("#game-hud")).toBeVisible();
});

test("Play online needs only a name: rude names are refused, and a taken one is numbered", async ({
  browser,
}) => {
  const first = await openWindow(browser);
  const second = await openWindow(browser);
  const name = freshName("Twin");
  await goOnline(first, name);
  await expect(notice(first)).toContainText(`Online as ${name}.`);

  await second.locator("#start-online").click();
  await second.locator("#join-name").fill("F u c k");
  await second.locator("#join-submit").click();
  await expect(second.locator("#join-status")).toHaveText(
    "That name is not allowed. Pick another.",
  );
  await expect(chip(second)).toBeHidden();
  await second.locator("#join-name").fill(name);
  await second.locator("#join-submit").click();
  await expect(notice(second)).toContainText(`Online as ${name} 2.`);

  // Both see both, in the list Tab shows and in the count at the top.
  for (const page of [first, second]) {
    await expect
      .poll(() => namesInTabList(page))
      .toEqual(expect.arrayContaining([name, `${name} 2`]));
    expect(await countOnline(page)).toBeGreaterThanOrEqual(2);
  }
  await first.keyboard.down("Tab");
  await first.screenshot({ path: "test-results/multiplayer/player-list.png" });
  await first.keyboard.up("Tab");
});

test("two players see each other's name tags and see each other move", async ({ browser }) => {
  const first = await openWindow(browser);
  const second = await openWindow(browser);
  const [aayush, classmate] = [freshName("Aayush"), freshName("Classmate")];
  await goOnline(first, aayush);
  await goOnline(second, classmate);
  // Players start round the middle of Green Street facing it; with others still in the world
  // from earlier tests, two newcomers can start facing apart, so they are turned to each other.
  if (await hasTestControls(first)) {
    await faceEachOther(first, second);
  }
  await expect(tag(first, classmate)).toBeVisible({ timeout: 15_000 });
  await expect(tag(second, aayush)).toBeVisible({ timeout: 15_000 });
  await first.screenshot({ path: "test-results/multiplayer/host-street.png" });
  await second.screenshot({ path: "test-results/multiplayer/guest-street.png" });

  // The second player walks; the first sees their tag move, in many small steps.
  const before = await tag(first, classmate).evaluate((element) => element.style.transform);
  await second
    .locator("#world canvas")
    .first()
    .focus()
    .catch(() => {});
  await second.keyboard.down("KeyW");
  await first.waitForTimeout(1500);
  await second.keyboard.up("KeyW");
  await first.waitForTimeout(500);
  const after = await tag(first, classmate).evaluate((element) => element.style.transform);
  expect(after).not.toBe(before);

  // Each window from above, looking down on the two of them.
  for (const [page, shot] of [
    [first, "host-elevated"],
    [second, "guest-elevated"],
  ] as const) {
    if (!(await hasTestControls(page))) {
      break;
    }
    await page.evaluate(() => {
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
      hooks.illiniTheftAutoStage.viewFrom(
        { lng: -88.2292, lat: 40.1099 },
        32,
        { lng: -88.2297, lat: 40.1103 },
        0,
      );
    });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/multiplayer/${shot}.png` });
  }
});

test("only players near enough to see are sent: one across campus appears on coming close", async ({
  browser,
}) => {
  const first = await openWindow(browser);
  const second = await openWindow(browser);
  test.skip(!(await hasTestControls(second)), "Needs the game's test-only controls");
  const [here, there] = [freshName("Here"), freshName("There")];
  await goOnline(first, here);
  await goOnline(second, there);
  await faceEachOther(first, second);
  await expect(tag(first, there)).toBeVisible({ timeout: 15_000 });
  // Off to the Main Quad, about 450 m away: out of sight, so no longer drawn at all.
  await second.waitForTimeout(PLACEMENT_WAIT_MS);
  await standAt(second, -88.2272, 40.1065, 0);
  await expect(tag(first, there)).toHaveCount(0, { timeout: 15_000 });
  expect(await namesInTabList(first)).toContain(there);
  // Back on Green Street, near again: drawn again.
  await second.waitForTimeout(PLACEMENT_WAIT_MS);
  const spot = await first.evaluate(() =>
    (
      window as unknown as { illiniTheftAutoGame: { snapshot(): { lng: number; lat: number } } }
    ).illiniTheftAutoGame.snapshot(),
  );
  await standAt(second, spot.lng, spot.lat + 10 / 111_320, 180);
  await expect(tag(first, there)).toHaveCount(1, { timeout: 15_000 });
});

test("a refresh gets the same place back, and nobody sees a second copy", async ({ browser }) => {
  const first = await openWindow(browser);
  const second = await openWindow(browser);
  const [aayush, classmate] = [freshName("Aayush"), freshName("Classmate")];
  await goOnline(first, aayush);
  await goOnline(second, classmate);
  test.skip(!(await hasTestControls(first)), "Needs the game's test-only controls");
  await faceEachOther(first, second);
  await expect(tag(first, classmate)).toBeVisible({ timeout: 15_000 });
  const colorBefore = await tag(first, classmate).evaluate((element) =>
    element.style.getPropertyValue("--player-color"),
  );
  await second.reload();
  // Back in the world straight away, even before the campus has finished loading, as the
  // same player: listed once, by the same name, and never shown leaving.
  await expect(chip(second)).toBeVisible();
  await loaded(second);
  await expect(chip(second)).toContainText("online");
  const listed = await namesInTabList(first);
  expect(listed.filter((each) => each === classmate)).toHaveLength(1);
  expect(listed).not.toContain(`${classmate} 2`);

  // Out walking again: drawn once, never twice.
  await second.locator("#start-walking").click();
  await expect(tag(first, classmate)).toHaveCount(1, { timeout: 15_000 });
  await first.waitForTimeout(1000);
  await expect(tag(first, classmate)).toHaveCount(1);
  const colorAfter = await tag(first, classmate).evaluate((element) =>
    element.style.getPropertyValue("--player-color"),
  );
  expect(colorAfter).toBe(colorBefore);
  expect(await namesInTabList(first)).toEqual(expect.arrayContaining([aayush, classmate]));
});

test("three tabs in one browser are three players, and stay so after a refresh", async ({
  browser,
}) => {
  const context = await openBrowser(browser);
  const pages = [
    await openWindowIn(context),
    await openWindowIn(context),
    await openWindowIn(context),
  ];
  const names = [freshName("One"), freshName("Two"), freshName("Three")];
  for (const [index, page] of pages.entries()) {
    await goOnline(page, names[index]);
  }
  for (const page of pages) {
    await expect.poll(() => namesInTabList(page)).toEqual(expect.arrayContaining(names));
  }
  await pages[1].reload();
  await loaded(pages[1]);
  await pages[1].locator("#start-walking").click();
  for (const page of pages) {
    const listed = await namesInTabList(page);
    expect(listed).toEqual(expect.arrayContaining(names));
    expect(listed.filter((each) => each === names[1])).toHaveLength(1);
  }
});

test("going offline goes back to single player; going online from the pause menu stays put", async ({
  browser,
}) => {
  const first = await openWindow(browser);
  const second = await openWindow(browser);
  const [aayush, classmate] = [freshName("Aayush"), freshName("Classmate")];
  await goOnline(first, aayush);
  await goOnline(second, classmate);
  await expect(tag(first, classmate)).toBeVisible({ timeout: 15_000 });

  // Going offline from the chip while playing: the game carries on, alone.
  await chip(second).click();
  await expect(second.locator("#room-play")).toBeHidden();
  await expect(second.locator("#room-players")).toContainText(aayush);
  await second.locator("#room-leave").click();
  await expect(chip(second)).toBeHidden();
  await expect(notice(second)).toContainText("You went offline. Playing on your own now.");
  await second.locator("[data-page=main] [data-action=resume]").click();
  await expect(second.locator(".game-area")).not.toHaveClass(/is-paused/);
  await expect(tag(first, classmate)).toHaveCount(0);
  await expect.poll(() => namesInTabList(first)).not.toContain(classmate);

  // From the pause menu, going online again carries on without moving the player.
  const spot = () =>
    second.evaluate(() =>
      "illiniTheftAutoGame" in window
        ? (
            window as unknown as { illiniTheftAutoGame: { snapshot(): { lng: number } } }
          ).illiniTheftAutoGame.snapshot().lng
        : null,
    );
  const spotBefore = await spot();
  await second.keyboard.press("Escape");
  await second.locator("#pause-join").click();
  await second.locator("#join-submit").click();
  await expect(chip(second)).toBeVisible();
  await expect(second.locator(".game-area")).not.toHaveClass(/is-paused/);
  expect(await spot()).toBe(spotBefore);
});

test("a dropped connection says so, and comes back to the same place", async ({ browser }) => {
  const context = await openBrowser(browser);
  // Keeps hold of the connection to the multiplayer server, to drop it on purpose.
  await context.addInitScript(() => {
    const RealWebSocket = window.WebSocket;
    window.WebSocket = class extends RealWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        if (new URL(url).pathname === "/ws") {
          (window as unknown as { multiplayerSocket: WebSocket }).multiplayerSocket = this;
        }
      }
    };
  });
  const page = await openWindowIn(context);
  const other = await openWindow(browser);
  const [aayush, classmate] = [freshName("Aayush"), freshName("Classmate")];
  await goOnline(page, aayush);
  await goOnline(other, classmate);
  await expect(tag(other, aayush)).toBeVisible({ timeout: 15_000 });

  await page.evaluate(() =>
    (window as unknown as { multiplayerSocket: WebSocket }).multiplayerSocket.close(),
  );
  await expect(chip(page)).toContainText("Reconnecting");
  // Meanwhile, the other player sees them listed as reconnecting, and no longer drawn.
  await expect(tag(other, aayush)).toHaveCount(0);
  await other.keyboard.down("Tab");
  await expect(other.locator("#player-list-items .player-row", { hasText: aayush })).toContainText(
    "reconnecting",
  );
  await other.keyboard.up("Tab");
  await expect(chip(page)).toContainText("online", { timeout: 15_000 });
  await expect(notice(page)).toContainText("Back online.");
  await expect(tag(other, aayush)).toBeVisible({ timeout: 15_000 });
});

test("two players fight a duel to three knockouts, with the server keeping score", async ({
  browser,
}) => {
  const hostPage = await openWindow(browser);
  const guestPage = await openWindow(browser);
  test.skip(!(await hasTestControls(hostPage)), "Needs the game's test-only controls");
  const [aayush, bo] = [freshName("Aayush"), freshName("Bo")];
  await goOnline(hostPage, aayush);
  await goOnline(guestPage, bo);

  // Three metres apart on the Main Quad's open lawn, face to face. Both just started, so the
  // server is given its few seconds between placements first.
  await hostPage.waitForTimeout(PLACEMENT_WAIT_MS);
  const NORTH = 40.1071;
  await standAt(hostPage, -88.2266, NORTH, 180);
  await standAt(guestPage, -88.2266, NORTH - 3 / 111_320, 0);
  await expect(tag(hostPage, bo)).toBeVisible();

  // Looking at Bo, X challenges; Bo accepts with Y.
  await expect(hostPage.locator("#duel-prompt")).toHaveText(`X to challenge ${bo} to a duel`);
  await hostPage.keyboard.press("KeyX");
  await expect(guestPage.locator("#duel-prompt")).toContainText(`${aayush} challenges you`);
  await guestPage.keyboard.press("KeyY");
  await expect(hostPage.locator("#duel-score")).toHaveText(`You 0 · 0 ${bo} · first to 3`);
  await expect(hostPage.locator("#duel-countdown")).toHaveText("Fight!");

  // Aayush swings the energy blade until Bo is knocked out, three rounds running.
  await hostPage.keyboard.press("Digit3");
  for (let round = 1; round <= 3; round += 1) {
    await expect(async () => {
      await hostPage.keyboard.press("KeyQ");
      await expect(guestPage.locator("#end-screen")).toBeVisible({ timeout: 400 });
    }).toPass({ timeout: 20_000 });
    if (round < 3) {
      await expect(hostPage.locator("#duel-score")).toHaveText(
        `You ${round} · 0 ${bo} · first to 3`,
      );
      // Bo gets up where the duel began, and the next round counts down.
      await expect(guestPage.locator("#end-screen")).toBeHidden({ timeout: 15_000 });
      await expect(hostPage.locator("#duel-countdown")).toHaveText("Fight!", { timeout: 15_000 });
    }
  }
  await expect(hostPage.locator("#duel-result-title")).toHaveText("Duel won");
  await expect(hostPage.locator("#duel-result-note")).toHaveText(`3 to 0 against ${bo}.`);
  await expect(hostPage.locator("#duel-result-stats")).toContainText("1 duel won · 3 knockouts");
  await expect(guestPage.locator("#duel-result-title")).toHaveText("Duel lost");
});
