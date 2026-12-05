/**
 * Keeps the game smooth on any computer by drawing fewer pixels when frames come too slowly,
 * and more again when there is plenty of time to spare. Everything stays in the picture; only
 * its sharpness changes.
 *
 * Changing sharpness rebuilds the buffers the picture is drawn into, which itself takes a
 * moment, so it is judged by the typical (median) frame over a couple of seconds, where one
 * slow frame cannot sway it, and it changes rarely: down at once when the game is slow, up
 * only after a long stretch of easy frames.
 */

/** Below this many frames per second the game draws fewer pixels. */
const SLOW_FRAMES_PER_SECOND = 45;
/** Above this, held for a long while, it draws more. */
const FAST_FRAMES_PER_SECOND = 75;
/** How long a stretch of frames is judged at a time, and the wait before sharpening again. */
const JUDGE_EVERY_MS = 2000;
const SHARPEN_AFTER_MS = 8000;
/** How much sharpness changes in one step, and the least it can drop to. */
const STEP = 0.25;
export const LOWEST_SHARPNESS = 0.75;

export interface SharpnessJudge {
  /** Notes one frame. Returns the sharpness to change to, or null to keep the current one. */
  frame(now: number, frameMs: number, current: number): number | null;
}

export function createSharpnessJudge(sharpest: number): SharpnessJudge {
  let frameTimes: number[] = [];
  let stretchStartedAt = -Infinity;
  let lastChangeAt = -Infinity;
  return {
    frame(now, frameMs, current) {
      if (stretchStartedAt === -Infinity) {
        // The first frame starts the clock for both the stretch and the wait to sharpen.
        stretchStartedAt = now;
        lastChangeAt = now;
      }
      frameTimes.push(frameMs);
      if (now - stretchStartedAt < JUDGE_EVERY_MS) {
        return null;
      }
      const sorted = [...frameTimes].sort((a, b) => a - b);
      const framesPerSecond = 1000 / Math.max(1, sorted[Math.floor(sorted.length / 2)]);
      frameTimes = [];
      stretchStartedAt = now;
      let next = current;
      if (framesPerSecond < SLOW_FRAMES_PER_SECOND) {
        next = Math.max(LOWEST_SHARPNESS, current - STEP);
      } else if (
        framesPerSecond > FAST_FRAMES_PER_SECOND &&
        now - lastChangeAt > SHARPEN_AFTER_MS
      ) {
        next = Math.min(sharpest, current + STEP);
      }
      if (next === current) {
        return null;
      }
      lastChangeAt = now;
      return next;
    },
  };
}
