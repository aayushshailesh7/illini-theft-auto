import { describe, expect, it } from "vitest";
import {
  groundSpeed,
  hitWall,
  LIFT_OFF_ROTOR,
  parkedHeli,
  stepHeli,
  touchDown,
  type HeliControls,
  type HeliState,
} from "./heli";

const HANDS_OFF: HeliControls = { pitch: 0, roll: 0, yaw: 0, lift: 0, isEngineOn: true };

/** Flies for a number of seconds with the same controls, in small steps, over flat ground. */
function fly(state: HeliState, controls: HeliControls, seconds: number): HeliState {
  let flown = state;
  for (let time = 0; time < seconds; time += 1 / 60) {
    flown = touchDown(stepHeli(flown, controls, 1 / 60, flown.altitude), 0).state;
  }
  return flown;
}

/** In the air at 50 metres, rotor at full speed. */
const HOVERING: HeliState = { ...parkedHeli(0, 0, 50, 0), rotor: 1, isLanded: false };

describe("flying the helicopter", () => {
  it("cannot lift off until the rotor is up to speed", () => {
    const parked = parkedHeli(0, 0, 0, 0);
    const early = fly(parked, { ...HANDS_OFF, lift: 1 }, 1);
    expect(early.rotor).toBeLessThan(LIFT_OFF_ROTOR);
    expect(early.altitude).toBe(0);
    const later = fly(parked, { ...HANDS_OFF, lift: 1 }, 6);
    expect(later.altitude).toBeGreaterThan(5);
  });

  it("holds its height and stays put with hands off", () => {
    const hovered = fly(HOVERING, HANDS_OFF, 5);
    expect(Math.abs(hovered.altitude - 50)).toBeLessThan(0.5);
    expect(groundSpeed(hovered)).toBeLessThan(0.5);
  });

  it("picks up speed with the nose down, to a top speed", () => {
    const flown = fly(HOVERING, { ...HANDS_OFF, pitch: 1 }, 40);
    expect(groundSpeed(flown)).toBeGreaterThan(30);
    expect(groundSpeed(flown)).toBeLessThan(42);
    // Facing north, nose down, it goes north.
    expect(flown.north).toBeGreaterThan(100);
    expect(Math.abs(flown.east)).toBeLessThan(1);
  });

  it("levels out and slows down when let go, rather than stopping dead", () => {
    const fast = fly(HOVERING, { ...HANDS_OFF, pitch: 1 }, 30);
    const soon = fly(fast, HANDS_OFF, 1);
    expect(groundSpeed(soon)).toBeGreaterThan(groundSpeed(fast) * 0.6);
    const later = fly(fast, HANDS_OFF, 15);
    expect(groundSpeed(later)).toBeLessThan(groundSpeed(fast) * 0.3);
    expect(Math.abs(later.pitch)).toBeLessThan(1);
  });

  it("banks to slide sideways, and turns on the spot with the pedals", () => {
    const slid = fly(HOVERING, { ...HANDS_OFF, roll: 1 }, 5);
    expect(slid.east).toBeGreaterThan(5);
    const turned = fly(HOVERING, { ...HANDS_OFF, yaw: 1 }, 2);
    expect(turned.heading).toBeGreaterThan(60);
  });

  it("drops when the engine stops", () => {
    const fallen = fly(HOVERING, { ...HANDS_OFF, isEngineOn: false }, 6);
    expect(fallen.altitude).toBeLessThan(50);
  });
});

describe("landing and crashing", () => {
  it("eases off just above the ground, so coming straight down lands gently", () => {
    const landed = fly({ ...HOVERING, altitude: 30 }, { ...HANDS_OFF, lift: -1 }, 15);
    expect(landed.isLanded).toBe(true);
    expect(landed.damage).toBe(0);
  });

  it("lands without harm when slow and level", () => {
    const coming = {
      ...HOVERING,
      altitude: -0.03,
      velocity: [1, 0, -2] as [number, number, number],
    };
    const { state, impact } = touchDown(coming, 0);
    expect(state.isLanded).toBe(true);
    expect(impact.damage).toBe(0);
  });

  it("is damaged by a hard landing, and wrecked by a fall", () => {
    const hard = touchDown({ ...HOVERING, altitude: 0, velocity: [0, 0, -9] }, 0);
    expect(hard.impact.damage).toBeGreaterThan(0.2);
    expect(hard.impact.damage).toBeLessThan(1);
    const wrecked = touchDown({ ...HOVERING, altitude: 0, velocity: [0, 0, -20] }, 0);
    expect(wrecked.state.damage).toBe(1);
  });

  it("lands on a roof, at the roof's height", () => {
    const { state } = touchDown({ ...HOVERING, altitude: 17.9, velocity: [0, 0, -1] }, 18);
    expect(state.altitude).toBe(18);
    expect(state.isLanded).toBe(true);
  });

  it("bounces off a wall, wrecked if it was going fast", () => {
    const slow = hitWall({ ...HOVERING, velocity: [0, 4, 0] }, 0, -1);
    expect(slow.state.velocity[1]).toBeLessThan(0);
    expect(slow.state.damage).toBeLessThan(0.3);
    const fast = hitWall({ ...HOVERING, velocity: [0, 25, 0] }, 0, -1);
    expect(fast.state.damage).toBe(1);
  });
});
