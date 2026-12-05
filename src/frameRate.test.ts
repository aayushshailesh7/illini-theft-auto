import { describe, expect, it } from "vitest";
import { createSharpnessJudge, LOWEST_SHARPNESS } from "./frameRate";

/** Feeds a judge frames of a given length for a while, and returns the changes it asked for. */
function run(
  judge: ReturnType<typeof createSharpnessJudge>,
  start: number,
  milliseconds: number,
  frameMs: (frame: number) => number,
  sharpness: { value: number },
): number[] {
  const changes: number[] = [];
  let now = start;
  for (let frame = 0; now < start + milliseconds; frame += 1) {
    const length = frameMs(frame);
    now += length;
    const change = judge.frame(now, length, sharpness.value);
    if (change !== null) {
      changes.push(change);
      sharpness.value = change;
    }
  }
  return changes;
}

describe("keeping the frame rate up", () => {
  it("draws fewer pixels when frames come slowly, but never too few", () => {
    const sharpness = { value: 1 };
    const changes = run(createSharpnessJudge(2), 0, 20000, () => 40, sharpness);
    expect(changes[0]).toBe(0.75);
    expect(sharpness.value).toBe(LOWEST_SHARPNESS);
  });

  it("is not swayed by an occasional very slow frame among fast ones", () => {
    // Regression: one-second stalls made it change every second, and each change stalled again.
    const sharpness = { value: 2 };
    const changes = run(
      createSharpnessJudge(2),
      0,
      20000,
      (frame) => (frame % 60 === 0 ? 1000 : 9),
      sharpness,
    );
    expect(changes).toEqual([]);
  });

  it("sharpens only after a long stretch of easy frames, and not past the screen", () => {
    const sharpness = { value: 1 };
    const judge = createSharpnessJudge(1.5);
    expect(run(judge, 0, 7000, () => 8, sharpness)).toEqual([]);
    const later = run(judge, 7000, 30000, () => 8, sharpness);
    expect(later).toEqual([1.25, 1.5]);
  });
});
