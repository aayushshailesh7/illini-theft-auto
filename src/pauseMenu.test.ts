import { describe, expect, it } from "vitest";
import { backFrom, DEFAULT_SETTINGS, readSettings } from "./pauseMenu";

describe("saved settings", () => {
  it("reads back what was saved", () => {
    const saved = JSON.stringify({
      quality: "high",
      glow: false,
      labels: true,
      sharpness: "fast",
      sound: false,
      showFps: true,
    });
    expect(readSettings(saved)).toEqual({
      quality: "high",
      glow: false,
      labels: true,
      sharpness: "fast",
      sound: false,
      showFps: true,
    });
  });

  it("keeps the defaults for anything missing, damaged or unknown", () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings("not json")).toEqual(DEFAULT_SETTINGS);
    expect(readSettings(JSON.stringify({ glow: "yes", sharpness: "ultra" }))).toEqual(
      DEFAULT_SETTINGS,
    );
  });
});

describe("going back in the menu", () => {
  it("returns from Settings or Controls to the pause list when opened in play", () => {
    expect(backFrom("settings", false)).toBe("main");
    expect(backFrom("controls", false)).toBe("main");
    expect(backFrom("weather", false)).toBe("main");
  });

  it("cancels quitting back to the pause list", () => {
    expect(backFrom("quit", false)).toBe("main");
  });

  it("returns to the start screen when Settings or Controls was opened from it", () => {
    expect(backFrom("settings", true)).toBe("closed");
    expect(backFrom("controls", true)).toBe("closed");
  });

  it("closes the menu, back to the game, from the pause list", () => {
    expect(backFrom("main", false)).toBe("closed");
  });
});
