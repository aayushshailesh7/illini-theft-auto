import { describe, expect, it } from "vitest";
import type { NetPose } from "./netSync";
import { LOOKING_POSES_PER_SECOND, poseChange, shouldSendPose } from "./poseSending";

const STANDING: NetPose = {
  mode: "walking",
  lng: -88.2297,
  lat: 40.1103,
  altitude: 0,
  heading: 90,
  pitch: 0,
  roll: 0,
  speed: 0,
  action: "idle",
  rotor: 0,
  color: null,
  health: 100,
  spawn: 0,
};
/** About this many metres east of where STANDING is. */
const eastBy = (meters: number): NetPose => ({ ...STANDING, lng: STANDING.lng + meters / 85_200 });
const TICK = 1000 / 12;

describe("how much a pose has changed", () => {
  it("is nothing for a player standing still", () => {
    expect(poseChange(STANDING, { ...STANDING })).toBe("none");
  });

  it("is movement for a step, or a change of speed", () => {
    expect(poseChange(STANDING, eastBy(0.12))).toBe("move");
    expect(poseChange(STANDING, { ...STANDING, speed: 3 })).toBe("move");
  });

  it("is only looking round for a turn on the spot, a rotor or health coming back", () => {
    expect(poseChange(STANDING, { ...STANDING, heading: 100 })).toBe("look");
    expect(poseChange(STANDING, { ...STANDING, heading: 90.2 })).toBe("none");
    expect(poseChange({ ...STANDING, heading: 359.8 }, { ...STANDING, heading: 1 })).toBe("look");
    expect(poseChange(STANDING, { ...STANDING, rotor: 0.5 })).toBe("look");
    expect(poseChange({ ...STANDING, health: 60 }, { ...STANDING, health: 61 })).toBe("look");
  });

  it("is an event for getting into a car, a punch, a respawn or being knocked out", () => {
    expect(poseChange(STANDING, { ...STANDING, mode: "driving" })).toBe("event");
    expect(poseChange(STANDING, { ...STANDING, action: "punch" })).toBe("event");
    expect(poseChange(STANDING, { ...STANDING, spawn: 1 })).toBe("event");
    expect(poseChange(STANDING, { ...STANDING, health: 0 })).toBe("event");
  });
});

describe("sending only what is worth sending", () => {
  it("sends the first pose, whatever it is", () => {
    expect(shouldSendPose(null, STANDING, 0)).toBe(true);
  });

  it("sends nothing at all while a player stands still", () => {
    let sent = 0;
    let last = { pose: STANDING, at: 0 };
    for (let tick = 1; tick <= 120; tick += 1) {
      if (shouldSendPose(last, STANDING, tick * TICK)) {
        sent += 1;
        last = { pose: STANDING, at: tick * TICK };
      }
    }
    expect(sent).toBe(0);
  });

  it("sends every tick while moving, so other players see smooth movement", () => {
    let sent = 0;
    let last = { pose: STANDING, at: 0 };
    for (let tick = 1; tick <= 12; tick += 1) {
      const pose = eastBy(tick * 0.12);
      if (shouldSendPose(last, pose, tick * TICK)) {
        sent += 1;
        last = { pose, at: tick * TICK };
      }
    }
    expect(sent).toBe(12);
  });

  it("sends a third as often while only looking round", () => {
    let sent = 0;
    let last = { pose: STANDING, at: 0 };
    for (let tick = 1; tick <= 12; tick += 1) {
      const pose = { ...STANDING, heading: 90 + tick * 5 };
      if (shouldSendPose(last, pose, tick * TICK)) {
        sent += 1;
        last = { pose, at: tick * TICK };
      }
    }
    expect(sent).toBe(LOOKING_POSES_PER_SECOND);
  });

  it("sends a stop at once, so the others do not see the player carry on walking", () => {
    const walking = { ...eastBy(1), speed: 1.4, action: "walk" as const };
    const stopped = { ...eastBy(1), speed: 0, action: "idle" as const };
    expect(shouldSendPose({ pose: walking, at: 1000 }, stopped, 1001)).toBe(true);
  });

  it("sends an event at once, without waiting for the next tick", () => {
    expect(
      shouldSendPose({ pose: STANDING, at: 1000 }, { ...STANDING, action: "punch" }, 1001),
    ).toBe(true);
  });
});
