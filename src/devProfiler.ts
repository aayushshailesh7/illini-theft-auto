/**
 * The developer's profiler: stands the player at fixed spots and measures how the game runs
 * there, so a change can be judged by numbers taken the same way before and after. It is only
 * there while developing and in the browser tests' build; `npm run measure` drives it.
 */

import { summarizeFrames, type FrameSummary } from "./frameMeter";
import type { ViewCenter } from "./gameStage";
import { STARTING_HEADING, STARTING_SPOT } from "./places";
import type { Weather } from "./weather";
import type { RenderStats } from "./worldStage";

/** Where the game is measured: the three spots in Aayush's screenshots of 2026-11-09. */
export const PROFILE_SPOTS: { name: string; at: ViewCenter }[] = [
  { name: "Green Street", at: { position: STARTING_SPOT, heading: STARTING_HEADING } },
  // On the Quad's middle path, facing Foellinger Auditorium.
  { name: "Main Quad", at: { position: { lng: -88.2272, lat: 40.1078 }, heading: 180 } },
  // On the grass of the Quad, off the paths, facing the halls along its west side.
  { name: "Open lawn", at: { position: { lng: -88.2266, lat: 40.1071 }, heading: 270 } },
];

/** How long the crowd and traffic are given to fill in round a spot before measuring. */
const SETTLE_SECONDS = 6;
const MEASURE_SECONDS = 5;

export interface Measurement extends FrameSummary, RenderStats {
  spot: string;
  /**
   * The game's own work on a frame, typical and worst, in milliseconds. Frames reach the
   * screen in whole steps of its refresh, which hides small costs; this does not.
   */
  workMedianMs: number;
  workWorstMs: number;
}

export interface DevProfiler {
  spots: string[];
  /** Measures the frames of the next so many seconds, wherever the player is. */
  measure(seconds?: number, spot?: string): Promise<Measurement>;
  /** Stands the player at each spot in turn, in a weather, and measures there. */
  run(weather?: Weather): Promise<Measurement[]>;
}

export interface ProfilerHooks {
  renderStats(): RenderStats;
  frameWorkMs(): number;
  /** Stands the player, on foot, at a spot. */
  standAt(at: ViewCenter): void;
  setWeather(weather: Weather): void;
}

const wait = (seconds: number): Promise<void> =>
  new Promise((resolve) => window.setTimeout(resolve, seconds * 1000));

export function createDevProfiler(hooks: ProfilerHooks): DevProfiler {
  function measure(seconds = MEASURE_SECONDS, spot = "here"): Promise<Measurement> {
    return new Promise((resolve) => {
      const frameMs: number[] = [];
      const workMs: number[] = [];
      let last: number | null = null;
      let startedAt: number | null = null;
      const tick = (now: number): void => {
        if (last !== null) {
          frameMs.push(now - last);
          workMs.push(hooks.frameWorkMs());
        }
        last = now;
        startedAt ??= now;
        if (now - startedAt < seconds * 1000) {
          requestAnimationFrame(tick);
        } else {
          const work = summarizeFrames(workMs);
          resolve({
            spot,
            ...summarizeFrames(frameMs),
            ...hooks.renderStats(),
            workMedianMs: work.medianMs,
            workWorstMs: work.worstMs,
          });
        }
      };
      requestAnimationFrame(tick);
    });
  }

  return {
    spots: PROFILE_SPOTS.map((spot) => spot.name),
    measure,
    async run(weather = "neon") {
      hooks.setWeather(weather);
      const rows: Measurement[] = [];
      for (const spot of PROFILE_SPOTS) {
        hooks.standAt(spot.at);
        await wait(SETTLE_SECONDS);
        rows.push(await measure(MEASURE_SECONDS, spot.name));
      }
      console.table(rows);
      return rows;
    },
  };
}
