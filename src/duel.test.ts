import { describe, expect, it } from "vitest";
import { countdownText, duelPrompt, duelResult, duelScore } from "./duel";
import type { NetDuel } from "./netSync";

const names: Record<string, string> = { a: "Aayush", b: "Bo" };
const nameOf = (id: string): string => names[id] ?? "?";
const duel = (overrides: Partial<NetDuel> = {}): NetDuel => ({
  id: "d1",
  challenger: "a",
  challenged: "b",
  state: "offered",
  scores: [0, 0],
  target: 3,
  startsInMs: 0,
  winner: null,
  reason: null,
  ...overrides,
});

describe("what a player is told about duels", () => {
  it("offers a challenge only when looking at another player, with no duel on", () => {
    expect(duelPrompt(null, "a", nameOf, "b")).toBe("X to challenge Bo to a duel");
    expect(duelPrompt(null, "a", nameOf, null)).toBe("");
    expect(duelPrompt(duel({ state: "fighting" }), "a", nameOf, "b")).toBe("");
  });

  it("tells the challenger to wait and the challenged how to answer", () => {
    expect(duelPrompt(duel(), "a", nameOf, null)).toContain("Waiting for Bo");
    expect(duelPrompt(duel(), "b", nameOf, null)).toBe(
      "Aayush challenges you to a duel · Y to accept · N to decline",
    );
  });

  it("shows the score with the player's own knockouts first", () => {
    const fought = duel({ state: "fighting", scores: [2, 1] });
    expect(duelScore(fought, "a", nameOf)).toBe("You 2 · 1 Bo · first to 3");
    expect(duelScore(fought, "b", nameOf)).toBe("You 1 · 2 Aayush · first to 3");
    expect(duelScore(duel(), "a", nameOf)).toBe("");
  });

  it("announces who won, from each side", () => {
    const over = duel({ state: "over", scores: [3, 1], winner: "a", reason: "won" });
    expect(duelResult(over, "a", nameOf)).toEqual({
      title: "Duel won",
      note: "3 to 1 against Bo.",
    });
    expect(duelResult(over, "b", nameOf).title).toBe("Duel lost");
    const left = duel({ state: "over", winner: "a", reason: "left" });
    expect(duelResult(left, "a", nameOf).note).toBe("Bo left the duel.");
    expect(duelResult(duel({ state: "over", reason: "declined" }), "a", nameOf).note).toBe(
      "Bo said no.",
    );
  });

  it("counts down 3, 2, 1, Fight!, then clears", () => {
    expect(countdownText(2500)).toBe("3");
    expect(countdownText(900)).toBe("1");
    expect(countdownText(-100)).toBe("Fight!");
    expect(countdownText(-1500)).toBe("");
  });
});
