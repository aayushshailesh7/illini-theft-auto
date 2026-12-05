import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative asset paths, so the built app works from any folder on a web host.
  base: "./",
  // The tests in e2e/ play the real game in a browser, and Playwright runs those.
  test: {
    exclude: ["e2e/**", "node_modules/**"],
  },
  build: {
    // The 3D engine and the minimap's map library are each about 1 MB minified.
    chunkSizeWarningLimit: 2200,
  },
});
