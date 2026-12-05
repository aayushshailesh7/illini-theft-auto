import { describe, expect, it } from "vitest";
import { isOffensiveName, uniqueName } from "./playerNames";

describe("offensive names", () => {
  it("are caught however they are disguised", () => {
    for (const name of [
      "fuck",
      "FUCK",
      "xXfuckXx",
      "f u c k",
      "fuuuuck",
      "f.u.c.k",
      "phuck you shit",
      "sh1t",
      "$hit",
      "b1tch",
      "fück",
      "N1gg3r",
      "ass",
      "Big Dick",
    ]) {
      expect(isOffensiveName(name), name).toBe(true);
    }
  });

  it("let ordinary names through, even ones containing a short rude word", () => {
    for (const name of [
      "Aayush",
      "Sam",
      "Classic Alma",
      "Grape Ape",
      "Dickson",
      "Cockburn",
      "Spicy Illini",
      "Passenger",
      "Torpedo",
      "Assassin",
      "Hancock",
      "Illini 42",
    ]) {
      expect(isOffensiveName(name), name).toBe(false);
    }
  });
});

describe("names others already have", () => {
  it("are kept as they are when nobody has them", () => {
    expect(uniqueName("Sam", ["Alex"])).toBe("Sam");
  });

  it("get the lowest number free, whatever the capitals", () => {
    expect(uniqueName("Sam", ["sam"])).toBe("Sam 2");
    expect(uniqueName("Sam", ["Sam", "Sam 2", "Sam 4"])).toBe("Sam 3");
  });

  it("are cut to make room for the number, staying within 16 letters", () => {
    const name = uniqueName("Sixteen Letters!", ["Sixteen Letters!"]);
    expect(name).toBe("Sixteen Letter 2");
    expect(name).toHaveLength(16);
  });
});
