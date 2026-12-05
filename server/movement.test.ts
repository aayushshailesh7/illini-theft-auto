import { describe, expect, it } from "vitest";
import type { NetPose } from "../src/netSync.ts";
import { checkMove, MOVE_SLACK_METERS, PLACEMENT_EVERY_MS } from "./movement.ts";

const START: NetPose = {
  mode: "walking",
  lng: -88.23,
  lat: 40.11,
  altitude: 0,
  heading: 0,
  pitch: 0,
  roll: 0,
  speed: 0,
  action: "idle",
  rotor: 0,
  color: null,
  spawn: 0,
};
const north = (meters: number, from: NetPose = START): NetPose => ({
  ...from,
  lat: from.lat + meters / 111_320,
});
const last = { pose: START, at: 10_000 };

describe("checking that a move could really happen", () => {
  it("takes walking, sprinting and driving at their real speeds", () => {
    expect(checkMove(last, north(12), 11_000, -Infinity, false)).toBe("ok");
    expect(checkMove(last, { ...north(45), mode: "driving" }, 11_000, -Infinity, false)).toBe("ok");
  });

  it("refuses a walker crossing campus in a moment", () => {
    expect(checkMove(last, north(200), 10_500, -Infinity, false)).toBe("too-fast");
  });

  it("allows a little slack for updates arriving bunched together", () => {
    expect(checkMove(last, north(MOVE_SLACK_METERS - 1), 10_000, -Infinity, false)).toBe("ok");
  });

  it("allows falling off a roof", () => {
    const onRoof = { pose: { ...START, altitude: 30 }, at: 10_000 };
    expect(checkMove(onRoof, START, 11_000, -Infinity, false)).toBe("ok");
  });

  it("lets a respawn put the player somewhere new, but only now and then", () => {
    const respawned = { ...north(900), spawn: 1 };
    expect(checkMove(last, respawned, 11_000, -Infinity, false)).toBe("placement");
    expect(checkMove(last, respawned, 11_000, 11_000 - PLACEMENT_EVERY_MS / 2, false)).toBe(
      "too-fast",
    );
  });

  it("lets a player back from the menus start anywhere", () => {
    expect(checkMove(last, { ...north(900), mode: "flying" }, 11_000, -Infinity, true)).toBe(
      "placement",
    );
  });

  it("does not care where a player at the menus says they are", () => {
    expect(checkMove(last, { ...START, mode: "watching", lat: 0 }, 10_001, 10_000, false)).toBe(
      "ok",
    );
  });

  it("takes a player's first position as their start", () => {
    expect(checkMove(null, START, 10_000, -Infinity, false)).toBe("placement");
  });
});
