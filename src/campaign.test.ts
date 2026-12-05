import { describe, expect, it } from "vitest";
import {
  advanceRun,
  CAMPAIGN,
  missionTimeLimitSeconds,
  readProgress,
  startRun,
  stopPlaces,
} from "./campaign";
import { CAMPUS_PLACES, STARTING_SPOT } from "./places";

const placeById = (id: string) => CAMPUS_PLACES.find((place) => place.id === id)!;
const coffee = CAMPAIGN.find((mission) => mission.id === "coffee-emergency")!;
const quad = CAMPAIGN.find((mission) => mission.id === "lost-on-the-quad")!;

describe("the campaign", () => {
  it("only sends the player to real landmarks, and tells a story around every mission", () => {
    for (const mission of CAMPAIGN) {
      expect(stopPlaces(mission, CAMPUS_PLACES), mission.title).toHaveLength(mission.stops.length);
      expect(mission.intro.length, mission.title).toBeGreaterThan(0);
      expect(mission.outro.length, mission.title).toBeGreaterThan(0);
      if (mission.timePressure !== null) {
        expect(mission.failure.length, mission.title).toBeGreaterThan(0);
      }
    }
  });

  it("gives no clock to the first mission, and more time for longer routes", () => {
    expect(missionTimeLimitSeconds(CAMPAIGN[0], STARTING_SPOT, CAMPUS_PLACES)).toBeNull();
    const nearby = missionTimeLimitSeconds(
      coffee,
      placeById("illini-union").dropOff,
      CAMPUS_PLACES,
    )!;
    const farAway = missionTimeLimitSeconds(
      coffee,
      placeById("memorial-stadium").dropOff,
      CAMPUS_PLACES,
    )!;
    expect(farAway).toBeGreaterThan(nearby);
  });
});

describe("playing a mission", () => {
  it("moves on stop by stop and is complete at the last", () => {
    let run = startRun(coffee, STARTING_SPOT, CAMPUS_PLACES, 0);
    let step = advanceRun(run, placeById("illini-union").dropOff, "driving", CAMPUS_PLACES, 1000);
    expect(step).toMatchObject({ status: "underway", reachedStop: true });
    run = step.run;
    expect(run.stopIndex).toBe(1);
    step = advanceRun(run, placeById("grainger-library").dropOff, "driving", CAMPUS_PLACES, 2000);
    expect(step.status).toBe("complete");
  });

  it("does not count a stop out of order, or one on foot reached by car", () => {
    const run = startRun(coffee, STARTING_SPOT, CAMPUS_PLACES, 0);
    const outOfOrder = advanceRun(
      run,
      placeById("grainger-library").dropOff,
      "driving",
      CAMPUS_PLACES,
      1000,
    );
    expect(outOfOrder.reachedStop).toBe(false);
    const onFoot = startRun(quad, STARTING_SPOT, CAMPUS_PLACES, 0);
    const byCar = advanceRun(
      onFoot,
      placeById("altgeld-hall").dropOff,
      "driving",
      CAMPUS_PLACES,
      1000,
    );
    expect(byCar.reachedStop).toBe(false);
    const walking = advanceRun(
      onFoot,
      placeById("altgeld-hall").dropOff,
      "walking",
      CAMPUS_PLACES,
      1000,
    );
    expect(walking.reachedStop).toBe(true);
  });

  it("runs out of time when the clock reaches zero", () => {
    const run = startRun(coffee, STARTING_SPOT, CAMPUS_PLACES, 0);
    const late = (run.timeLimitSeconds! + 1) * 1000;
    expect(advanceRun(run, STARTING_SPOT, "driving", CAMPUS_PLACES, late).status).toBe("outOfTime");
  });
});

describe("saved progress", () => {
  it("reads back what was saved, and starts afresh from anything damaged", () => {
    expect(readProgress("3")).toBe(3);
    expect(readProgress(null)).toBe(0);
    expect(readProgress("lots")).toBe(0);
    expect(readProgress("-2")).toBe(0);
    expect(readProgress("99")).toBe(CAMPAIGN.length);
  });
});
