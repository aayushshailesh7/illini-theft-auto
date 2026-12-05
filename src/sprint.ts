/** Sprinting on foot: how much faster it is, and the stamina it costs. */

/** A full sprint is this many times walking speed. */
export const SPRINT_MULTIPLIER = 1.7;
/** A full bar lasts about four and a half seconds of sprinting. */
const STAMINA_DRAIN_PER_SECOND = 0.22;
/** An empty bar fills again in about seven seconds of not sprinting. */
const STAMINA_RECOVERY_PER_SECOND = 0.15;
/** Once the bar has run out, sprinting can only start again when it is back to this. */
export const STAMINA_TO_SPRINT_AGAIN = 0.3;
/** How quickly the sprint builds up and dies away: most of the way in about half a second. */
const SPRINT_RAMP_PER_SECOND = 4;

export interface Stamina {
  /** From 0 (empty) to 1 (full). */
  level: number;
  /** True from when the bar runs out until it has recovered enough to sprint again. */
  isExhausted: boolean;
}

export const FULL_STAMINA: Stamina = { level: 1, isExhausted: false };

export function canSprint(stamina: Stamina): boolean {
  return !stamina.isExhausted && stamina.level > 0;
}

/** The stamina after a moment of sprinting, or of not sprinting. */
export function nextStamina(stamina: Stamina, isSprinting: boolean, seconds: number): Stamina {
  if (isSprinting && canSprint(stamina)) {
    const level = Math.max(0, stamina.level - STAMINA_DRAIN_PER_SECOND * seconds);
    return { level, isExhausted: level === 0 };
  }
  const level = Math.min(1, stamina.level + STAMINA_RECOVERY_PER_SECOND * seconds);
  return {
    level,
    isExhausted: stamina.isExhausted && level < STAMINA_TO_SPRINT_AGAIN,
  };
}

/**
 * How far into a sprint the walker is, from 0 (walking) to 1 (full sprint), easing towards
 * where it is heading so speed builds up and dies away smoothly instead of jumping.
 */
export function nextSprintAmount(current: number, isSprinting: boolean, seconds: number): number {
  const target = isSprinting ? 1 : 0;
  const ease = 1 - Math.exp(-SPRINT_RAMP_PER_SECOND * seconds);
  const next = current + (target - current) * ease;
  return Math.abs(next - target) < 0.001 ? target : next;
}
