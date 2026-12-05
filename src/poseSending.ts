import { isDown, metersBetween, POSES_PER_SECOND, type NetPose } from "./netSync";

/**
 * Looking round on the spot, a rotor winding up or down, or health coming back are sent this
 * often: smooth enough to watch, at a third of the messages of moving.
 */
export const LOOKING_POSES_PER_SECOND = 4;
/** Smaller changes than these are not worth a message. */
const MOVED_METERS = 0.02;
const SPEED_CHANGE = 0.05;
const TURNED_DEGREES = 0.5;
const ROTOR_CHANGE = 0.01;
/** The game's timer ticks a little unevenly, so a send that is nearly due counts as due. */
const TICK_SLACK_MS = 20;

/** How much a player's pose has changed since what was last sent. */
export type PoseChange = "none" | "look" | "move" | "event";

function angleBetween(a: number, b: number): number {
  return Math.abs(((((b - a) % 360) + 540) % 360) - 180);
}

/**
 * How a pose differs from the one last sent: an event (into or out of a vehicle, a punch,
 * respawning, being knocked down, a new car), movement, only looking round (or a rotor, or
 * health), or nothing worth saying.
 */
export function poseChange(last: NetPose, next: NetPose): PoseChange {
  if (
    last.mode !== next.mode ||
    last.action !== next.action ||
    last.spawn !== next.spawn ||
    last.color !== next.color ||
    isDown(last) !== isDown(next)
  ) {
    return "event";
  }
  if (
    metersBetween(last, next) > MOVED_METERS ||
    Math.abs(last.speed - next.speed) > SPEED_CHANGE
  ) {
    return "move";
  }
  const turned = Math.max(
    angleBetween(last.heading, next.heading),
    Math.abs(last.pitch - next.pitch),
    Math.abs(last.roll - next.roll),
  );
  if (
    turned > TURNED_DEGREES ||
    Math.abs(last.rotor - next.rotor) > ROTOR_CHANGE ||
    last.health !== next.health
  ) {
    return "look";
  }
  return "none";
}

/**
 * Whether to send a player's pose now. Events go at once, movement at the full rate, looking
 * round at a third of it, and a player standing still sends nothing at all: the others keep
 * them where they last were, and the server gives a newcomer everyone's last pose.
 */
export function shouldSendPose(
  last: { pose: NetPose; at: number } | null,
  next: NetPose,
  now: number,
): boolean {
  if (!last) {
    return true;
  }
  switch (poseChange(last.pose, next)) {
    case "event":
      return true;
    case "move":
      return now - last.at >= 1000 / POSES_PER_SECOND - TICK_SLACK_MS;
    case "look":
      return now - last.at >= 1000 / LOOKING_POSES_PER_SECOND - TICK_SLACK_MS;
    case "none":
      return false;
  }
}
