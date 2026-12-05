/**
 * What a player is told about duels: the prompt to challenge or answer, the score, and how
 * a duel ended. The server runs the duel itself (server/rooms.ts); this only words it.
 */

import type { NetDuel } from "./netSync";

/** The keys for duels: challenge whoever is under the crosshair, and answer a challenge. */
export const DUEL_KEYS = { challenge: "KeyX", accept: "KeyY", decline: "KeyN" } as const;

type NameOf = (id: string) => string;

/** The other player in a duel. */
export function opponentOf(duel: NetDuel, me: string): string {
  return duel.challenger === me ? duel.challenged : duel.challenger;
}

/**
 * The line that says what the player can do about duels right now, or "" for nothing:
 * challenge the player they are looking at, wait for or withdraw their own challenge, or
 * answer someone else's.
 */
export function duelPrompt(
  duel: NetDuel | null,
  me: string,
  nameOf: NameOf,
  aimedAt: string | null,
): string {
  if (duel?.state === "offered") {
    return duel.challenger === me
      ? `Waiting for ${nameOf(duel.challenged)} to answer · X to withdraw`
      : `${nameOf(duel.challenger)} challenges you to a duel · Y to accept · N to decline`;
  }
  if (!duel && aimedAt) {
    return `X to challenge ${nameOf(aimedAt)} to a duel`;
  }
  return "";
}

/** The score while a duel is under way, this player's first, or "" when there is none. */
export function duelScore(duel: NetDuel | null, me: string, nameOf: NameOf): string {
  if (!duel || duel.state === "offered" || duel.state === "over") {
    return "";
  }
  const [mine, theirs] = duel.challenger === me ? duel.scores : [duel.scores[1], duel.scores[0]];
  return `You ${mine} · ${theirs} ${nameOf(opponentOf(duel, me))} · first to ${duel.target}`;
}

/** How a finished duel is announced: a heading and a line under it. */
export function duelResult(
  duel: NetDuel,
  me: string,
  nameOf: NameOf,
): { title: string; note: string } {
  const them = nameOf(opponentOf(duel, me));
  const [mine, theirs] = duel.challenger === me ? duel.scores : [duel.scores[1], duel.scores[0]];
  switch (duel.reason) {
    case "won":
      return duel.winner === me
        ? { title: "Duel won", note: `${mine} to ${theirs} against ${them}.` }
        : { title: "Duel lost", note: `${theirs} to ${mine} to ${them}.` };
    case "left":
      return duel.winner === me
        ? { title: "Duel won", note: `${them} left the duel.` }
        : { title: "Duel over", note: "You left the duel." };
    case "declined":
      return duel.challenger === me
        ? { title: "Challenge declined", note: `${them} said no.` }
        : { title: "Challenge declined", note: "" };
    case "expired":
      return { title: "Challenge withdrawn", note: "Nobody answered in time." };
    default:
      return { title: "Challenge withdrawn", note: "" };
  }
}

/** What the countdown shows: 3, 2, 1, then "Fight!" for a moment, then nothing. */
export function countdownText(msUntilStart: number): string {
  if (msUntilStart > 0) {
    return String(Math.ceil(msUntilStart / 1000));
  }
  return msUntilStart > -900 ? "Fight!" : "";
}
