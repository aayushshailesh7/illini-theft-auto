/**
 * What happens to people on foot when a fight breaks out: someone hit staggers, then runs
 * off or fights back; enough hits knock them out, and they fall, lie there a while and are
 * gone; people who see or hear it panic: most run, some cower where they stand, and some
 * stop to phone the police. Fists, the blaster's stun bolts and the energy blade all work
 * the same way, with different strengths. Cartoonish: nobody bleeds, and nobody is shown
 * killed.
 */

import { personHitBy } from "./crash";
import { TUNABLES } from "./tunables";
import type { Incident } from "./wanted";

export type Mood = "calm" | "fleeing" | "fighting" | "calling" | "cowering" | "down";

/** Someone caught up in a fight, off their usual path, in metres from the map's origin. */
export interface Brawler {
  mood: Mood;
  health: number;
  east: number;
  north: number;
  /** Degrees clockwise from north. */
  heading: number;
  /** Seconds left of fleeing, fighting or phoning. */
  moodFor: number;
  /** Seconds left of staggering back from a punch or a car, which way, as a unit [east, north], and how fast. */
  staggerFor: number;
  staggerWay: [number, number];
  staggerPace: number;
  /** Seconds until a fighter can punch again. */
  punchPause: number;
  /** How far through falling over a knocked-out person is, from 0 to 1. */
  fallen: number;
  /** Seconds their health bar still shows for, after being hit. */
  shownFor: number;
  /** Seconds they have been knocked out. */
  downFor: number;
}

/** How much health someone has: about three punches' worth. */
export const NPC_HEALTH = TUNABLES.combat.npcHealth;
/** How far a punch reaches: the same for the server, which checks punches between players. */
export { PUNCH_REACH_METERS } from "./netSync";
/** People this close to a fight see it. */
export const WITNESS_METERS = TUNABLES.combat.witnessMeters;
/** Someone cowering stays down this long before running off. */
const COWER_SECONDS = 5;
const STAGGER_SECONDS = 0.35;
const STAGGER_METERS_PER_SECOND = 2.6;
const FIGHT_BACK_SHARE = 0.4;
const FIGHT_SECONDS = 12;
const FIGHTER_METERS_PER_SECOND = 3.2;
/** A fighter closes to this distance, and lands a punch from this close. */
const FIGHT_DISTANCE_METERS = 1.1;
const FIGHTER_REACH_METERS = 1.5;
const FIGHTER_PUNCH_PAUSE_SECONDS = 1.3;
const FLEE_SECONDS = 6;
const FLEE_METERS_PER_SECOND = 6;
const WANDER_METERS_PER_SECOND = 1.2;
const PHONE_CALL_SECONDS = 4;
const FALL_PER_SECOND = 2.5;
/** Someone hit by a fast car is thrown forward for a moment, at up to this speed. */
const CAR_THROW_SECONDS = 0.45;
const CAR_THROW_MOST_METERS_PER_SECOND = 9;

/** Someone on their way somewhere, pulled out of the crowd's usual walking to be in a fight. */
export function startBrawler(east: number, north: number, heading: number): Brawler {
  return {
    mood: "calm",
    health: NPC_HEALTH,
    east,
    north,
    heading,
    moodFor: 0,
    staggerFor: 0,
    staggerWay: [0, 0],
    staggerPace: STAGGER_METERS_PER_SECOND,
    punchPause: 0,
    fallen: 0,
    shownFor: 0,
    downFor: 0,
  };
}

function headingTowards(east: number, north: number): number {
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}

/**
 * Lands a hit from a spot, taking so much health: a punch, a stun bolt or the blade. Returns
 * what the police would call it. `random` returns a number from 0 up to 1, as Math.random does.
 */
export function hitBrawler(
  brawler: Brawler,
  fromEast: number,
  fromNorth: number,
  damage: number,
  random: () => number,
): Incident {
  const awayEast = brawler.east - fromEast;
  const awayNorth = brawler.north - fromNorth;
  const away = Math.hypot(awayEast, awayNorth) || 1;
  brawler.staggerWay = [awayEast / away, awayNorth / away];
  brawler.staggerFor = STAGGER_SECONDS;
  brawler.staggerPace = STAGGER_METERS_PER_SECOND;
  brawler.health -= damage;
  brawler.shownFor = TUNABLES.combat.healthBarSeconds;
  if (brawler.health <= 0) {
    brawler.health = 0;
    brawler.mood = "down";
    brawler.fallen = 0;
    brawler.downFor = 0;
    return "knockout";
  }
  if (brawler.mood !== "fighting") {
    const fightsBack = random() < FIGHT_BACK_SHARE;
    brawler.mood = fightsBack ? "fighting" : "fleeing";
    brawler.moodFor = fightsBack ? FIGHT_SECONDS : FLEE_SECONDS;
  }
  return "assault";
}

/** Lands a punch thrown from a spot. */
export function punchBrawler(
  brawler: Brawler,
  fromEast: number,
  fromNorth: number,
  random: () => number,
): Incident {
  return hitBrawler(brawler, fromEast, fromNorth, TUNABLES.combat.punchDamage, random);
}

/**
 * The player's car hits someone, going at `speed` with its nose at `heading`. Fast, they are
 * thrown forward and knocked out; slowly, they stumble out of the way and run. Returns what
 * the police would call it, or null for a nudge.
 */
export function hitBrawlerWithCar(
  brawler: Brawler,
  carEast: number,
  carNorth: number,
  heading: number,
  speed: number,
): Incident | null {
  const hit = personHitBy(speed);
  if (!hit || brawler.mood === "down") {
    return null;
  }
  const radians = (heading * Math.PI) / 180;
  const ahead: [number, number] = [Math.sin(radians), Math.cos(radians)];
  if (hit === "knocked down") {
    brawler.staggerWay = ahead;
    brawler.staggerFor = CAR_THROW_SECONDS;
    brawler.staggerPace = Math.min(CAR_THROW_MOST_METERS_PER_SECOND, Math.abs(speed) * 0.6);
    brawler.health = 0;
    brawler.mood = "down";
    brawler.fallen = 0;
    brawler.downFor = 0;
    return "hitByCar";
  }
  // Out of the way: to whichever side of the car they are on.
  const toEast = brawler.east - carEast;
  const toNorth = brawler.north - carNorth;
  const side = Math.sign(toEast * ahead[1] - toNorth * ahead[0]) || 1;
  brawler.staggerWay = [ahead[1] * side, -ahead[0] * side];
  brawler.staggerFor = STAGGER_SECONDS;
  brawler.staggerPace = STAGGER_METERS_PER_SECOND * 1.4;
  if (brawler.mood === "calm") {
    brawler.mood = "fleeing";
    brawler.moodFor = FLEE_SECONDS;
  }
  return null;
}

/**
 * Someone who saw a fight or heard the blaster: most run, some cower where they are, and
 * some stop to phone the police.
 */
export function witnessFight(brawler: Brawler, random: () => number): void {
  if (brawler.mood !== "calm") {
    return;
  }
  const roll = random();
  const { callerShare, cowerShare } = TUNABLES.combat;
  if (roll < callerShare) {
    brawler.mood = "calling";
    brawler.moodFor = PHONE_CALL_SECONDS;
  } else if (roll < callerShare + cowerShare) {
    brawler.mood = "cowering";
    brawler.moodFor = COWER_SECONDS;
  } else {
    brawler.mood = "fleeing";
    brawler.moodFor = FLEE_SECONDS;
  }
}

/** Whether someone knocked out has lain there long enough to be taken away. */
export function isGone(brawler: Brawler): boolean {
  return brawler.mood === "down" && brawler.downFor > TUNABLES.combat.downedSeconds;
}

/**
 * Moves someone in a fight on by a moment. `player` is where the player is, or null when not
 * playing. Says whether they landed a punch on the player, and whether they finished a call
 * to the police.
 */
export function stepBrawler(
  brawler: Brawler,
  seconds: number,
  player: { east: number; north: number } | null,
): { punchedPlayer: boolean; calledPolice: boolean } {
  const result = { punchedPlayer: false, calledPolice: false };
  brawler.shownFor = Math.max(0, brawler.shownFor - seconds);
  if (brawler.mood === "down") {
    brawler.fallen = Math.min(1, brawler.fallen + FALL_PER_SECOND * seconds);
    brawler.downFor += seconds;
  }
  if (brawler.staggerFor > 0) {
    const step = Math.min(seconds, brawler.staggerFor);
    brawler.east += brawler.staggerWay[0] * brawler.staggerPace * step;
    brawler.north += brawler.staggerWay[1] * brawler.staggerPace * step;
    brawler.staggerFor -= step;
    return result;
  }
  const toPlayerEast = player ? player.east - brawler.east : 0;
  const toPlayerNorth = player ? player.north - brawler.north : 0;
  const toPlayer = Math.hypot(toPlayerEast, toPlayerNorth) || 1;
  brawler.moodFor = Math.max(0, brawler.moodFor - seconds);
  brawler.punchPause = Math.max(0, brawler.punchPause - seconds);
  const walk = (metersPerSecond: number, wayEast: number, wayNorth: number): void => {
    brawler.east += wayEast * metersPerSecond * seconds;
    brawler.north += wayNorth * metersPerSecond * seconds;
    brawler.heading = headingTowards(wayEast, wayNorth);
  };
  switch (brawler.mood) {
    case "fighting":
      if (!player || brawler.moodFor === 0) {
        brawler.mood = "fleeing";
        brawler.moodFor = FLEE_SECONDS;
        break;
      }
      brawler.heading = headingTowards(toPlayerEast, toPlayerNorth);
      if (toPlayer > FIGHT_DISTANCE_METERS) {
        walk(FIGHTER_METERS_PER_SECOND, toPlayerEast / toPlayer, toPlayerNorth / toPlayer);
      }
      if (toPlayer < FIGHTER_REACH_METERS && brawler.punchPause === 0) {
        brawler.punchPause = FIGHTER_PUNCH_PAUSE_SECONDS;
        result.punchedPlayer = true;
      }
      break;
    case "fleeing":
      if (brawler.moodFor === 0) {
        brawler.mood = "calm";
      } else if (player) {
        walk(FLEE_METERS_PER_SECOND, -toPlayerEast / toPlayer, -toPlayerNorth / toPlayer);
      }
      break;
    case "calling":
      if (player) {
        brawler.heading = headingTowards(toPlayerEast, toPlayerNorth);
      }
      if (brawler.moodFor === 0) {
        result.calledPolice = true;
        brawler.mood = "fleeing";
        brawler.moodFor = FLEE_SECONDS;
      }
      break;
    case "cowering":
      // Crouched where they are until the fright passes, then away.
      if (brawler.moodFor === 0) {
        brawler.mood = "fleeing";
        brawler.moodFor = FLEE_SECONDS;
      }
      break;
    case "calm": {
      // Once it is over they wander off the way they face.
      const facing = (brawler.heading * Math.PI) / 180;
      walk(WANDER_METERS_PER_SECOND, Math.sin(facing), Math.cos(facing));
      break;
    }
    case "down":
      break;
  }
  return result;
}
