import { describe, expect, it } from "vitest";
import { CLOSE_CODES, CLOSE_REASONS } from "../src/netSync.ts";
import { unavailableMessage } from "./unavailable.ts";

describe("what to say when Cloudflare will not run the world", () => {
  const autumn = new Date("2026-11-05T15:00:00Z");

  it("says when multiplayer is back if the daily allowance seems to have run out", () => {
    expect(
      unavailableMessage(new Error("Exceeded allowed volume of requests in free tier"), autumn),
    ).toBe("Multiplayer is unavailable until 6 pm Central.");
    expect(unavailableMessage(new Error("Daily limit reached"), autumn)).toBe(
      "Multiplayer is unavailable until 6 pm Central.",
    );
  });

  it("says something more general about any other failure", () => {
    expect(unavailableMessage(new Error("Network connection lost."), autumn)).toBe(
      CLOSE_REASONS[CLOSE_CODES.unavailable],
    );
  });
});
