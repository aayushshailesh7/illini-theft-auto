import {
  CLOSE_CODES,
  CLOSE_REASONS,
  COME_BACK_WITHIN_MS,
  degreesApart,
  FULL_HEALTH,
  headingBetween,
  HEALTH_BACK_PER_SECOND,
  HEALTH_REST_MS,
  isDown,
  metersBetween,
  MOST_MESSAGE_BYTES,
  MOST_PLAYERS,
  parseClientMessage,
  PLAYER_COLORS,
  PUNCH_LAG_ALLOWANCE_METERS,
  RESPAWN_AFTER_MS,
  secureRandom,
  WEAPONS,
  type ClientMessage,
  type DuelAction,
  type NetDuel,
  type NetPlayer,
  type NetPose,
  type ServerMessage,
  type Weapon,
} from "../src/netSync.ts";
import { isOffensiveName, uniqueName } from "../src/playerNames.ts";
import { TUNABLES } from "../src/tunables.ts";
import { checkMove, type AcceptedMove } from "./movement.ts";

export { COME_BACK_WITHIN_MS };

/**
 * Each connection may send this many messages a second; more are dropped, far more closes it.
 * The game sends at most 12 positions a second, and a punch or a duel key now and then.
 */
const MESSAGES_PER_SECOND = 30;
const CLOSE_ABOVE_MESSAGES_PER_SECOND = 120;
/**
 * The most players from one address at once: a few tabs, or friends behind one home router.
 * A whole campus network can share one address, so this is generous.
 */
export const MOST_CONNECTIONS_PER_ADDRESS = 8;
/**
 * Interest management: each player is sent the positions only of players within VIEW_METERS,
 * about as far as the haze lets anyone be seen, and keeps getting them until they are beyond
 * LOSE_VIEW_METERS (the gap stops a player on the edge flickering in and out). Every update
 * (12 a second) comes only from the FULL_RATE_NEIGHBOURS nearest players within NEAR_METERS;
 * other near players come at most every CROWD_UPDATE_EVERY_MS, and those further off every
 * FAR_UPDATE_EVERY_MS, as they are small on screen and the game smooths between updates. In a
 * crowd of 100 this keeps what each player is sent to under 500 updates a second, not 1,200.
 */
export const VIEW_METERS = 300;
export const LOSE_VIEW_METERS = 340;
export const NEAR_METERS = 120;
export const FULL_RATE_NEIGHBOURS = 16;
export const CROWD_UPDATE_EVERY_MS = 250;
export const FAR_UPDATE_EVERY_MS = 500;
/** How often each player's nearest neighbours are worked out again. */
const NEAREST_EVERY_MS = 1000;
/** A player making impossible moves is put back at most this often. */
const CORRECTION_EVERY_MS = 500;

/** One player's link to the server, as the world sees it. */
export interface Connection {
  send(message: ServerMessage): void;
  /** Ends the connection, with one of CLOSE_CODES saying why. */
  close(code: number): void;
  /** Where the connection comes from; null for the server's own computer, which is never limited. */
  address?: string | null;
  /**
   * Keeps what changes often about this connection's player with the connection itself, where
   * a server that sleeps between messages can find it again; null when it has no player now.
   */
  remember?(record: ConnectionRecord | null): void;
}

/** What the server does with one connection's messages, and when it closes. */
export interface Session {
  receive(raw: string): void;
  closed(): void;
}

/** A player's place in the world as it is saved: enough to rebuild the world after a sleep. */
export interface MemberRecord {
  id: string;
  name: string;
  color: string;
  /** A secret that lets this player back in after their connection drops. */
  token: string;
  /** While their connection is down, when their place stops being kept; otherwise null. */
  awayUntil: number | null;
  /** This session's duels won and players knocked out. */
  wins?: number;
  knockouts?: number;
}

/** A duel as it is saved: who, how far along, and the score. */
export interface DuelRecord {
  id: string;
  /** The challenger, then the player challenged. */
  players: [string, string];
  state: "offered" | "countdown" | "fighting" | "between";
  scores: [number, number];
  /** When a countdown ends and the round starts; for an offer, when it is withdrawn. */
  until: number;
}

/**
 * The world as it is saved. It changes seldom: when players come and go, or duels move on.
 * Positions change many times a second and are not in it.
 */
export interface WorldRecord {
  /** Everyone with a place, in the order they joined. */
  members: MemberRecord[];
  duels?: DuelRecord[];
}

/** What changes often about a connected player: kept with their connection, not saved. */
export interface ConnectionRecord {
  memberId: string;
  /** Where they last said they were, which punches are checked against. */
  pose: NetPose | null;
  /** When the server last accepted a punch from them. */
  lastPunchAt: number;
  /**
   * Their health as the server keeps it: its value at a moment, when they were last hurt, and
   * when they were knocked out (null while on their feet). The server decides these, not the
   * player's own game.
   */
  health?: number;
  healthAt?: number;
  hurtAt?: number;
  downAt?: number | null;
  /** Their last position out playing that the server accepted, and their last placement. */
  moved?: AcceptedMove | null;
  placedAt?: number;
}

/** Why the server threw a claimed hit away. */
export type DroppedHit =
  | "target-not-in-world"
  | "hit-self"
  | "target-away"
  | "no-position"
  | "attacker-not-on-foot"
  | "target-not-on-foot"
  | "attacker-down"
  | "target-down"
  | "out-of-range"
  | "not-facing"
  | "duel-not-started"
  | "in-a-duel"
  | "cooldown";

/** What the world needs from the server it runs on. */
export interface WorldServices {
  now(): number;
  random(): number;
  comeBackWithinMs?: number;
  /** The world's record changed and can be saved. */
  save(record: WorldRecord): void;
  /** The world wants wake() called at this time, to let go of anyone who has not come back. */
  wakeAt(time: number | null): void;
  /** Told about each hit thrown away, for logging while developing. */
  onDroppedHit?(reason: DroppedHit, from: string, target: string): void;
  /** Told about each move refused as too fast, for logging while developing. */
  onRefusedMove?(id: string): void;
}

/** The one shared world: everyone in it, where they are, and their fights. */
export interface World {
  /** Takes a player in, or back in with their token. */
  join(connection: Connection, hello: { name: string; token?: string }): void;
  /** A message from a player in the world (joining is join's). */
  receive(connection: Connection, message: ClientMessage): void;
  /** A player's connection has closed: their place is kept for a while. */
  closed(connection: Connection): void;
  /** Lets go of anyone whose place is no longer kept. */
  wake(): void;
  /** Whether a connection belongs to a player in the world. */
  has(connection: Connection): boolean;
  /** How many players have a place, counting those reconnecting. */
  playerCount(): number;
}

interface Member extends MemberRecord {
  connection: Connection | null;
  pose: NetPose | null;
  lastPunchAt: number;
  health: number;
  healthAt: number;
  hurtAt: number;
  downAt: number | null;
  wins: number;
  knockouts: number;
  moved: AcceptedMove | null;
  placedAt: number;
  correctedAt: number;
  /** The players this one can see, and is seen by: always both ways. */
  sees: Set<string>;
  /** When this player's position was last sent to each player who sees them. */
  sentTo: Map<string, number>;
  /** The players nearest this one, sent to them at the full rate, and when they were found. */
  nearest: Set<string>;
  nearestAt: number;
}

/** A member's health now: what it was, plus what has come back since they rested. */
function healthNow(member: Member, time: number): number {
  if (member.downAt !== null) {
    return 0;
  }
  const restedSince = Math.max(member.healthAt, member.hurtAt + HEALTH_REST_MS);
  const back = (Math.max(0, time - restedSince) / 1000) * HEALTH_BACK_PER_SECOND;
  return Math.min(FULL_HEALTH, member.health + back);
}

/** Turns a player away: the reason first, then the connection closed with its code. */
export function turnAway(
  connection: Connection,
  code: number,
  message = CLOSE_REASONS[code],
): void {
  connection.send({ type: "error", message });
  connection.close(code);
}

/** Lets a connection send so many messages a second: more are dropped, and a flood ends it. */
export function createMessageGate(now: () => number) {
  let windowStart = now();
  let messagesInWindow = 0;
  return {
    admit(raw: string): "ok" | "drop" | "close" {
      if (raw.length > MOST_MESSAGE_BYTES) {
        return "drop";
      }
      const time = now();
      if (time - windowStart >= 1000) {
        windowStart = time;
        messagesInWindow = 0;
      }
      messagesInWindow += 1;
      if (messagesInWindow > CLOSE_ABOVE_MESSAGES_PER_SECOND) {
        return "close";
      }
      return messagesInWindow > MESSAGES_PER_SECOND ? "drop" : "ok";
    },
  };
}

/** A random string of letters and digits. */
function randomText(random: () => number, length: number): string {
  let text = "";
  while (text.length < length) {
    text += Math.floor(random() * 36).toString(36);
  }
  return text;
}

/**
 * Why a punch cannot have happened, going by the server's own last-known positions, or null
 * if it can. A player's client says who they hit, but it is not simply believed.
 */
function whyDropped(
  attacker: Member,
  targetId: string,
  target: Member | undefined,
  time: number,
  weapon: Weapon,
  duelOf: (id: string) => DuelRecord | undefined,
): DroppedHit | null {
  if (targetId === attacker.id) {
    return "hit-self";
  }
  if (!target) {
    return "target-not-in-world";
  }
  if (!target.connection) {
    return "target-away";
  }
  if (!attacker.pose || !target.pose) {
    return "no-position";
  }
  if (attacker.pose.mode !== "walking") {
    return "attacker-not-on-foot";
  }
  if (target.pose.mode !== "walking") {
    return "target-not-on-foot";
  }
  if (attacker.downAt !== null || isDown(attacker.pose)) {
    return "attacker-down";
  }
  if (target.downAt !== null || isDown(target.pose)) {
    return "target-down";
  }
  const { reachMeters, cooldownMs, aimDegrees } = WEAPONS[weapon];
  if (metersBetween(attacker.pose, target.pose) > reachMeters + PUNCH_LAG_ALLOWANCE_METERS) {
    return "out-of-range";
  }
  // The attacker must be facing their target: nobody is hit by someone looking the other way.
  const offAim = degreesApart(attacker.pose.heading, headingBetween(attacker.pose, target.pose));
  if (offAim > aimDegrees) {
    return "not-facing";
  }
  // Duellists only fight each other, and only once the countdown is over.
  const duel = duelOf(attacker.id);
  const targetDuel = duelOf(target.id);
  const isActive = (candidate: DuelRecord | undefined): candidate is DuelRecord =>
    candidate !== undefined && candidate.state !== "offered";
  if (isActive(duel) || isActive(targetDuel)) {
    if (!duel || duel !== targetDuel) {
      return "in-a-duel";
    }
    if (duel.state !== "fighting") {
      return "duel-not-started";
    }
  }
  if (time - attacker.lastPunchAt < cooldownMs) {
    return "cooldown";
  }
  return null;
}

/** The colour fewest players have, so that nearby players are told apart as long as can be. */
function leastUsedColor(members: Iterable<Member>): string {
  const uses = new Map(PLAYER_COLORS.map((color) => [color, 0]));
  for (const member of members) {
    uses.set(member.color, (uses.get(member.color) ?? 0) + 1);
  }
  let best = PLAYER_COLORS[0];
  for (const color of PLAYER_COLORS) {
    if ((uses.get(color) ?? 0) < (uses.get(best) ?? 0)) {
      best = color;
    }
  }
  return best;
}

/** True if two players can see each other: both out playing, and near enough. */
function canSee(a: Member, b: Member, wasSeeing: boolean): boolean {
  if (!a.connection || !b.connection || !a.pose || !b.pose) {
    return false;
  }
  if (a.pose.mode === "watching" || b.pose.mode === "watching") {
    return false;
  }
  return metersBetween(a.pose, b.pose) < (wasSeeing ? LOSE_VIEW_METERS : VIEW_METERS);
}

/**
 * The one shared world, run from its saved record and the connections still open to it, so that
 * a server that sleeps between messages can pick it up again. It passes each player's position
 * only to the players near enough to see them (interest management), refuses moves too fast to
 * be real, gives every player a name of their own, decides fights, and keeps a player's place
 * for a while when their connection drops.
 */
export function createWorld(
  record: WorldRecord,
  services: WorldServices,
  connected: [Connection, ConnectionRecord][] = [],
): World {
  const comeBackWithinMs = services.comeBackWithinMs ?? COME_BACK_WITHIN_MS;
  const members = new Map<string, Member>();
  const fresh = () => ({
    connection: null,
    pose: null,
    lastPunchAt: -Infinity,
    health: FULL_HEALTH,
    healthAt: 0,
    hurtAt: -Infinity,
    downAt: null,
    moved: null,
    placedAt: -Infinity,
    correctedAt: -Infinity,
    sees: new Set<string>(),
    sentTo: new Map<string, number>(),
    nearest: new Set<string>(),
    nearestAt: -Infinity,
  });
  for (const saved of record.members) {
    members.set(saved.id, {
      ...saved,
      ...fresh(),
      wins: saved.wins ?? 0,
      knockouts: saved.knockouts ?? 0,
    });
  }
  const memberOf = new Map<Connection, Member>();
  for (const [connection, live] of connected) {
    const member = members.get(live.memberId);
    if (member) {
      member.connection = connection;
      member.pose = live.pose;
      member.lastPunchAt = live.lastPunchAt;
      member.health = live.health ?? FULL_HEALTH;
      member.healthAt = live.healthAt ?? 0;
      member.hurtAt = live.hurtAt ?? -Infinity;
      member.downAt = live.downAt ?? null;
      member.moved = live.moved ?? null;
      member.placedAt = live.placedAt ?? -Infinity;
      memberOf.set(connection, member);
    }
  }
  // Who sees whom is not saved: after a sleep it is worked out again as players move.
  let duels: DuelRecord[] = [...(record.duels ?? [])];

  const playerOf = (member: Member): NetPlayer => ({
    id: member.id,
    name: member.name,
    color: member.color,
    ...(member.connection ? {} : { isAway: true }),
    ...(member.wins > 0 ? { wins: member.wins } : {}),
    ...(member.knockouts > 0 ? { knockouts: member.knockouts } : {}),
  });

  function save(): void {
    services.save({
      members: [...members.values()].map(
        ({ id, name, color, token, awayUntil, wins, knockouts }) => ({
          id,
          name,
          color,
          token,
          awayUntil,
          wins,
          knockouts,
        }),
      ),
      duels,
    });
  }

  function scheduleWake(): void {
    const times = [...members.values()].flatMap((member) =>
      member.awayUntil === null ? [] : [member.awayUntil],
    );
    services.wakeAt(times.length > 0 ? Math.min(...times) : null);
  }

  function remember(member: Member): void {
    member.connection?.remember?.({
      memberId: member.id,
      pose: member.pose,
      lastPunchAt: member.lastPunchAt,
      health: member.health,
      healthAt: member.healthAt,
      hurtAt: member.hurtAt,
      downAt: member.downAt,
      moved: member.moved,
      placedAt: member.placedAt,
    });
  }

  function forget(connection: Connection): void {
    memberOf.delete(connection);
    connection.remember?.(null);
  }

  /** To everyone in the world: who is in it, and changes to the player list. */
  function broadcast(message: ServerMessage, except?: string): void {
    for (const member of members.values()) {
      if (member.id !== except) {
        member.connection?.send(message);
      }
    }
  }

  /** To a player and everyone who can see them: news about them, such as their health. */
  function tellNear(member: Member, message: ServerMessage): void {
    member.connection?.send(message);
    for (const id of member.sees) {
      members.get(id)?.connection?.send(message);
    }
  }

  /** Sends one player everything about another just come into sight. */
  function show(viewer: Member, shown: Member, time: number): void {
    if (shown.pose) {
      viewer.connection?.send({ type: "state", id: shown.id, pose: shown.pose });
      shown.sentTo.set(viewer.id, time);
    }
    const health = Math.round(healthNow(shown, time));
    if (health < FULL_HEALTH) {
      viewer.connection?.send({ type: "vitals", id: shown.id, health, by: null, weapon: null });
    }
  }

  /** Two players stop seeing each other; each is told, unless they are leaving anyway. */
  function unlink(a: Member, b: Member, shouldTell: boolean): void {
    a.sees.delete(b.id);
    b.sees.delete(a.id);
    a.sentTo.delete(b.id);
    b.sentTo.delete(a.id);
    if (shouldTell) {
      a.connection?.send({ type: "gone-from-view", id: b.id });
      b.connection?.send({ type: "gone-from-view", id: a.id });
    }
  }

  function unlinkAll(member: Member, shouldTell: boolean): void {
    for (const id of [...member.sees]) {
      const other = members.get(id);
      if (other) {
        unlink(member, other, shouldTell);
      }
    }
  }

  /** The players nearest a player, of those they see: worked out again once a second. */
  function nearestTo(viewer: Member, time: number): Set<string> {
    if (time - viewer.nearestAt < NEAREST_EVERY_MS || !viewer.pose) {
      return viewer.nearest;
    }
    const from = viewer.pose;
    const byDistance = [...viewer.sees].flatMap((id) => {
      const pose = members.get(id)?.pose;
      return pose ? [{ id, meters: metersBetween(from, pose) }] : [];
    });
    byDistance.sort((a, b) => a.meters - b.meters);
    viewer.nearest = new Set(byDistance.slice(0, FULL_RATE_NEIGHBOURS).map((each) => each.id));
    viewer.nearestAt = time;
    return viewer.nearest;
  }

  /**
   * A player has moved: works out who now sees them and whom they see, sends each newcomer to
   * the view everything about the other, tells players who drifted apart, and sends the new
   * position to those still in sight (less often to those far off).
   */
  function updateViews(member: Member, time: number): void {
    for (const other of members.values()) {
      if (other === member) {
        continue;
      }
      const wasSeeing = member.sees.has(other.id);
      const isSeeing = canSee(member, other, wasSeeing);
      if (isSeeing && !wasSeeing) {
        member.sees.add(other.id);
        other.sees.add(member.id);
        show(other, member, time);
        show(member, other, time);
      } else if (!isSeeing && wasSeeing) {
        unlink(member, other, true);
      } else if (isSeeing && member.pose && other.pose) {
        const isNear = metersBetween(member.pose, other.pose) <= NEAR_METERS;
        const every =
          isNear && nearestTo(other, time).has(member.id)
            ? 0
            : isNear
              ? CROWD_UPDATE_EVERY_MS
              : FAR_UPDATE_EVERY_MS;
        // A player coming to a stop is always sent, so nobody is left drawn a little off.
        const hasStopped = Math.abs(member.pose.speed) < 0.1;
        const lastSent = member.sentTo.get(other.id) ?? -Infinity;
        if (hasStopped || time - lastSent >= every) {
          other.connection?.send({ type: "state", id: member.id, pose: member.pose });
          member.sentTo.set(other.id, time);
        }
      }
    }
  }

  const duelOf = (id: string): DuelRecord | undefined =>
    duels.find((duel) => duel.players.includes(id));

  /** A duel as its two players are told about it. */
  function duelView(
    duel: DuelRecord,
    ending: { winner: string | null; reason: NetDuel["reason"] } | null = null,
  ): NetDuel {
    return {
      id: duel.id,
      challenger: duel.players[0],
      challenged: duel.players[1],
      state: ending ? "over" : duel.state,
      scores: duel.scores,
      target: TUNABLES.pvp.duelKnockoutsToWin,
      startsInMs: duel.state === "countdown" ? Math.max(0, duel.until - services.now()) : 0,
      winner: ending?.winner ?? null,
      reason: ending?.reason ?? null,
    };
  }

  function tellDuellists(duel: DuelRecord, view = duelView(duel)): void {
    for (const id of duel.players) {
      members.get(id)?.connection?.send({ type: "duel", duel: view });
    }
  }

  /** Ends a duel and tells both players how. */
  function endDuel(duel: DuelRecord, winner: string | null, reason: NetDuel["reason"]): void {
    duels = duels.filter((other) => other !== duel);
    // The win is counted first, so the result the players are shown includes it.
    const victor = winner ? members.get(winner) : undefined;
    if (victor && reason !== "declined" && reason !== "cancelled" && reason !== "expired") {
      victor.wins += 1;
      tellStats(victor);
    }
    tellDuellists(duel, duelView(duel, { winner, reason }));
    save();
  }

  function tellStats(member: Member): void {
    broadcast({
      type: "stats",
      id: member.id,
      wins: member.wins,
      knockouts: member.knockouts,
    });
  }

  /** Sets a member's health and tells them and those near, so health bars and their game agree. */
  function setHealth(
    member: Member,
    health: number,
    time: number,
    by: Member | null = null,
    weapon: Weapon | null = null,
  ): void {
    member.health = Math.max(0, Math.min(FULL_HEALTH, health));
    member.healthAt = time;
    if (by) {
      member.hurtAt = time;
    }
    remember(member);
    tellNear(member, {
      type: "vitals",
      id: member.id,
      health: Math.round(member.health),
      by: by?.id ?? null,
      weapon,
    });
  }

  /** Withdraws offers nobody answered, and starts rounds whose countdown has run out. */
  function tickDuels(time: number): void {
    for (const duel of [...duels]) {
      if (duel.state === "offered" && time > duel.until) {
        endDuel(duel, null, "expired");
      } else if (duel.state === "countdown" && time >= duel.until) {
        duel.state = "fighting";
      }
    }
  }

  /** Starts the countdown to a duel's next round, with both players at full health. */
  function startRound(duel: DuelRecord, time: number): void {
    duel.state = "countdown";
    duel.until = time + TUNABLES.pvp.duelCountdownSeconds * 1000;
    for (const id of duel.players) {
      const player = members.get(id);
      if (player && player.downAt === null) {
        setHealth(player, FULL_HEALTH, time);
      }
    }
    tellDuellists(duel);
    save();
  }

  /**
   * A member is knocked out: by another player, who is credited, or by anything else (a
   * fall, a crash). In a duel being fought, their opponent scores, and may have won.
   */
  function knockOut(member: Member, by: Member | null, time: number): void {
    member.downAt = time;
    remember(member);
    if (by) {
      by.knockouts += 1;
      tellStats(by);
    }
    const duel = duelOf(member.id);
    if (duel && duel.state === "fighting") {
      const scorer = duel.players[0] === member.id ? 1 : 0;
      duel.scores[scorer] += 1;
      if (duel.scores[scorer] >= TUNABLES.pvp.duelKnockoutsToWin) {
        endDuel(duel, duel.players[scorer], "won");
      } else {
        // The next round's countdown starts when the one knocked out is back on their feet.
        duel.state = "between";
        tellDuellists(duel);
      }
    }
    save();
  }

  function handleDuel(member: Member, action: DuelAction, targetId: string | undefined): void {
    const time = services.now();
    tickDuels(time);
    const duel = duelOf(member.id);
    if (action === "challenge") {
      const target = targetId ? members.get(targetId) : undefined;
      const canChallenge =
        target !== undefined &&
        target !== member &&
        target.connection !== null &&
        !duel &&
        !duelOf(target.id);
      if (target && canChallenge) {
        const offer: DuelRecord = {
          id: `d${randomText(services.random, 6)}`,
          players: [member.id, target.id],
          state: "offered",
          scores: [0, 0],
          until: time + TUNABLES.pvp.duelOfferSeconds * 1000,
        };
        duels.push(offer);
        tellDuellists(offer);
        save();
      }
      return;
    }
    if (!duel) {
      return;
    }
    const isChallenged = duel.players[1] === member.id;
    if (action === "accept" && duel.state === "offered" && isChallenged) {
      startRound(duel, time);
    } else if (action === "decline" && duel.state === "offered" && isChallenged) {
      endDuel(duel, null, "declined");
    } else if (action === "cancel") {
      // Withdrawing an offer costs nothing; walking out of a duel under way gives it away.
      const other = duel.players[0] === member.id ? duel.players[1] : duel.players[0];
      endDuel(
        duel,
        duel.state === "offered" ? null : other,
        duel.state === "offered" ? "cancelled" : "left",
      );
    }
  }

  /** A member who has gone gives up any duel: an offer is withdrawn, a fight is forfeited. */
  function leaveDuel(member: Member): void {
    const duel = duelOf(member.id);
    if (duel) {
      const other = duel.players[0] === member.id ? duel.players[1] : duel.players[0];
      endDuel(duel, duel.state === "offered" ? null : other, "left");
    }
  }

  /** Takes a player out for good, and tells the others. */
  function remove(member: Member): void {
    leaveDuel(member);
    unlinkAll(member, false);
    members.delete(member.id);
    if (member.connection) {
      forget(member.connection);
    }
    broadcast({ type: "player-left", id: member.id });
    save();
    scheduleWake();
  }

  /** Names everyone else has, for keeping each player's own. */
  const namesBesides = (member: Member | null): string[] =>
    [...members.values()].filter((other) => other !== member).map((other) => other.name);

  function welcome(member: Member): void {
    member.connection?.send({
      type: "joined",
      you: member.id,
      token: member.token,
      name: member.name,
      players: [...members.values()].map(playerOf),
    });
    // Coming back after a dropped connection: who is near, worked out afresh.
    const time = services.now();
    updateViews(member, time);
    const duel = duelOf(member.id);
    if (duel) {
      member.connection?.send({ type: "duel", duel: duelView(duel) });
    }
  }

  /** Whether this address already has as many players in the world as one address may. */
  function isAddressFull(connection: Connection): boolean {
    const address = connection.address ?? null;
    if (address === null) {
      return false;
    }
    let count = 0;
    for (const member of members.values()) {
      if (member.connection?.address === address) {
        count += 1;
      }
    }
    return count >= MOST_CONNECTIONS_PER_ADDRESS;
  }

  /** A new position from a player: checked, kept, and passed to whoever can see them. */
  function move(member: Member, pose: NetPose): void {
    const time = services.now();
    const verdict = checkMove(
      member.moved,
      pose,
      time,
      member.placedAt,
      member.pose?.mode === "watching",
    );
    if (verdict === "too-fast") {
      services.onRefusedMove?.(member.id);
      if (member.moved && time - member.correctedAt >= CORRECTION_EVERY_MS) {
        member.correctedAt = time;
        member.connection?.send({ type: "correction", pose: member.moved.pose });
      }
      return;
    }
    if (verdict === "placement") {
      member.placedAt = time;
    }
    member.pose = pose;
    if (pose.mode !== "watching") {
      member.moved = { pose, at: time };
    }
    // A player's own game can only ever lower their health (a fall, a crash, a drone): the
    // server keeps the lower, and what it has is what counts in a fight.
    const reported = pose.health;
    if (member.downAt === null && reported !== undefined) {
      if (reported < healthNow(member, time) - 1) {
        member.health = reported;
        member.healthAt = time;
      }
      if (isDown(pose)) {
        member.health = 0;
        knockOut(member, null, time);
      }
    }
    remember(member);
    updateViews(member, time);
  }

  return {
    join(connection, hello) {
      if (isOffensiveName(hello.name)) {
        turnAway(connection, CLOSE_CODES.nameNotAllowed);
        return;
      }
      // Coming back after a dropped connection: the same place, if it is still kept.
      const returning = [...members.values()].find(
        (member) => hello.token !== undefined && member.token === hello.token,
      );
      if (returning) {
        const wasAway = returning.connection === null;
        if (returning.connection) {
          const older = returning.connection;
          forget(older);
          older.close(CLOSE_CODES.replaced);
        }
        returning.connection = connection;
        returning.name = uniqueName(hello.name, namesBesides(returning));
        returning.awayUntil = null;
        memberOf.set(connection, returning);
        remember(returning);
        save();
        scheduleWake();
        welcome(returning);
        if (wasAway) {
          broadcast({ type: "player-away", id: returning.id, isAway: false }, returning.id);
        }
        return;
      }
      if (isAddressFull(connection)) {
        turnAway(connection, CLOSE_CODES.tooManyConnections);
        return;
      }
      if (members.size >= MOST_PLAYERS) {
        turnAway(connection, CLOSE_CODES.worldFull);
        return;
      }
      const member: Member = {
        ...fresh(),
        id: `p${randomText(services.random, 8)}`,
        name: uniqueName(hello.name, namesBesides(null)),
        color: leastUsedColor(members.values()),
        token: randomText(services.random, 24),
        awayUntil: null,
        connection,
        healthAt: services.now(),
        wins: 0,
        knockouts: 0,
      };
      members.set(member.id, member);
      memberOf.set(connection, member);
      remember(member);
      save();
      welcome(member);
      broadcast({ type: "player-joined", player: playerOf(member) }, member.id);
    },

    receive(connection, message) {
      const member = memberOf.get(connection);
      if (!member) {
        return;
      }
      switch (message.type) {
        case "state":
          move(member, message.pose);
          break;
        case "chat":
          broadcast({ type: "chat", id: member.id, name: member.name, text: message.text });
          break;
        case "hit": {
          const time = services.now();
          tickDuels(time);
          const weapon = message.weapon ?? "hands";
          const target = members.get(message.target);
          const dropped = whyDropped(member, message.target, target, time, weapon, duelOf);
          if (dropped || !target) {
            services.onDroppedHit?.(dropped ?? "target-not-in-world", member.id, message.target);
            break;
          }
          member.lastPunchAt = time;
          remember(member);
          // The server decides the damage: the weapon's, whatever the attacker's game claimed.
          const damage = Math.min(message.damage, WEAPONS[weapon].damage);
          setHealth(target, healthNow(target, time) - damage, time, member, weapon);
          target.connection?.send({ type: "hit", from: member.id, damage });
          if (target.health <= 0) {
            knockOut(target, member, time);
          }
          break;
        }
        case "duel":
          handleDuel(member, message.action, message.target);
          break;
        case "respawn": {
          const time = services.now();
          if (member.downAt !== null && time - member.downAt >= RESPAWN_AFTER_MS) {
            member.downAt = null;
            setHealth(member, FULL_HEALTH, time);
            const duel = duelOf(member.id);
            if (duel && duel.state === "between") {
              startRound(duel, time);
            }
          }
          break;
        }
        case "leave":
          remove(member);
          break;
      }
    },

    closed(connection) {
      const member = memberOf.get(connection);
      if (!member || member.connection !== connection) {
        return;
      }
      // Kept for a while in case they come back; then gone for good. Meanwhile nobody sees them.
      forget(connection);
      leaveDuel(member);
      unlinkAll(member, true);
      member.connection = null;
      member.awayUntil = services.now() + comeBackWithinMs;
      save();
      scheduleWake();
      broadcast({ type: "player-away", id: member.id, isAway: true });
    },

    wake() {
      const time = services.now();
      for (const member of [...members.values()]) {
        if (member.awayUntil !== null && member.awayUntil <= time) {
          remove(member);
        }
      }
      scheduleWake();
    },

    has: (connection) => memberOf.has(connection),
    playerCount: () => members.size,
  };
}

export interface WorldServerOptions {
  random?: () => number;
  comeBackWithinMs?: number;
  now?: () => number;
  /** Told about each hit thrown away, for logging while developing. */
  onDroppedHit?(reason: DroppedHit, from: string, target: string): void;
  onRefusedMove?(id: string): void;
}

/**
 * The world on one Node server (`npm run server`), in memory. Each connection's messages pass
 * through a gate that drops floods, then go to the world.
 */
export function createWorldServer(options: WorldServerOptions = {}) {
  const now = options.now ?? Date.now;
  let wakeTimer: ReturnType<typeof setTimeout> | null = null;
  const world = createWorld(
    { members: [] },
    {
      now,
      random: options.random ?? secureRandom,
      comeBackWithinMs: options.comeBackWithinMs,
      save() {
        // Kept in memory only: a restarted Node server starts an empty world.
      },
      wakeAt(time) {
        if (wakeTimer !== null) {
          clearTimeout(wakeTimer);
        }
        wakeTimer =
          time === null ? null : setTimeout(() => world.wake(), Math.max(0, time - now()));
      },
      onDroppedHit: options.onDroppedHit,
      onRefusedMove: options.onRefusedMove,
    },
  );

  return {
    /** How many players have a place, for the server's own status page. */
    playerCount: () => world.playerCount(),

    /** A new connection; its `address` is null for the server's own computer. */
    open(connection: Connection): Session {
      const gate = createMessageGate(now);
      return {
        receive(raw) {
          const verdict = gate.admit(raw);
          if (verdict === "close") {
            connection.close(CLOSE_CODES.tooManyMessages);
            return;
          }
          if (verdict === "drop") {
            return;
          }
          const message = parseClientMessage(raw);
          if (!message) {
            return;
          }
          if (message.type !== "join") {
            world.receive(connection, message);
          } else if (world.has(connection)) {
            connection.send({ type: "error", message: "You are already in the world." });
          } else {
            world.join(connection, message);
          }
        },
        closed() {
          world.closed(connection);
        },
      };
    },
  };
}
