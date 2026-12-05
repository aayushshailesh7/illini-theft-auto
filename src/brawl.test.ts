import { describe, expect, it } from "vitest";
import {
  hitBrawler,
  hitBrawlerWithCar,
  isGone,
  NPC_HEALTH,
  punchBrawler,
  startBrawler,
  stepBrawler,
  witnessFight,
} from "./brawl";

/** Steps someone along for a while, a sixtieth of a second at a time. */
function run(
  brawler: ReturnType<typeof startBrawler>,
  seconds: number,
  player = { east: 0, north: 0 },
) {
  let punches = 0;
  let calls = 0;
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    const result = stepBrawler(brawler, 1 / 60, player);
    punches += Number(result.punchedPlayer);
    calls += Number(result.calledPolice);
  }
  return { punches, calls };
}

describe("a fight", () => {
  it("staggers someone back, away from the punch", () => {
    const victim = startBrawler(0, 1, 0);
    punchBrawler(victim, 0, 0, () => 0.9);
    run(victim, 0.4);
    expect(victim.north).toBeGreaterThan(1.5);
  });

  it("makes someone run off, or fight back and punch the player", () => {
    const runner = startBrawler(0, 1, 0);
    expect(punchBrawler(runner, 0, 0, () => 0.9)).toBe("assault");
    expect(runner.mood).toBe("fleeing");
    run(runner, 2);
    expect(Math.hypot(runner.east, runner.north)).toBeGreaterThan(8);

    const fighter = startBrawler(0, 3, 0);
    punchBrawler(fighter, 0, 0, () => 0.1);
    expect(fighter.mood).toBe("fighting");
    expect(run(fighter, 4).punches).toBeGreaterThan(1);
  });

  it("knocks someone out after enough punches, and they fall and stay down", () => {
    const victim = startBrawler(0, 1, 0);
    let last = "";
    for (let punch = 0; punch < 3; punch += 1) {
      expect(victim.mood).not.toBe("down");
      last = punchBrawler(victim, 0, 0, () => 0.9);
    }
    expect(last).toBe("knockout");
    run(victim, 3);
    expect(victim.mood).toBe("down");
    expect(victim.fallen).toBe(1);
  });

  it("makes witnesses run, and some phone the police after a moment", () => {
    const runner = startBrawler(10, 0, 0);
    witnessFight(runner, () => 0.9);
    expect(runner.mood).toBe("fleeing");
    const caller = startBrawler(10, 0, 0);
    witnessFight(caller, () => 0.1);
    expect(caller.mood).toBe("calling");
    expect(run(caller, 5).calls).toBe(1);
  });

  it("knocks someone down and throws them forward when hit by a fast car", () => {
    const victim = startBrawler(0, 2, 0);
    // A car heading north at 15 m/s, just south of them.
    expect(hitBrawlerWithCar(victim, 0, 0, 0, 15)).toBe("hitByCar");
    run(victim, 2);
    expect(victim.mood).toBe("down");
    expect(victim.fallen).toBe(1);
    expect(victim.north).toBeGreaterThan(4);
  });

  it("only pushes someone aside when the car is slow", () => {
    const walker = startBrawler(0.5, 2, 0);
    expect(hitBrawlerWithCar(walker, 0, 0, 0, 2)).toBeNull();
    run(walker, 0.4);
    expect(walker.mood).not.toBe("down");
    expect(walker.east).toBeGreaterThan(1);
  });
});

describe("the blaster and the blade against people", () => {
  it("take more health than a punch, and show the health bar for a few seconds", () => {
    const victim = startBrawler(0, 1, 0);
    expect(hitBrawler(victim, 0, 0, 50, () => 0.9)).toBe("assault");
    expect(victim.health).toBe(NPC_HEALTH - 50);
    expect(victim.shownFor).toBeGreaterThan(0);
    run(victim, 6);
    expect(victim.shownFor).toBe(0);
    expect(hitBrawler(victim, 0, 0, 50, () => 0.9)).toBe("knockout");
  });

  it("leave someone knocked out lying there a while, and then they are gone", () => {
    const victim = startBrawler(0, 1, 0);
    hitBrawler(victim, 0, 0, 200, () => 0.9);
    run(victim, 3);
    expect(isGone(victim)).toBe(false);
    run(victim, 6);
    expect(isGone(victim)).toBe(true);
  });

  it("make some witnesses cower where they are, then run", () => {
    const witness = startBrawler(10, 0, 0);
    // Between the share who phone and the share who run.
    witnessFight(witness, () => 0.3);
    expect(witness.mood).toBe("cowering");
    run(witness, 2);
    expect(witness.east).toBe(10);
    run(witness, 5);
    expect(witness.mood).toBe("fleeing");
    expect(witness.east).toBeGreaterThan(10);
  });
});
