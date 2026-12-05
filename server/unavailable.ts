import { CLOSE_CODES, CLOSE_REASONS, unavailableUntilText } from "../src/netSync.ts";

/**
 * What to tell a player when Cloudflare would not run the world. Cloudflare does not document
 * the exact words of its errors, so one that speaks of a limit or an allowance is taken to be
 * the free daily allowance running out, which comes back at a known time; anything else is said
 * more generally.
 */
export function unavailableMessage(error: unknown, now: Date): string {
  const text = error instanceof Error ? error.message : String(error);
  return /exceed|limit|quota|free tier|allowance/i.test(text)
    ? unavailableUntilText(now)
    : CLOSE_REASONS[CLOSE_CODES.unavailable];
}
