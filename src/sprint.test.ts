import { describe, expect, it } from "vitest";
import {
  canSprint,
  FULL_STAMINA,
  nextSprintAmount,
  nextStamina,
  STAMINA_TO_SPRINT_AGAIN,
  type Stamina,
} from "./sprint";

/** Steps stamina along for a while, a tenth of a second at a time. */
function after(stamina: Stamina, isSprinting: boolean, seconds: number): Stamina {
  let result = stamina;
  for (let step = 0; step < seconds * 10; step += 1) {
    result = nextStamina(result, isSprinting, 0.1);
  }
  return result;
}

describe("stamina", () => {
  it("drains while sprinting and runs out after a few seconds", () => {
    expect(after(FULL_STAMINA, true, 2).level).toBeLessThan(1);
    expect(after(FULL_STAMINA, true, 2).level).toBeGreaterThan(0);
    const spent = after(FULL_STAMINA, true, 8);
    expect(spent.level).toBe(0);
    expect(spent.isExhausted).toBe(true);
    expect(canSprint(spent)).toBe(false);
  });

  it("cannot sprint again until it has recovered a bit, then can", () => {
    const spent = after(FULL_STAMINA, true, 8);
    const littleRest = after(spent, false, 0.5);
    expect(littleRest.level).toBeGreaterThan(0);
    expect(canSprint(littleRest)).toBe(false);
    const rested = after(spent, false, 4);
    expect(rested.level).toBeGreaterThanOrEqual(STAMINA_TO_SPRINT_AGAIN);
    expect(canSprint(rested)).toBe(true);
  });

  it("refills to full and no further when not sprinting", () => {
    expect(after({ level: 0.5, isExhausted: false }, false, 30).level).toBe(1);
  });
});

describe("the sprint ramp", () => {
  it("builds up over a moment instead of jumping straight to full speed", () => {
    const first = nextSprintAmount(0, true, 1 / 60);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.2);
    let amount = 0;
    for (let frame = 0; frame < 120; frame += 1) {
      amount = nextSprintAmount(amount, true, 1 / 60);
    }
    expect(amount).toBe(1);
  });

  it("dies away again when sprinting stops", () => {
    expect(nextSprintAmount(1, false, 1 / 60)).toBeLessThan(1);
    expect(nextSprintAmount(1, false, 1 / 60)).toBeGreaterThan(0.8);
  });
});
