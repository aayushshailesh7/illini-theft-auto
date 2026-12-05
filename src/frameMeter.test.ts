import { describe, expect, it } from "vitest";
import { createFrameMeter, rateFrames, summarizeFrames } from "./frameMeter";

describe("the FPS counter", () => {
  it("reads 60 frames a second and about 16.7 ms a frame at 60 Hz, every half second", () => {
    const meter = createFrameMeter();
    const readings = [];
    for (let frame = 0; frame <= 120; frame += 1) {
      const reading = meter.frame(frame * (1000 / 60));
      if (reading) {
        readings.push(reading);
      }
    }
    // A reading every half second or so: three or four in two seconds.
    expect(readings.length).toBeGreaterThanOrEqual(3);
    expect(readings[0].framesPerSecond).toBeCloseTo(60, 0);
    expect(readings[0].frameMs).toBeCloseTo(16.7, 1);
  });

  it("is green, yellow or red by how smooth it is", () => {
    expect(rateFrames(60)).toBe("good");
    expect(rateFrames(50)).toBe("good");
    expect(rateFrames(35)).toBe("fair");
    expect(rateFrames(29)).toBe("poor");
  });
});

describe("summing up a stretch of frames", () => {
  it("gives the typical frame, the slow ones and the worst", () => {
    // Nineteen smooth frames and one long hitch.
    const frames = [...Array.from({ length: 19 }, () => 10), 110];
    const summary = summarizeFrames(frames);
    expect(summary.frames).toBe(20);
    expect(summary.medianMs).toBe(10);
    expect(summary.slowMs).toBe(110);
    expect(summary.worstMs).toBe(110);
    // 20 frames in 300 ms.
    expect(summary.framesPerSecond).toBeCloseTo(66.7, 1);
  });

  it("is all zeros for no frames at all", () => {
    expect(summarizeFrames([])).toEqual({
      frames: 0,
      framesPerSecond: 0,
      medianMs: 0,
      slowMs: 0,
      worstMs: 0,
    });
  });
});
