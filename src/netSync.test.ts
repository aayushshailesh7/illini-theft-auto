import { describe, expect, it } from "vitest";
import {
  BLEND_DELAY_MS,
  blendPose,
  cleanChat,
  cleanName,
  createPoseFollower,
  MOST_EXTRAPOLATION_MS,
  parseClientMessage,
  POSES_PER_SECOND,
  secureRandom,
  unavailableUntilText,
  type NetPose,
} from "./netSync";

const POSE: NetPose = {
  mode: "walking",
  lng: -88.23,
  lat: 40.11,
  altitude: 0,
  heading: 350,
  pitch: 0,
  roll: 0,
  speed: 0,
  action: "idle",
  rotor: 0,
  color: null,
};

describe("names and chat", () => {
  it("lose control characters and extra spaces, and are cut to length", () => {
    expect(cleanName("  Aayush \u0007  S  ")).toBe("Aayush S");
    expect(cleanName("x".repeat(40))).toHaveLength(16);
    expect(cleanName("   ")).toBeNull();
    expect(cleanChat("hello\nthere")).toBe("hello there");
  });
});

describe("messages from players", () => {
  it("are taken when well formed", () => {
    expect(parseClientMessage(JSON.stringify({ type: "join", name: " Sam " }))).toEqual({
      type: "join",
      name: "Sam",
      token: undefined,
    });
    expect(parseClientMessage(JSON.stringify({ type: "state", pose: POSE }))).toEqual({
      type: "state",
      pose: POSE,
    });
  });

  it("are refused when broken, out of range or unknown", () => {
    expect(parseClientMessage("not json")).toBeNull();
    expect(
      parseClientMessage(JSON.stringify({ type: "state", pose: { ...POSE, lat: 500 } })),
    ).toBeNull();
    expect(
      parseClientMessage(JSON.stringify({ type: "state", pose: { ...POSE, color: "red" } })),
    ).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "shout" }))).toBeNull();
    // Hosting and room codes are gone: there is one world.
    expect(parseClientMessage(JSON.stringify({ type: "host", name: "Sam" }))).toBeNull();
  });

  it("cap the damage of a hit", () => {
    expect(parseClientMessage(JSON.stringify({ type: "hit", target: "p2", damage: 999 }))).toEqual({
      type: "hit",
      target: "p2",
      damage: 50,
    });
  });
});

describe("smoothing other players' movement", () => {
  const moved = { ...POSE, lng: -88.2299, heading: 10 };
  const updates = [
    { at: 1000, pose: POSE },
    { at: 1100, pose: moved },
  ];

  it("glides between updates, turning the short way round", () => {
    const halfway = blendPose(updates, 1050);
    expect(halfway?.lng).toBeCloseTo(-88.22995, 6);
    expect(halfway?.heading).toBeCloseTo(0, 6);
  });

  it("holds still before the first update and after the last", () => {
    expect(blendPose(updates, 900)).toEqual(POSE);
    expect(blendPose(updates, 2000)).toEqual(moved);
    expect(blendPose([], 1000)).toBeNull();
  });

  it("does not glide across a jump to the other side of the map", () => {
    const far = { ...POSE, lng: -88.2, lat: 40.09 };
    const jumped = blendPose([updates[0], { at: 1100, pose: far }], 1080);
    expect(jumped).toEqual(far);
  });
});

describe("following another player through lag", () => {
  const METERS_PER_DEGREE_EAST = 111_320 * Math.cos((40.11 * Math.PI) / 180);
  const SPEED = 7;
  const START = 1_000_000;

  /** A player walking east at a steady pace, as they would report it at a moment. */
  function walkerAt(ms: number): NetPose {
    return {
      ...POSE,
      lng: POSE.lng + (SPEED * ms) / 1000 / METERS_PER_DEGREE_EAST,
      action: "walk",
      speed: SPEED,
      heading: 90,
      sentAt: START + ms,
    };
  }

  const eastOf = (pose: NetPose): number => (pose.lng - POSE.lng) * METERS_PER_DEGREE_EAST;

  /** Plays out deliveries frame by frame, and returns how far east the player is each frame. */
  function watch(deliveries: { pose: NetPose; arrivesAt: number }[], untilMs: number) {
    const follower = createPoseFollower();
    const frames: { at: number; east: number }[] = [];
    let next = 0;
    for (let now = 0; now <= untilMs; now += 16) {
      while (next < deliveries.length && deliveries[next].arrivesAt <= now) {
        follower.add(deliveries[next].pose, START + deliveries[next].arrivesAt);
        next += 1;
      }
      const shown = follower.poseAt(START + now);
      if (shown) {
        frames.push({ at: now, east: eastOf(shown) });
      }
    }
    return frames;
  }

  /** The most it moved in one frame, once it had started moving. */
  function biggestStep(frames: { east: number }[]): number {
    let biggest = 0;
    for (let index = 1; index < frames.length; index += 1) {
      biggest = Math.max(biggest, Math.abs(frames[index].east - frames[index - 1].east));
    }
    return biggest;
  }

  const EVERY_MS = 1000 / POSES_PER_SECOND;
  const steadyUpdates = (untilMs: number) => {
    const updates: { pose: NetPose; arrivesAt: number }[] = [];
    for (let sent = 0; sent <= untilMs; sent += EVERY_MS) {
      updates.push({ pose: walkerAt(sent), arrivesAt: sent + 30 });
    }
    return updates;
  };

  it("moves smoothly when updates arrive on time", () => {
    const frames = watch(steadyUpdates(2000), 2000);
    const oneFrameOfWalking = (SPEED * 16) / 1000;
    expect(biggestStep(frames)).toBeLessThan(oneFrameOfWalking * 1.5);
    // Never backwards.
    for (let index = 1; index < frames.length; index += 1) {
      expect(frames[index].east).toBeGreaterThanOrEqual(frames[index - 1].east - 1e-6);
    }
  });

  it("is not thrown by updates arriving unevenly", () => {
    let seed = 7;
    const jitter = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed % 100) as number;
    };
    let previous = 0;
    const uneven = steadyUpdates(3000).map(({ pose, arrivesAt }) => {
      previous = Math.max(previous, arrivesAt + jitter());
      return { pose, arrivesAt: previous };
    });
    const frames = watch(uneven, 3000);
    expect(biggestStep(frames)).toBeLessThan(((SPEED * 16) / 1000) * 1.5);
  });

  it("carries on for up to 250 ms when updates are late, then waits", () => {
    const follower = createPoseFollower();
    const updateCount = 12;
    for (let update = 0; update <= updateCount; update += 1) {
      follower.add(walkerAt(update * EVERY_MS), START + update * EVERY_MS + 1);
    }
    const lastSent = updateCount * EVERY_MS;
    const eastAtLateness = (late: number): number => {
      const shown = follower.poseAt(START + lastSent + 1 + BLEND_DELAY_MS + late);
      return shown ? eastOf(shown) : NaN;
    };
    const atLast = eastOf(walkerAt(lastSent));
    expect(eastAtLateness(100)).toBeCloseTo(atLast + SPEED * 0.1, 1);
    expect(eastAtLateness(MOST_EXTRAPOLATION_MS)).toBeCloseTo(
      atLast + (SPEED * MOST_EXTRAPOLATION_MS) / 1000,
      1,
    );
    // Beyond that it holds still, however long the wait.
    expect(eastAtLateness(900)).toBeCloseTo(eastAtLateness(MOST_EXTRAPOLATION_MS), 6);
    expect(eastAtLateness(10_000)).toBeCloseTo(eastAtLateness(MOST_EXTRAPOLATION_MS), 6);
  });

  it("does not carry on when the player was standing still", () => {
    const follower = createPoseFollower();
    follower.add({ ...POSE, sentAt: START }, START);
    follower.add({ ...POSE, sentAt: START + 83 }, START + 83);
    const shown = follower.poseAt(START + 5000);
    expect(shown && eastOf(shown)).toBeCloseTo(0, 6);
  });

  it("blends towards the player after a stall, instead of snapping", () => {
    // Nothing arrives for 800 ms, then everything from that time at once.
    const updates = steadyUpdates(3000).map(({ pose, arrivesAt }) => ({
      pose,
      arrivesAt: arrivesAt > 1000 && arrivesAt < 1800 ? 1800 : arrivesAt,
    }));
    const frames = watch(updates, 3000);
    // What is drawn jumps by less than a stride in any one frame, and never goes backwards.
    expect(biggestStep(frames)).toBeLessThan(1);
    for (let index = 1; index < frames.length; index += 1) {
      expect(frames[index].east).toBeGreaterThanOrEqual(frames[index - 1].east - 1e-6);
    }
    // And it has caught up within a moment: a second later it is right on the true path.
    const after = frames.find((frame) => frame.at >= 2800);
    const expected = (SPEED * ((after?.at ?? 0) - 30 - BLEND_DELAY_MS)) / 1000;
    expect(after?.east).toBeCloseTo(expected, 0);
  });

  it("shows no sudden change at the moment a late update arrives", () => {
    const follower = createPoseFollower();
    for (let sent = 0; sent <= 1000; sent += EVERY_MS) {
      follower.add(walkerAt(sent), START + sent);
    }
    const now = START + 2500;
    const before = follower.poseAt(now);
    follower.add(walkerAt(2400), now);
    const after = follower.poseAt(now);
    expect(before && after && Math.abs(eastOf(before) - eastOf(after))).toBeLessThan(0.001);
  });

  it("teleports on a respawn, even a short way, rather than gliding", () => {
    const follower = createPoseFollower();
    follower.add({ ...POSE, spawn: 1, sentAt: START }, START);
    follower.add({ ...POSE, spawn: 1, sentAt: START + 83 }, START + 83);
    const respawned = { ...POSE, lng: POSE.lng + 20 / METERS_PER_DEGREE_EAST, spawn: 2 };
    follower.add({ ...respawned, sentAt: START + 166 }, START + 166);
    const positions: number[] = [];
    for (let now = START + 166; now < START + 700; now += 16) {
      const shown = follower.poseAt(now);
      positions.push(shown ? eastOf(shown) : NaN);
    }
    // Only ever at the old spot or the new one, never in between.
    for (const east of positions) {
      expect(Math.min(Math.abs(east), Math.abs(east - 20))).toBeLessThan(0.01);
    }
    expect(positions[positions.length - 1]).toBeCloseTo(20, 2);
  });

  it("teleports on a very long jump, even after a stall", () => {
    const follower = createPoseFollower();
    for (let sent = 0; sent <= 500; sent += EVERY_MS) {
      follower.add(walkerAt(sent), START + sent);
    }
    const farAway = { ...walkerAt(3000), lng: POSE.lng + 1000 / METERS_PER_DEGREE_EAST };
    follower.add(farAway, START + 3000);
    follower.add({ ...farAway, sentAt: START + 3083 }, START + 3083);
    const shown = follower.poseAt(START + 3500);
    expect(shown && eastOf(shown)).toBeCloseTo(1000, 0);
    const moment = follower.poseAt(START + 3300);
    expect(moment && eastOf(moment)).toBeCloseTo(1000, 0);
  });

  it("switches at once between walking and driving", () => {
    const follower = createPoseFollower();
    follower.add({ ...POSE, sentAt: START }, START);
    follower.add({ ...POSE, sentAt: START + 83, mode: "driving" }, START + 83);
    expect(follower.poseAt(START + 1000)?.mode).toBe("driving");
  });
});

describe("when multiplayer is back after the daily allowance runs out", () => {
  it("says 6 pm Central in winter and 7 pm in summer: midnight UTC, in Illinois", () => {
    expect(unavailableUntilText(new Date("2026-11-05T15:00:00Z"))).toBe(
      "Multiplayer is unavailable until 6 pm Central.",
    );
    expect(unavailableUntilText(new Date("2026-07-01T15:00:00Z"))).toBe(
      "Multiplayer is unavailable until 7 pm Central.",
    );
  });

  it("means the coming reset, even a minute before it", () => {
    expect(unavailableUntilText(new Date("2026-11-05T23:59:00Z"))).toBe(
      "Multiplayer is unavailable until 6 pm Central.",
    );
  });
});

describe("messages and secrets", () => {
  it("refuses a message too big to be one the game sends, unread", () => {
    expect(parseClientMessage(JSON.stringify({ type: "chat", text: "x".repeat(20_000) }))).toBe(
      null,
    );
    expect(parseClientMessage(JSON.stringify({ type: "chat", text: "hi" }))).toEqual({
      type: "chat",
      text: "hi",
    });
  });

  it("makes unpredictable numbers between 0 and 1", () => {
    const numbers = Array.from({ length: 200 }, secureRandom);
    expect(numbers.every((number) => number >= 0 && number < 1)).toBe(true);
    expect(new Set(numbers).size).toBe(200);
  });
});
