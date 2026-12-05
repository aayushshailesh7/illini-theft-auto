import { distanceMeters, type LngLat } from "./geo";
import { ARRIVAL_RADIUS_METERS } from "./missions";
import type { Place } from "./places";

/** How the player has to be getting about to complete a stop. */
export type StopMode = "driving" | "walking" | "either";

/** One line of a cutscene: who says it, and what they say. */
export interface Line {
  speaker: string;
  text: string;
}

/** One place a mission sends the player to, and what they do there. */
export interface Stop {
  placeId: string;
  /** What to do there, written as an instruction, such as "Pick up the coffee". */
  task: string;
  mode: StopMode;
}

/** A chapter of the campaign: a story told in cutscenes around a run of stops. */
export interface Mission {
  id: string;
  title: string;
  /** Told before the mission starts. */
  intro: Line[];
  /** Told when every stop is reached in time. */
  outro: Line[];
  /** Told when the clock runs out. */
  failure: Line[];
  stops: Stop[];
  /**
   * How much time the mission gives, as a share of a fair pace: 1 is fair, less is a rush.
   * Null means there is no clock at all.
   */
  timePressure: number | null;
}

/** Where a mission that is underway has got to. */
export interface MissionRun {
  mission: Mission;
  /** The stop the player is heading for, counting from 0. */
  stopIndex: number;
  /** When it started, in milliseconds, as performance.now() counts. */
  startedAt: number;
  /** Seconds allowed for the whole mission, or null for no clock. */
  timeLimitSeconds: number | null;
}

export type RunStatus = "underway" | "complete" | "outOfTime";

/** The fair pace for a stop, in metres a second, corners and finding the way included. */
const FAIR_PACE: Record<StopMode, number> = { driving: 9, walking: 6, either: 9 };
/** Streets are a grid, so the way there is longer than the straight line. */
const DETOUR_FACTOR = 1.4;
/** Time to read the objective and get going, added to every timed mission. */
const HEAD_START_SECONDS = 25;

const ROOMMATE = "Jordan (your roommate)";
const RADIO = "WQAD Campus Radio";
const PROFESSOR = "Professor Lindqvist";
const ORGANISER = "Priya (hackathon organiser)";
const VIOLINIST = "Marcus (violinist)";
const DRUM_MAJOR = "Dee (drum major)";
const YOU = "You";

/**
 * The campaign: your first week at Illinois. Every character is made up. Missions are played
 * in order, and each one sends the player to campus landmarks by car, on foot, or both.
 */
export const CAMPAIGN: Mission[] = [
  {
    id: "move-in-day",
    title: "Move-In Day",
    intro: [
      {
        speaker: RADIO,
        text: "Good morning, Champaign-Urbana! It's move-in day, and Green Street is packed.",
      },
      {
        speaker: ROOMMATE,
        text: "Hey, you made it! I'm stuck unpacking, but you need your i-card before anything else.",
      },
      {
        speaker: ROOMMATE,
        text: "They hand them out at the Illini Union. Just follow the beam of light. No rush.",
      },
    ],
    outro: [
      { speaker: YOU, text: "Got it. My face looks terrible in the photo, but it's official." },
      { speaker: ROOMMATE, text: "Everyone's does. Welcome to Illinois, roomie." },
    ],
    failure: [],
    stops: [
      { placeId: "illini-union", task: "Pick up your i-card at the Illini Union", mode: "driving" },
    ],
    timePressure: null,
  },
  {
    id: "lost-on-the-quad",
    title: "Lost on the Quad",
    intro: [
      {
        speaker: YOU,
        text: 'First lecture in ten minutes. The email just says "the big domed building".',
      },
      {
        speaker: ROOMMATE,
        text: "Park the car, you'll never find a spot. Walk it. Ask at Altgeld, the one with the clock tower.",
      },
      {
        speaker: RADIO,
        text: "Reminder, new students: the Quad is for walking. Hold Shift to run if you're late.",
      },
    ],
    outro: [
      {
        speaker: PROFESSOR,
        text: "Ah, a latecomer. Sit anywhere. We were just getting to the good part of calculus.",
      },
      { speaker: YOU, text: "There's a good part?" },
    ],
    failure: [
      { speaker: PROFESSOR, text: "The doors are closed, I'm afraid. The slides will be online." },
      { speaker: ROOMMATE, text: "Happens to everyone in week one. Try again?" },
    ],
    stops: [
      { placeId: "altgeld-hall", task: "Ask for directions at Altgeld Hall", mode: "walking" },
      {
        placeId: "foellinger-auditorium",
        task: "Get to your lecture at Foellinger Auditorium",
        mode: "walking",
      },
    ],
    timePressure: 1.3,
  },
  {
    id: "coffee-emergency",
    title: "Coffee Emergency",
    intro: [
      {
        speaker: ORGANISER,
        text: "Hi! Jordan said you have a car? I'm in Grainger Library with a problem set due at midnight.",
      },
      {
        speaker: ORGANISER,
        text: "I need coffee. A lot of coffee. The Union cafe has my order waiting.",
      },
      { speaker: YOU, text: "On my way. How long have you got?" },
      { speaker: ORGANISER, text: "Until I fall asleep on the keyboard. So, not long. Hurry!" },
    ],
    outro: [
      { speaker: ORGANISER, text: "You absolute legend. I can feel my brain turning back on." },
      {
        speaker: ORGANISER,
        text: "Come to the hackathon at Siebel on Saturday. We could use someone who gets things done.",
      },
    ],
    failure: [
      {
        speaker: ORGANISER,
        text: "Too late, I've already had four energy drinks from the vending machine. Never again.",
      },
    ],
    stops: [
      {
        placeId: "illini-union",
        task: "Pick up Priya's coffee at the Illini Union",
        mode: "driving",
      },
      {
        placeId: "grainger-library",
        task: "Deliver the coffee to Grainger Library",
        mode: "driving",
      },
    ],
    timePressure: 1.2,
  },
  {
    id: "hackathon-hero",
    title: "Hackathon Hero",
    intro: [
      {
        speaker: RADIO,
        text: "It's hackathon weekend at the Siebel Center, and the judges arrive within the hour.",
      },
      {
        speaker: ORGANISER,
        text: "Disaster. Our demo laptop is dead and the only charger is in a lab at the Beckman Institute.",
      },
      {
        speaker: ORGANISER,
        text: "And the team hasn't eaten since Friday. Grab the pizza from the Union on the way back?",
      },
    ],
    outro: [
      {
        speaker: ORGANISER,
        text: "Laptop's on, pizza's gone, and the judges loved it. We won best use of caffeine!",
      },
      { speaker: YOU, text: "Is that a real category?" },
      {
        speaker: ORGANISER,
        text: "It is now. Oh, and Marcus from the orchestra was asking for you.",
      },
    ],
    failure: [
      {
        speaker: ORGANISER,
        text: "We demoed on a phone screen. The judges squinted a lot. Want another go?",
      },
    ],
    stops: [
      {
        placeId: "beckman-institute",
        task: "Borrow the charger from the Beckman Institute",
        mode: "driving",
      },
      { placeId: "illini-union", task: "Pick up the pizzas at the Illini Union", mode: "driving" },
      { placeId: "siebel-center", task: "Get everything to the Siebel Center", mode: "driving" },
    ],
    timePressure: 1.15,
  },
  {
    id: "opening-night",
    title: "Opening Night",
    intro: [
      {
        speaker: VIOLINIST,
        text: "Please tell me you're the one with the car. I left my bow in my locker at the ARC.",
      },
      {
        speaker: VIOLINIST,
        text: "Curtain goes up at Krannert Center in a few minutes. A violinist without a bow is just a person holding a box.",
      },
    ],
    outro: [
      {
        speaker: VIOLINIST,
        text: "With seconds to spare! Stay for the show. Your seat is in the front row.",
      },
      {
        speaker: RADIO,
        text: "Rave reviews tonight from Krannert. Someone tell that violinist to buy a spare bow.",
      },
    ],
    failure: [
      {
        speaker: VIOLINIST,
        text: "We started without me. I played the second half. Nobody noticed. I'm choosing to be fine with that.",
      },
    ],
    stops: [
      { placeId: "arc", task: "Fetch Marcus's bow from the ARC", mode: "driving" },
      {
        placeId: "krannert-center",
        task: "Rush it to Krannert Center before curtain",
        mode: "driving",
      },
    ],
    timePressure: 1.05,
  },
  {
    id: "game-day",
    title: "Game Day",
    intro: [
      {
        speaker: RADIO,
        text: "It's game day! Kickoff at Memorial Stadium is coming up and the whole town is orange and blue.",
      },
      {
        speaker: DRUM_MAJOR,
        text: "This is Dee, drum major. The band's banner is still at Foellinger and my baton is at the ARC.",
      },
      {
        speaker: DRUM_MAJOR,
        text: "No banner, no baton, no halftime show. Last leg's on foot: the stadium lot is closed to cars.",
      },
    ],
    outro: [
      { speaker: DRUM_MAJOR, text: "Banner up, baton high. Here we go!" },
      {
        speaker: RADIO,
        text: "What a halftime show! And what a first week for one new student we've heard a lot about.",
      },
      {
        speaker: ROOMMATE,
        text: "Coffee runs, hackathons, concerts, and now the band. You've done more in a week than I did in a year.",
      },
      {
        speaker: ROOMMATE,
        text: "Campus is yours now. Go explore. Press B any time for a delivery job, and M for the map.",
      },
    ],
    failure: [
      {
        speaker: DRUM_MAJOR,
        text: "We marched without the banner. The crowd thought it was avant-garde. Let's try that again.",
      },
    ],
    stops: [
      {
        placeId: "foellinger-auditorium",
        task: "Collect the band's banner at Foellinger Auditorium",
        mode: "driving",
      },
      { placeId: "arc", task: "Grab Dee's baton from the ARC", mode: "driving" },
      {
        placeId: "memorial-stadium",
        task: "Get out and walk them to Memorial Stadium",
        mode: "walking",
      },
    ],
    timePressure: 1.15,
  },
];

/** The places a mission's stops go to, in order. Unknown places are left out. */
export function stopPlaces(mission: Mission, places: Place[]): Place[] {
  return mission.stops.flatMap((stop) => places.filter((place) => place.id === stop.placeId));
}

/**
 * How long a mission gives, starting from a spot: a fair time for each leg at the pace of the
 * way it is travelled, plus a head start, scaled by the mission's time pressure. Null for a
 * mission with no clock.
 */
export function missionTimeLimitSeconds(
  mission: Mission,
  from: LngLat,
  places: Place[],
): number | null {
  if (mission.timePressure === null) {
    return null;
  }
  let seconds = HEAD_START_SECONDS;
  let here = from;
  mission.stops.forEach((stop) => {
    const place = places.find((candidate) => candidate.id === stop.placeId);
    if (place) {
      seconds += (distanceMeters(here, place.dropOff) * DETOUR_FACTOR) / FAIR_PACE[stop.mode];
      here = place.dropOff;
    }
  });
  return Math.round(seconds * mission.timePressure);
}

/** Starts a mission from where the player is. */
export function startRun(mission: Mission, from: LngLat, places: Place[], now: number): MissionRun {
  return {
    mission,
    stopIndex: 0,
    startedAt: now,
    timeLimitSeconds: missionTimeLimitSeconds(mission, from, places),
  };
}

/** Seconds left on a run's clock, or null if it has none. */
export function secondsLeft(run: MissionRun, now: number): number | null {
  return run.timeLimitSeconds === null ? null : run.timeLimitSeconds - (now - run.startedAt) / 1000;
}

/** True if a player getting about this way can complete a stop. */
export function isRightMode(stop: Stop, mode: "driving" | "walking"): boolean {
  return stop.mode === "either" || stop.mode === mode;
}

/**
 * Moves a run on: if the player has reached the stop they were heading for, in the right way,
 * the run heads for the next one, or is complete after the last. Reaching the last stop counts
 * even on the last tick of the clock.
 */
export function advanceRun(
  run: MissionRun,
  position: LngLat,
  mode: "driving" | "walking",
  places: Place[],
  now: number,
): { run: MissionRun; status: RunStatus; reachedStop: boolean } {
  const stop = run.mission.stops[run.stopIndex];
  const place = places.find((candidate) => candidate.id === stop?.placeId);
  const hasArrived =
    place !== undefined &&
    isRightMode(stop, mode) &&
    distanceMeters(position, place.dropOff) <= ARRIVAL_RADIUS_METERS;
  if (hasArrived) {
    const next = { ...run, stopIndex: run.stopIndex + 1 };
    const isLast = next.stopIndex >= run.mission.stops.length;
    return { run: next, status: isLast ? "complete" : "underway", reachedStop: true };
  }
  const left = secondsLeft(run, now);
  return { run, status: left !== null && left <= 0 ? "outOfTime" : "underway", reachedStop: false };
}

/** How many missions have been completed, read back from a saved value. Never fails. */
export function readProgress(saved: string | null): number {
  const completed = Number.parseInt(saved ?? "", 10);
  return Number.isFinite(completed) ? Math.max(0, Math.min(CAMPAIGN.length, completed)) : 0;
}
