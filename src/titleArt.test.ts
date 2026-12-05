import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The title art, drawn by scripts/build-banner.mjs, and the page that shows it. */
const ART = ["src/assets/title-scene.svg", "src/assets/title-logo.svg", "docs/title-banner.svg"];
const page = readFileSync("index.html", "utf8");

describe("title art", () => {
  it.each(ART)(
    "%s loads nothing from the internet, so it shows as an image and offline",
    (path) => {
      const svg = readFileSync(path, "utf8");
      // The only web address allowed is SVG's own namespace, which is a name, not a download.
      const addresses = svg.match(/https?:\/\/[^"')\s]+/g) ?? [];
      expect(addresses.filter((address) => address !== "http://www.w3.org/2000/svg")).toEqual([]);
      expect(svg).not.toMatch(/@import|font-family/);
    },
  );

  it.each(ART)("%s scales to any size and has a description for screen readers", (path) => {
    const svg = readFileSync(path, "utf8");
    expect(svg).toMatch(/<svg [^>]*viewBox="[-\d. ]+"/);
    expect(svg).toMatch(/<svg [^>]*aria-label="[^"]+"/);
  });

  it("keeps still for people who ask for less motion", () => {
    for (const path of ART) {
      expect(readFileSync(path, "utf8")).toContain("prefers-reduced-motion: reduce");
    }
  });

  it("is on the page: the scene behind the loading menu and the logo as its title", () => {
    expect(page).toContain('src="./src/assets/title-scene.svg"');
    expect(page).toMatch(
      /<h1 class="start-title">\s*<img src="\.\/src\/assets\/title-logo\.svg" alt="Illini Theft Auto"/,
    );
  });
});
