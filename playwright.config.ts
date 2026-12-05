import { defineConfig } from "@playwright/test";

/**
 * Browser tests, against one of three set-ups:
 * - `npm run test:e2e`: the game's development server and the Node multiplayer server, as on a
 *   laptop. Every test runs.
 * - `npm run test:e2e:cloudflare`: the built game served by Cloudflare's own local version of
 *   its servers (wrangler dev), as hosted.
 * - `npm run test:e2e:live`: the game as it is hosted now, at E2E_BASE_URL or the usual address.
 * Against Cloudflare only the multiplayer tests run: the rest test the game itself, which is the
 * same either way.
 */
const target = process.env.E2E_TARGET ?? "laptop";
const isCloudflare = target === "cloudflare";
const LIVE_URL =
  process.env.E2E_BASE_URL ?? "https://illini-theft-auto.aayushshailesh5.workers.dev";
const baseURLs: Record<string, string> = {
  laptop: "http://localhost:5173",
  cloudflare: "http://localhost:8788",
  live: LIVE_URL,
};

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  ...(target === "laptop" ? {} : { testMatch: /multiplayer\.spec\.ts/ }),
  use: {
    baseURL: baseURLs[target],
    // The computer's own Chrome, so no separate browser needs downloading.
    channel: "chrome",
  },
  webServer:
    target === "live"
      ? []
      : isCloudflare
        ? [
            {
              command: "npm run preview:cloudflare",
              url: "http://localhost:8788/health",
              reuseExistingServer: true,
              timeout: 180_000,
            },
          ]
        : [
            {
              command: "npx vite --port 5173",
              url: "http://localhost:5173",
              reuseExistingServer: true,
            },
            {
              command: "npm run server",
              url: "http://localhost:8787/health",
              reuseExistingServer: true,
            },
          ],
});
