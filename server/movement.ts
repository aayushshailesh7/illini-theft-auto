import { metersBetween, type NetMode, type NetPose } from "../src/netSync.ts";

/**
 * The fastest each way of getting about can really go, in metres a second, with room to spare:
 * a sprinting walker reaches 11.9, the car 44.7 (100 mph), the helicopter about 37.
 */
export const MOST_METERS_PER_SECOND: Record<Exclude<NetMode, "watching">, number> = {
  walking: 15,
  driving: 55,
  flying: 70,
};
/** Up or down, a fall is the fastest thing in the game (55 m/s), with room to spare. */
const MOST_CLIMB_OR_FALL_METERS_PER_SECOND = 60;
/** Allowed on top of any move, for updates that arrive bunched together after a stall. */
export const MOVE_SLACK_METERS = 12;
/**
 * A player may be put somewhere new (a respawn, a mission's start, coming back from the menus)
 * at most this often. More often than that is a teleport hack.
 */
export const PLACEMENT_EVERY_MS = 3000;

/** The last position the server accepted from a player out playing (not at the menus), and when. */
export interface AcceptedMove {
  pose: NetPose;
  at: number;
}

/**
 * Whether a player's new position could really follow from their last: "ok" for an ordinary
 * move; "placement" for a jump the game says is a respawn or a new start (its spawn count
 * changed, or the player has just come back from the menus or from indoors), allowed now and
 * then; "too-fast" for anything else.
 */
export function checkMove(
  last: AcceptedMove | null,
  next: NetPose,
  at: number,
  lastPlacementAt: number,
  isBackFromMenus: boolean,
): "ok" | "placement" | "too-fast" {
  // At the menus or indoors a player is shown to nobody, so where they say they are matters not.
  if (next.mode === "watching") {
    return "ok";
  }
  const canPlace = at - lastPlacementAt >= PLACEMENT_EVERY_MS;
  if (!last || last.pose.mode === "watching") {
    return canPlace ? "placement" : "too-fast";
  }
  const seconds = Math.max(0, at - last.at) / 1000;
  const fastest = Math.max(
    MOST_METERS_PER_SECOND[next.mode],
    MOST_METERS_PER_SECOND[last.pose.mode],
  );
  const across = metersBetween({ ...last.pose, altitude: 0 }, { ...next, altitude: 0 });
  const upOrDown = Math.abs(next.altitude - last.pose.altitude);
  const isPossible =
    across <= fastest * seconds + MOVE_SLACK_METERS &&
    upOrDown <= MOST_CLIMB_OR_FALL_METERS_PER_SECOND * seconds + MOVE_SLACK_METERS;
  if (isPossible) {
    return "ok";
  }
  const saysPlaced = isBackFromMenus || last.pose.spawn !== next.spawn;
  return saysPlaced && canPlace ? "placement" : "too-fast";
}
