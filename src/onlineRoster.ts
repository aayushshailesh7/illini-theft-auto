import type { ViewCenter } from "./gameStage";
import {
  createPoseFollower,
  FULL_HEALTH,
  MOST_PLAYERS,
  type NetPlayer,
  type NetPose,
  type PoseFollower,
} from "./netSync";
import { STARTING_HEADING, STARTING_SPOT } from "./places";
import { movePosition } from "./walk";
import type { OtherPlayer } from "./worldPlayers";

/**
 * Players start in an oval reaching this far along Green Street and across it: big enough for
 * the whole world (MOST_PLAYERS) to stand in it at least a metre apart.
 */
export const MEETING_ALONG_METERS = 40;
const MEETING_ACROSS_METERS = 8;
/** Stepping round by this angle, like the seeds of a sunflower, spreads players out evenly. */
const GOLDEN_ANGLE_RADIANS = Math.PI * (3 - Math.sqrt(5));

/**
 * Where a player starts in the online world, by the order they joined it: spread over an oval
 * on Green Street, all facing the middle of it, so that players see each other straight away
 * and do not start inside each other. The first stand nearest the middle, so a few friends
 * start close together; the first of all is just behind it, looking the way a single player
 * starts off.
 */
export function meetingSpot(index: number): ViewCenter {
  const angle = Math.PI + index * GOLDEN_ANGLE_RADIANS;
  const outwards = Math.sqrt(Math.min(1, (index + 1) / MOST_PLAYERS));
  const along = Math.cos(angle) * MEETING_ALONG_METERS * outwards;
  const across = Math.sin(angle) * MEETING_ACROSS_METERS * outwards;
  const towardsMiddle = (Math.atan2(-across, -along) * 180) / Math.PI;
  return {
    position: movePosition(STARTING_SPOT, STARTING_HEADING, along, across),
    heading: (STARTING_HEADING + towardsMiddle + 360) % 360,
  };
}

interface RosterPlayer extends NetPlayer {
  isAway: boolean;
  follower: PoseFollower;
  health: number;
  hurtAt: number;
  wins: number;
  knockouts: number;
}

/** One line of the player list. */
export interface RosterEntry {
  id: string;
  name: string;
  color: string;
  isMe: boolean;
  /** Their connection dropped and they may be coming back. */
  isAway: boolean;
}

/** Who is in the online world, and where the others near enough to see are. */
export interface Roster {
  /** Now in the world with these players, one of them this player. */
  reset(world: { you: string; players: NetPlayer[] }): void;
  clear(): void;
  add(player: NetPlayer): void;
  remove(id: string): void;
  setAway(id: string, isAway: boolean): void;
  setPose(id: string, pose: NetPose, receivedAt: number): void;
  /** A player went out of sight: they are not drawn until a new position comes. */
  hide(id: string): void;
  /** A player's health from the server; `hurtAt` is when, if this was a hit. */
  setHealth(id: string, health: number, hurtAt: number | null): void;
  setStats(id: string, wins: number, knockouts: number): void;
  /** This player's own number in the world, or "" when in none. */
  me(): string;
  nameOf(id: string): string;
  statsOf(id: string): { wins: number; knockouts: number };
  /** How many are in the world, counting this player. */
  count(): number;
  /** Everyone, this player first, then the others by name. */
  list(): RosterEntry[];
  /** This player's place in the order people joined. */
  myIndex(): number;
  /** The other players, for drawing at this moment: only those out playing, seen so far. */
  othersAt(now: number): OtherPlayer[];
}

export function createRoster(): Roster {
  const players = new Map<string, RosterPlayer>();
  let you = "";

  function add(player: NetPlayer): void {
    const known = players.get(player.id);
    players.set(player.id, {
      ...player,
      isAway: player.isAway ?? false,
      // Someone already known keeps their movement, so coming back after a dropped connection
      // does not make them jump.
      follower: known?.follower ?? createPoseFollower(),
      health: known?.health ?? FULL_HEALTH,
      hurtAt: known?.hurtAt ?? -Infinity,
      wins: player.wins ?? known?.wins ?? 0,
      knockouts: player.knockouts ?? known?.knockouts ?? 0,
    });
  }

  return {
    reset(world) {
      you = world.you;
      const present = new Set(world.players.map((player) => player.id));
      for (const id of players.keys()) {
        if (!present.has(id)) {
          players.delete(id);
        }
      }
      world.players.forEach(add);
    },
    clear() {
      players.clear();
      you = "";
    },
    add,
    remove(id) {
      players.delete(id);
    },
    setAway(id, isAway) {
      const player = players.get(id);
      if (player) {
        player.isAway = isAway;
      }
    },
    setPose(id, pose, receivedAt) {
      if (id !== you) {
        players.get(id)?.follower.add(pose, receivedAt);
      }
    },
    hide(id) {
      const player = players.get(id);
      if (player) {
        // A new follower knows no position, so the player is not drawn until one comes.
        player.follower = createPoseFollower();
      }
    },
    setHealth(id, health, hurtAt) {
      const player = players.get(id);
      if (player) {
        player.health = health;
        player.hurtAt = hurtAt ?? player.hurtAt;
      }
    },
    setStats(id, wins, knockouts) {
      const player = players.get(id);
      if (player) {
        player.wins = wins;
        player.knockouts = knockouts;
      }
    },
    me: () => you,
    nameOf: (id) => players.get(id)?.name ?? "A player",
    statsOf(id) {
      const player = players.get(id);
      return { wins: player?.wins ?? 0, knockouts: player?.knockouts ?? 0 };
    },
    count: () => players.size,
    list() {
      const entries = [...players.values()].map((player) => ({
        id: player.id,
        name: player.name,
        color: player.color,
        isMe: player.id === you,
        isAway: player.isAway,
      }));
      return entries.sort(
        (a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name),
      );
    },
    myIndex: () => Math.max(0, [...players.keys()].indexOf(you)),
    othersAt(now) {
      const others: OtherPlayer[] = [];
      for (const player of players.values()) {
        const pose = player.id === you ? null : player.follower.poseAt(now);
        if (pose) {
          others.push({
            id: player.id,
            name: player.name,
            color: player.color,
            isAway: player.isAway,
            health: player.health,
            hurtAt: player.hurtAt,
            pose,
          });
        }
      }
      return others;
    },
  };
}
