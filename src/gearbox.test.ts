import { describe, expect, it } from "vitest";
import { gearLabel, IDLE_RPM, IDLING, MOST_RPM, nextDrivetrain, type Drivetrain } from "./gearbox";

/** Drives for a while at a steady speed and pedal, a sixtieth of a second at a time. */
function settle(start: Drivetrain, speed: number, throttle: number): Drivetrain {
  let drivetrain = start;
  for (let frame = 0; frame < 120; frame += 1) {
    drivetrain = nextDrivetrain(drivetrain, speed, throttle, 1 / 60);
  }
  return drivetrain;
}

describe("the gearbox", () => {
  it("idles in neutral when standing still", () => {
    const idle = settle(IDLING, 0, 0);
    expect(gearLabel(idle.gear)).toBe("N");
    expect(idle.rpm).toBeCloseTo(IDLE_RPM, 0);
  });

  it("changes up through the gears as the car speeds up", () => {
    let drivetrain = IDLING;
    const gears: number[] = [];
    for (let speed = 1; speed <= 44; speed += 1) {
      drivetrain = settle(drivetrain, speed, 1);
      gears.push(drivetrain.gear);
    }
    expect(gears[0]).toBe(1);
    expect(gears[gears.length - 1]).toBe(6);
    // Never changes down while accelerating.
    expect(gears.every((gear, index) => index === 0 || gear >= gears[index - 1])).toBe(true);
  });

  it("drops the revs when it changes up", () => {
    const beforeShift = settle({ gear: 1, rpm: IDLE_RPM }, 7, 1);
    const afterShift = settle(beforeShift, 8.5, 1);
    expect(afterShift.gear).toBeGreaterThan(beforeShift.gear);
    expect(afterShift.rpm).toBeLessThan(beforeShift.rpm);
  });

  it("changes down as the car slows, and shows R when reversing", () => {
    const fast = settle(IDLING, 40, 1);
    const slow = settle(fast, 10, 0);
    expect(slow.gear).toBeLessThan(fast.gear);
    const reversing = settle(IDLING, -3, -1);
    expect(gearLabel(reversing.gear)).toBe("R");
  });

  it("never revs past the end of the dial", () => {
    expect(settle(IDLING, 46, 1).rpm).toBeLessThanOrEqual(MOST_RPM);
  });
});
