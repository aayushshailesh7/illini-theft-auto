/**
 * The frame rate, for the FPS counter: frames are counted over about half a second, so the
 * number holds still long enough to read, and coloured by how smooth that is.
 */

/** How long frames are counted over before the number changes. */
export const FRAME_WINDOW_MS = 500;

/** Smooth (50 frames a second or more), playable (30 to 49), or struggling (under 30). */
export type FrameRating = "good" | "fair" | "poor";

export function rateFrames(framesPerSecond: number): FrameRating {
  if (framesPerSecond >= 50) {
    return "good";
  }
  return framesPerSecond >= 30 ? "fair" : "poor";
}

/** Counts frames. `frame` is called once a frame with the time; it gives a reading every half second. */
export function createFrameMeter(windowMs = FRAME_WINDOW_MS) {
  let windowStart: number | null = null;
  let frames = 0;
  return {
    frame(now: number): { framesPerSecond: number; frameMs: number } | null {
      if (windowStart === null) {
        windowStart = now;
        return null;
      }
      frames += 1;
      const elapsed = now - windowStart;
      if (elapsed < windowMs) {
        return null;
      }
      const reading = { framesPerSecond: (frames * 1000) / elapsed, frameMs: elapsed / frames };
      windowStart = now;
      frames = 0;
      return reading;
    },
  };
}

/** How a stretch of frames went: the typical frame, the slow ones, and the worst. */
export interface FrameSummary {
  frames: number;
  framesPerSecond: number;
  /** The typical frame's time: half were quicker and half slower. */
  medianMs: number;
  /** Only one frame in twenty took longer than this. */
  slowMs: number;
  worstMs: number;
}

/** Sums up the time each of a stretch of frames took, in milliseconds. */
export function summarizeFrames(frameMs: number[]): FrameSummary {
  if (frameMs.length === 0) {
    return { frames: 0, framesPerSecond: 0, medianMs: 0, slowMs: 0, worstMs: 0 };
  }
  const sorted = [...frameMs].sort((a, b) => a - b);
  const at = (share: number): number =>
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
  const total = sorted.reduce((sum, ms) => sum + ms, 0);
  return {
    frames: sorted.length,
    framesPerSecond: total > 0 ? (sorted.length * 1000) / total : 0,
    medianMs: at(0.5),
    slowMs: at(0.95),
    worstMs: sorted[sorted.length - 1],
  };
}
