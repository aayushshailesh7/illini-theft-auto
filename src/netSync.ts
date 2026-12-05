/**
 * What the game and its multiplayer server say to each other, shared by both: the messages,
 * cleaning up names and chat, and smoothing other players' movement between the updates that
 * arrive. There is one shared world that everyone joins with a name. This file imports only
 * the game's settings, so the server (server/) can use it as it is.
 */

import { TUNABLES } from "./tunables.ts";

/** The port the multiplayer server listens on, unless the place it is hosted sets another. */
export const DEFAULT_SERVER_PORT = 8787;
/**
 * The most players in the world at once. One server object handles them all; the reasoning is
 * in PLAN.md (Decisions, 2026-11-20).
 */
export const MOST_PLAYERS = 100;
/** No message the game sends comes near this size, so anything bigger is refused unread. */
export const MOST_MESSAGE_BYTES = 16 * 1024;
/**
 * The game says PING every so often and the server answers PONG, so each side knows the
 * connection is alive. On Cloudflare the answer comes without waking the room up.
 */
export const PING = "ping";
export const PONG = "pong";
export const PING_EVERY_MS = 30_000;
/** A connection whose PING has not been answered in this long is taken to be dead. */
export const PONG_WITHIN_MS = 10_000;
export const NAME_MOST_LENGTH = 16;
export const CHAT_MOST_LENGTH = 200;
/** Players send where they are this many times a second while moving (see poseSending.ts). */
export const POSES_PER_SECOND = 12;
/**
 * Other players are drawn this far in the past, so there are nearly always two updates to
 * blend between, and they move smoothly rather than jumping from one update to the next.
 */
export const BLEND_DELAY_MS = 180;
/** When updates are late, a player carries on as they were going for this long, then waits. */
export const MOST_EXTRAPOLATION_MS = 250;
/** A jump longer than this between two updates is a teleport, not lag: it is not glided over. */
export const TELEPORT_METERS = 100;
/** After a late update, the gap to where the player really is closes at this pace. */
const CATCH_UP_MS = 120;
/** How far back the fastest delivery is looked for, when lining up the sender's clock with ours. */
const CLOCK_WINDOW_MS = 4000;
/** Updates are kept this long: well past when they are drawn. */
const UPDATES_KEPT_MS = 3000;
/** Two updates closer together than this say nothing reliable about a player's speed. */
const SHORTEST_SPEED_SAMPLE_MS = 40;
/** A punch or a car can do at most this much damage to another player at once. */
export const MOST_DAMAGE_PER_HIT = 50;
/** A player whose connection drops keeps their place for this long, to come back to it. */
export const COME_BACK_WITHIN_MS = 20_000;
/** How far a punch reaches. */
export const PUNCH_REACH_METERS = 2;
/**
 * What the server allows beyond a punch's reach for lag. The puncher sees their target where
 * it was a fraction of a second ago (BLEND_DELAY_MS), and the server's own positions are up
 * to one update old, which at a walker's 7 m/s comes to about this.
 */
export const PUNCH_LAG_ALLOWANCE_METERS = 2.5;
/** The server takes one punch from a player this often: just under what the game itself allows. */
export const PUNCH_COOLDOWN_MS = 300;
/** A punch on another player takes this much of their health, out of 100. */
export const PUNCH_DAMAGE: number = TUNABLES.pvp.punchDamage;

/** What a player can hit another with. */
export type Weapon = "hands" | "blaster" | "blade";

/**
 * Each weapon against another player: what a hit takes off their health, how far it reaches,
 * how soon it can be used again, and how squarely the attacker must face their target (the
 * most degrees off), which the server checks along with the rest.
 */
export const WEAPONS: Record<
  Weapon,
  { damage: number; reachMeters: number; cooldownMs: number; aimDegrees: number }
> = {
  // A punch is thrown at arm's length, where a little lag swings a long way round.
  hands: {
    damage: PUNCH_DAMAGE,
    reachMeters: PUNCH_REACH_METERS,
    cooldownMs: PUNCH_COOLDOWN_MS,
    aimDegrees: 180,
  },
  blaster: {
    damage: TUNABLES.pvp.blasterDamage,
    reachMeters: 120,
    cooldownMs: 150,
    aimDegrees: 35,
  },
  blade: { damage: TUNABLES.pvp.bladeDamage, reachMeters: 3.2, cooldownMs: 250, aimDegrees: 80 },
};

/** Health: the most, and how it comes back after a rest, the same on the server as in the game. */
export const FULL_HEALTH = 100;
export const HEALTH_REST_MS = 3000;
export const HEALTH_BACK_PER_SECOND = 8;
/** A knocked-out player can be back on their feet no sooner than this. */
export const RESPAWN_AFTER_MS = 1500;

/** A duel between two players, as the server tells them about it. */
export interface NetDuel {
  id: string;
  challenger: string;
  challenged: string;
  /**
   * Offered and not yet answered; counting down to a round; being fought; between rounds,
   * waiting for the one knocked out to get up; or over.
   */
  state: "offered" | "countdown" | "fighting" | "between" | "over";
  /** Knockouts so far: the challenger's, then the challenged player's. */
  scores: [number, number];
  /** Knockouts needed to win. */
  target: number;
  /** While counting down: how long until the round starts, in milliseconds. */
  startsInMs: number;
  /** Once over: who won, if anyone, and why it ended. */
  winner: string | null;
  reason: "won" | "declined" | "cancelled" | "left" | "expired" | null;
}

export type DuelAction = "challenge" | "accept" | "decline" | "cancel";

/** The smallest angle between two compass headings, from 0 to 180 degrees. */
export function degreesApart(first: number, second: number): number {
  return Math.abs(((((first - second) % 360) + 540) % 360) - 180);
}

/** The compass heading from one player to another. */
export function headingBetween(from: NetPose, to: NetPose): number {
  const north = to.lat - from.lat;
  const east = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}
/**
 * Why the server closed a connection for good, in the range kept for applications. A client
 * must not try to come back after any of these: the same thing would happen again.
 */
export const CLOSE_CODES = {
  worldFull: 4009,
  /** The same player came back on a newer connection, such as a duplicated tab. */
  replaced: 4010,
  /** The name is one the game does not allow. */
  nameNotAllowed: 4012,
  /** Too many players from one address at once. */
  tooManyConnections: 4013,
  tooManyMessages: 4029,
  /** The server cannot run just now, such as when a free host's daily allowance is used. */
  unavailable: 4031,
} as const;
/** What to tell the player for each of those, if no more specific reason arrived first. */
export const CLOSE_REASONS: Record<number, string> = {
  [CLOSE_CODES.worldFull]: "The world is full right now. Try again in a few minutes.",
  [CLOSE_CODES.replaced]: "The game was opened in another tab or window.",
  [CLOSE_CODES.nameNotAllowed]: "That name is not allowed. Pick another.",
  [CLOSE_CODES.tooManyConnections]: "Too many players from this network. Close another tab first.",
  [CLOSE_CODES.tooManyMessages]: "Disconnected: too many messages were sent.",
  [CLOSE_CODES.unavailable]: "Multiplayer is unavailable right now. Try again later.",
};

/**
 * What to say when the free host's daily allowance has run out. It comes back at midnight UTC,
 * which is said in Illinois time: 6 pm Central in winter, 7 pm in summer.
 */
export function unavailableUntilText(now: Date): string {
  const comesBack = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    hour: "numeric",
  }).formatToParts(comesBack);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "6";
  const period = parts.find((part) => part.type === "dayPeriod")?.value ?? "PM";
  return `Multiplayer is unavailable until ${hour} ${period.toLowerCase()} Central.`;
}

/** A random number between 0 and 1 that cannot be predicted, for ids and secrets. */
export function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}
/** Each player's colour, for their name tag and their clothes, car and helicopter. */
export const PLAYER_COLORS = [
  "#ff5f05",
  "#2fd4ff",
  "#7dff6b",
  "#ff4fa3",
  "#ffd23f",
  "#b388ff",
  "#ff8a65",
  "#4dd0e1",
  "#aed581",
  "#f06292",
  "#fff176",
  "#9575cd",
  "#4db6ac",
  "#e57373",
  "#81c784",
  "#64b5f6",
];

/** How a player is getting about, as the others see them; watching means at the menus. */
export type NetMode = "walking" | "driving" | "flying" | "watching";
/** What a walker is doing, for how they are drawn. */
export type NetAction = "idle" | "walk" | "run" | "punch" | "down";

/** Where a player is and what they are doing, sent to the others many times a second. */
export interface NetPose {
  mode: NetMode;
  lng: number;
  lat: number;
  /** How high above the ground plan, in metres: a helicopter, or the feet of a walker on a roof. */
  altitude: number;
  /** Degrees: heading clockwise from north, and a helicopter's pitch and roll. */
  heading: number;
  pitch: number;
  roll: number;
  /** Metres a second. */
  speed: number;
  action: NetAction;
  /** How fast a helicopter's rotor turns, from 0 to 1. */
  rotor: number;
  /** A car's paint, or null for the sports car. */
  color: string | null;
  /** How much health the player has, out of 100. Left out, they count as unhurt. */
  health?: number;
  /** How many times the player has respawned: when it changes, they teleported. */
  spawn?: number;
  /** When the player sent this, by their clock, in milliseconds: for smoothing out lag. */
  sentAt?: number;
}

export interface NetPlayer {
  id: string;
  name: string;
  color: string;
  /** Their connection has dropped and their place is being kept. Left out when they are here. */
  isAway?: boolean;
  /** This session's duels won and players knocked out, if any. */
  wins?: number;
  knockouts?: number;
}

export type ClientMessage =
  | { type: "join"; name: string; token?: string }
  | { type: "state"; pose: NetPose }
  | { type: "chat"; text: string }
  | { type: "hit"; target: string; damage: number; weapon?: Weapon }
  | { type: "duel"; action: DuelAction; target?: string }
  | { type: "respawn" }
  | { type: "leave" };

export type ServerMessage =
  | {
      type: "joined";
      /** The player's id, and a secret that lets them back in if their connection drops. */
      you: string;
      token: string;
      /** The name others see: the one asked for, with a number added if it was taken. */
      name: string;
      players: NetPlayer[];
    }
  | { type: "error"; message: string }
  | { type: "player-joined"; player: NetPlayer }
  | { type: "player-left"; id: string }
  /** A player's connection dropped, and their place is being kept; or they are back. */
  | { type: "player-away"; id: string; isAway: boolean }
  /** Where a player is, sent only to players near enough to see them. */
  | { type: "state"; id: string; pose: NetPose }
  /** A player has gone out of sight: their position is no longer being sent. */
  | { type: "gone-from-view"; id: string }
  /** The server refused a move as too fast to be real: the player is put back here. */
  | { type: "correction"; pose: NetPose }
  | { type: "chat"; id: string; name: string; text: string }
  | { type: "hit"; from: string; damage: number }
  /** A player's health as the server has it: after a hit (`by` whom), or back on their feet. */
  | { type: "vitals"; id: string; health: number; by: string | null; weapon: Weapon | null }
  | { type: "duel"; duel: NetDuel }
  | { type: "stats"; id: string; wins: number; knockouts: number };

/** Text with control characters taken out and runs of spaces made one, trimmed, cut to a length. */
function cleanText(text: unknown, mostLength: number): string | null {
  if (typeof text !== "string") {
    return null;
  }
  // Line breaks and tabs become spaces; other control characters go.
  const cleaned = [...text.replace(/[\t\n\r\f\v]/g, " ")]
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 32 && code !== 127 && !(code >= 0x80 && code < 0xa0);
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const cut = [...cleaned].slice(0, mostLength).join("").trim();
  return cut.length > 0 ? cut : null;
}

/** A player's name, cleaned, or null if there is nothing left of it. */
export function cleanName(text: unknown): string | null {
  return cleanText(text, NAME_MOST_LENGTH);
}

/** A chat message, cleaned, or null if there is nothing left of it. */
export function cleanChat(text: unknown): string | null {
  return cleanText(text, CHAT_MOST_LENGTH);
}

const MODES: NetMode[] = ["walking", "driving", "flying", "watching"];
const ACTIONS: NetAction[] = ["idle", "walk", "run", "punch", "down"];

function isWeapon(value: unknown): value is Weapon {
  return value === "hands" || value === "blaster" || value === "blade";
}

function isNumberWithin(value: unknown, low: number, high: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
}

/** True if something received really is a pose, with every value in range. */
export function isNetPose(value: unknown): value is NetPose {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const pose = value as Record<string, unknown>;
  return (
    MODES.includes(pose.mode as NetMode) &&
    ACTIONS.includes(pose.action as NetAction) &&
    isNumberWithin(pose.lng, -180, 180) &&
    isNumberWithin(pose.lat, -90, 90) &&
    isNumberWithin(pose.altitude, -10, 1000) &&
    isNumberWithin(pose.heading, -720, 720) &&
    isNumberWithin(pose.pitch, -90, 90) &&
    isNumberWithin(pose.roll, -90, 90) &&
    isNumberWithin(pose.speed, -200, 200) &&
    isNumberWithin(pose.rotor, 0, 1) &&
    (pose.color === null ||
      (typeof pose.color === "string" && /^#[0-9a-f]{6}$/i.test(pose.color))) &&
    (pose.health === undefined || isNumberWithin(pose.health, 0, 100)) &&
    (pose.spawn === undefined || isNumberWithin(pose.spawn, 0, Number.MAX_SAFE_INTEGER)) &&
    (pose.sentAt === undefined || isNumberWithin(pose.sentAt, 0, Number.MAX_SAFE_INTEGER))
  );
}

/** A message from a player, checked and cleaned, or null if it is not one the server takes. */
export function parseClientMessage(raw: string): ClientMessage | null {
  if (raw.length > MOST_MESSAGE_BYTES) {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) {
    return null;
  }
  const message = data as Record<string, unknown>;
  const token =
    typeof message.token === "string" && message.token.length <= 64 ? message.token : undefined;
  switch (message.type) {
    case "join": {
      const name = cleanName(message.name);
      return name ? { type: "join", name, token } : null;
    }
    case "state":
      return isNetPose(message.pose) ? { type: "state", pose: message.pose } : null;
    case "chat": {
      const text = cleanChat(message.text);
      return text ? { type: "chat", text } : null;
    }
    case "hit": {
      if (typeof message.target !== "string" || !isNumberWithin(message.damage, 0, 1000)) {
        return null;
      }
      const hit = {
        type: "hit" as const,
        target: message.target,
        damage: Math.min(MOST_DAMAGE_PER_HIT, message.damage),
      };
      if (message.weapon === undefined) {
        return hit;
      }
      return isWeapon(message.weapon) ? { ...hit, weapon: message.weapon } : null;
    }
    case "duel": {
      const action = message.action as DuelAction;
      if (!["challenge", "accept", "decline", "cancel"].includes(action)) {
        return null;
      }
      if (action !== "challenge") {
        return { type: "duel", action };
      }
      return typeof message.target === "string" && message.target.length <= 32
        ? { type: "duel", action, target: message.target }
        : null;
    }
    case "respawn":
      return { type: "respawn" };
    case "leave":
      return { type: "leave" };
    default:
      return null;
  }
}

const METERS_PER_DEGREE_LATITUDE = 111_320;

/** How far apart two players are, in metres, height included. */
export function metersBetween(a: NetPose, b: NetPose): number {
  const north = (a.lat - b.lat) * METERS_PER_DEGREE_LATITUDE;
  const east = (a.lng - b.lng) * METERS_PER_DEGREE_LATITUDE * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(north, east, a.altitude - b.altitude);
}

/** True if a player is knocked out or caught, and so can neither hit nor be hit. */
export function isDown(pose: NetPose): boolean {
  return pose.action === "down" || (pose.health ?? 100) <= 0;
}

/**
 * True if getting from one pose to the next is not movement but a teleport, which must be
 * shown at once rather than glided over: a respawn, getting in or out of a vehicle, or a
 * jump too long to be anything else.
 */
function isJump(a: NetPose, b: NetPose): boolean {
  return a.mode !== b.mode || a.spawn !== b.spawn || metersBetween(a, b) > TELEPORT_METERS;
}

/** One update about another player, and when it arrived, in milliseconds. */
export interface TimedPose {
  at: number;
  pose: NetPose;
}

/** Turns from one angle towards another the short way round, a share of the way. */
function blendAngle(from: number, to: number, share: number): number {
  const turn = ((((to - from) % 360) + 540) % 360) - 180;
  return (from + turn * share + 360) % 360;
}

/**
 * Where another player was at a moment, blended between the updates on either side of it,
 * so they glide rather than jump. Before the first update they are where it says; after the
 * last, they stay there. Updates must be in the order they arrived.
 */
export function blendPose(updates: TimedPose[], at: number): NetPose | null {
  if (updates.length === 0) {
    return null;
  }
  if (at <= updates[0].at) {
    return updates[0].pose;
  }
  const last = updates[updates.length - 1];
  if (at >= last.at) {
    return last.pose;
  }
  let index = 1;
  while (updates[index].at < at) {
    index += 1;
  }
  const before = updates[index - 1];
  const after = updates[index];
  const share = (at - before.at) / (after.at - before.at || 1);
  const a = before.pose;
  const b = after.pose;
  if (isJump(a, b)) {
    return share < 0.5 ? a : b;
  }
  const mix = (from: number, to: number): number => from + (to - from) * share;
  return {
    ...(share < 0.5 ? a : b),
    lng: mix(a.lng, b.lng),
    lat: mix(a.lat, b.lat),
    altitude: mix(a.altitude, b.altitude),
    heading: blendAngle(a.heading, b.heading, share),
    pitch: mix(a.pitch, b.pitch),
    roll: mix(a.roll, b.roll),
    speed: mix(a.speed, b.speed),
    rotor: mix(a.rotor, b.rotor),
  };
}

/**
 * Where a player was at a moment, or where they are probably going if the updates have not
 * caught up with it yet: on from the last update at the speed of the last two, for up to
 * MOST_EXTRAPOLATION_MS, and after that staying there until an update comes.
 */
export function projectPose(updates: TimedPose[], at: number): NetPose | null {
  const pose = blendPose(updates, at);
  const last = updates[updates.length - 1];
  const before = updates[updates.length - 2];
  if (!pose || !before || at <= last.at || isJump(before.pose, last.pose)) {
    return pose;
  }
  const late = Math.min(at - last.at, MOST_EXTRAPOLATION_MS);
  const share = late / Math.max(last.at - before.at, SHORTEST_SPEED_SAMPLE_MS);
  const carryOn = (from: number, to: number): number => to + (to - from) * share;
  return {
    ...last.pose,
    lng: carryOn(before.pose.lng, last.pose.lng),
    lat: carryOn(before.pose.lat, last.pose.lat),
    altitude: carryOn(before.pose.altitude, last.pose.altitude),
  };
}

/** Turning from one heading to another the short way round, in degrees. */
function shortestTurn(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/** Follows one other player from the updates that arrive about them, smoothly. */
export interface PoseFollower {
  /** An update has arrived, at a moment by this computer's clock, in milliseconds. */
  add(pose: NetPose, receivedAt: number): void;
  /** Where to draw the player at a moment by this computer's clock, or null before any update. */
  poseAt(now: number): NetPose | null;
}

/**
 * Keeps another player moving smoothly whatever the network does. Updates are placed by when
 * they were sent, not when they arrived, so a burst after a stall replays in order rather than
 * all at once. While updates are late the player carries on, then waits (projectPose). When
 * the next update shows they are somewhere else, what is drawn does not snap there: the gap is
 * remembered and closes over a moment. Teleports (isJump) are still shown at once.
 */
export function createPoseFollower(): PoseFollower {
  const updates: TimedPose[] = [];
  const clockGaps: { at: number; gap: number }[] = [];
  /** How far our clock is ahead of the sender's, plus the fastest delivery lately. */
  let clockGap = 0;
  /** What is added to the true pose, fading away, since a late update moved it. */
  let correction = { lng: 0, lat: 0, altitude: 0, heading: 0, pitch: 0, roll: 0 };
  let correctedAt = 0;

  const truePoseAt = (now: number): NetPose | null =>
    projectPose(updates, now - clockGap - BLEND_DELAY_MS);

  function poseAt(now: number): NetPose | null {
    const pose = truePoseAt(now);
    if (!pose) {
      return null;
    }
    const left = Math.exp(-(now - correctedAt) / CATCH_UP_MS);
    return {
      ...pose,
      lng: pose.lng + correction.lng * left,
      lat: pose.lat + correction.lat * left,
      altitude: pose.altitude + correction.altitude * left,
      heading: (pose.heading + correction.heading * left + 360) % 360,
      pitch: pose.pitch + correction.pitch * left,
      roll: pose.roll + correction.roll * left,
    };
  }

  return {
    add(pose, receivedAt) {
      const shownBefore = poseAt(receivedAt);
      const previous = updates[updates.length - 1];
      const sent = pose.sentAt ?? receivedAt;
      clockGaps.push({ at: receivedAt, gap: receivedAt - sent });
      while (clockGaps[0].at < receivedAt - CLOCK_WINDOW_MS) {
        clockGaps.shift();
      }
      clockGap = Math.min(...clockGaps.map((entry) => entry.gap));
      // Kept in order even if the sender's clock is set back.
      const at = previous ? Math.max(sent, previous.at + 1) : sent;
      updates.push({ at, pose });
      while (updates.length > 2 && updates[1].at < at - UPDATES_KEPT_MS) {
        updates.shift();
      }
      const shownAfter = truePoseAt(receivedAt);
      correctedAt = receivedAt;
      correction =
        shownBefore && shownAfter && !isJump(shownBefore, shownAfter)
          ? {
              lng: shownBefore.lng - shownAfter.lng,
              lat: shownBefore.lat - shownAfter.lat,
              altitude: shownBefore.altitude - shownAfter.altitude,
              heading: shortestTurn(shownAfter.heading, shownBefore.heading),
              pitch: shownBefore.pitch - shownAfter.pitch,
              roll: shownBefore.roll - shownAfter.roll,
            }
          : { lng: 0, lat: 0, altitude: 0, heading: 0, pitch: 0, roll: 0 };
    },
    poseAt,
  };
}
