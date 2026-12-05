import {
  advanceRun,
  CAMPAIGN,
  isRightMode,
  readProgress,
  secondsLeft,
  startRun,
  type MissionRun,
} from "./campaign";
import { playCutscene } from "./cutscene";
import { createElement } from "./dom";
import { distanceMeters, type LngLat } from "./geo";
import { formatClock } from "./missions";
import type { Place } from "./places";

/** Where the number of finished chapters is kept in this browser between visits. */
const PROGRESS_KEY = "illini-theft-auto-campaign-completed";

export interface CampaignPanelOptions {
  panel: HTMLElement;
  places: Place[];
  /** Where the player is and how they are getting about, or null when not playing. */
  player(): { position: LngLat; mode: "driving" | "walking" } | null;
  /** Points the beam of light and the minimap at a spot, or clears them. */
  setTarget(spot: LngLat | null): void;
  /** True while a free-play delivery is underway, which a chapter must not interrupt. */
  isDeliveryUnderway(): boolean;
}

export interface CampaignPanel {
  /** Rebuilds the panel, for when the player starts, stops or changes how they get about. */
  render(): void;
  /** Checks the chapter underway: arrivals, the clock, and the readouts. */
  update(now: number): void;
  /** Plays the next chapter, if nothing else is underway. */
  playNext(): void;
  /** True while a chapter or its cutscenes are underway. */
  isBusy(): boolean;
  /** Calls off the chapter underway, quietly, as when the player stops playing. */
  cancel(): void;
}

function readSavedProgress(): number {
  try {
    return readProgress(window.localStorage.getItem(PROGRESS_KEY));
  } catch {
    // Storage can be blocked, as in a private window; the campaign then starts afresh.
    return 0;
  }
}

function saveProgress(completed: number): void {
  try {
    window.localStorage.setItem(PROGRESS_KEY, String(completed));
  } catch {
    // Progress is only a convenience; the game carries on without it.
  }
}

/**
 * The campaign's part of the on-screen panel: which chapter is next, and while one is
 * underway, the stop to head for, how to get there, and the clock.
 */
export function createCampaignPanel(options: CampaignPanelOptions): CampaignPanel {
  const { panel, places } = options;
  let completed = readSavedProgress();
  let run: MissionRun | null = null;
  let isInCutscene = false;
  /** How the last chapter ended, shown until the next one starts. */
  let result = "";
  let clockReadout: HTMLElement | null = null;
  let distanceReadout: HTMLElement | null = null;
  let modeHint: HTMLElement | null = null;

  function button(text: string, className: string, onClick: () => void): HTMLButtonElement {
    const element = createElement("button", { className, text, attributes: { type: "button" } });
    element.addEventListener("click", onClick);
    return element;
  }

  function targetOf(current: MissionRun): Place | undefined {
    const stop = current.mission.stops[current.stopIndex];
    return places.find((place) => place.id === stop?.placeId);
  }

  async function cutscene(
    heading: string,
    lines: { speaker: string; text: string }[],
  ): Promise<void> {
    isInCutscene = true;
    render();
    await playCutscene(heading, lines);
    isInCutscene = false;
  }

  function render(): void {
    clockReadout = null;
    distanceReadout = null;
    modeHint = null;
    panel.hidden = options.player() === null;
    const chapterNumber = (run ? CAMPAIGN.indexOf(run.mission) : completed) + 1;

    if (run) {
      const stop = run.mission.stops[run.stopIndex];
      const target = targetOf(run);
      clockReadout = createElement("p", { className: "hud-clock" });
      distanceReadout = createElement("p");
      modeHint = createElement("p", { className: "campaign-hint" });
      panel.replaceChildren(
        createElement("p", {
          className: "note",
          text: `Chapter ${chapterNumber}: ${run.mission.title} · stop ${run.stopIndex + 1} of ${run.mission.stops.length}`,
        }),
        createElement("p", { className: "hud-nearby-name", text: stop.task }),
        createElement("p", {
          className: "note",
          text: target
            ? `${stop.mode === "walking" ? "Walk" : "Drive"} into the beam of light on ${target.street}.`
            : "",
        }),
        modeHint,
        clockReadout,
        distanceReadout,
        button("Give up", "link-button", () => {
          result = `You gave up on "${run?.mission.title}".`;
          endRun();
        }),
      );
      updateReadouts(performance.now());
      return;
    }

    const parts: HTMLElement[] = [
      createElement("p", { className: "note", text: "Campaign: First Week" }),
    ];
    if (result !== "") {
      parts.push(createElement("p", { text: result }));
    }
    if (completed >= CAMPAIGN.length) {
      parts.push(
        createElement("p", { text: "You finished the campaign. Campus is yours!" }),
        button("Play it again from the start", "link-button", () => {
          completed = 0;
          saveProgress(0);
          result = "";
          render();
        }),
      );
    } else if (!isInCutscene) {
      parts.push(
        button(
          `Play chapter ${chapterNumber}: ${CAMPAIGN[completed].title} (C)`,
          "primary-button",
          playNext,
        ),
      );
    }
    panel.replaceChildren(...parts);
  }

  function updateReadouts(now: number): void {
    const player = options.player();
    if (!run || !player) {
      return;
    }
    const stop = run.mission.stops[run.stopIndex];
    const target = targetOf(run);
    const left = secondsLeft(run, now);
    if (clockReadout) {
      clockReadout.hidden = left === null;
      clockReadout.textContent = left === null ? "" : formatClock(left);
    }
    if (distanceReadout && target) {
      distanceReadout.textContent = `${Math.round(distanceMeters(player.position, target.dropOff))} m to go`;
    }
    if (modeHint) {
      const isRight = isRightMode(stop, player.mode);
      modeHint.hidden = isRight;
      modeHint.textContent = isRight
        ? ""
        : stop.mode === "walking"
          ? "This stop is on foot: press Walk at the top to get out."
          : "This stop needs the car: press Drive at the top.";
    }
  }

  function endRun(): void {
    run = null;
    options.setTarget(null);
    render();
  }

  function setTargetFor(current: MissionRun): void {
    options.setTarget(targetOf(current)?.dropOff ?? null);
  }

  async function playNext(): Promise<void> {
    const player = options.player();
    if (run || isInCutscene || !player || completed >= CAMPAIGN.length) {
      return;
    }
    if (options.isDeliveryUnderway()) {
      result = "Finish or give up the delivery first.";
      render();
      return;
    }
    const mission = CAMPAIGN[completed];
    const heading = `Chapter ${completed + 1}: ${mission.title}`;
    result = "";
    await cutscene(heading, mission.intro);
    // The player may have stopped playing during the cutscene.
    const startingFrom = options.player();
    if (!startingFrom) {
      render();
      return;
    }
    run = startRun(mission, startingFrom.position, places, performance.now());
    setTargetFor(run);
    render();
  }

  async function finishRun(succeeded: boolean): Promise<void> {
    if (!run) {
      return;
    }
    const { mission } = run;
    const heading = `Chapter ${CAMPAIGN.indexOf(mission) + 1}: ${mission.title}`;
    run = null;
    options.setTarget(null);
    if (succeeded) {
      completed = Math.max(completed, CAMPAIGN.indexOf(mission) + 1);
      saveProgress(completed);
      result = `Chapter complete: ${mission.title}.`;
    } else {
      result = `Out of time on "${mission.title}". Try again?`;
    }
    await cutscene(
      succeeded ? `${heading} complete` : heading,
      succeeded ? mission.outro : mission.failure,
    );
    render();
  }

  function update(now: number): void {
    const player = options.player();
    if (!run || !player || isInCutscene) {
      return;
    }
    const step = advanceRun(run, player.position, player.mode, places, now);
    if (step.status === "complete") {
      run = step.run;
      void finishRun(true);
      return;
    }
    if (step.status === "outOfTime") {
      void finishRun(false);
      return;
    }
    if (step.reachedStop) {
      run = step.run;
      setTargetFor(run);
      render();
      return;
    }
    updateReadouts(now);
  }

  return {
    render,
    update,
    playNext: () => void playNext(),
    isBusy: () => run !== null || isInCutscene,
    cancel() {
      if (run) {
        run = null;
        options.setTarget(null);
      }
      result = "";
      render();
    },
  };
}
