import { describe, expect, it } from "vitest";
import { isAllowedOrigin, parseAllowedOrigins } from "./origins.ts";

describe("which pages may use the game server", () => {
  it("lets in the game's own pages, as hosted", () => {
    expect(
      isAllowedOrigin(
        "https://illini-theft-auto.aayush.workers.dev",
        "illini-theft-auto.aayush.workers.dev",
        [],
      ),
    ).toBe(true);
  });

  it("lets in pages from the same computer on another port, as while developing", () => {
    expect(isAllowedOrigin("http://localhost:5173", "localhost:8787", [])).toBe(true);
    expect(isAllowedOrigin("http://192.168.1.20:5173", "192.168.1.20:8787", [])).toBe(true);
    expect(isAllowedOrigin("http://[::1]:5173", "[::1]:8787", [])).toBe(true);
  });

  it("turns away other websites", () => {
    expect(
      isAllowedOrigin("https://somewhere-else.example", "illini-theft-auto.aayush.workers.dev", []),
    ).toBe(false);
    expect(isAllowedOrigin("http://localhost:5173", "game.example.com", [])).toBe(false);
  });

  it("lets in the pages it is told to", () => {
    const allowed = parseAllowedOrigins(" https://friend.example , http://localhost:4173 ");
    expect(allowed).toEqual(["https://friend.example", "http://localhost:4173"]);
    expect(isAllowedOrigin("https://friend.example", "game.example.com", allowed)).toBe(true);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins("")).toEqual([]);
  });

  it("turns away a page with no proper address, such as a file opened from disk", () => {
    expect(isAllowedOrigin("null", "localhost:8787", [])).toBe(false);
  });

  it("lets in programs other than browsers, which name no page", () => {
    expect(isAllowedOrigin(undefined, "localhost:8787", [])).toBe(true);
    expect(isAllowedOrigin(null, "game.example.com", [])).toBe(true);
  });
});
