import { describe, expect, it } from "vitest";
import type { LngLat } from "./geo";
import { movePosition } from "./walk";
import {
  isLosingStars,
  NOT_WANTED,
  policeFor,
  reportIncident,
  starsOf,
  stepWanted,
  type Wanted,
} from "./wanted";

const GREEN_STREET: LngLat = { lng: -88.2297, lat: 40.1103 };
/** Half a kilometre east of Green Street. */
const FAR_AWAY = movePosition(GREEN_STREET, 90, 500, 0);

/** Steps a wanted level along for a while, a tenth of a second at a time. */
function wait(wanted: Wanted, seconds: number, player = GREEN_STREET, isSeen = false) {
  let next = wanted;
  for (let tick = 0; tick < seconds * 10; tick += 1) {
    next = stepWanted(next, 0.1, player, isSeen);
  }
  return next;
}

describe("the wanted level", () => {
  it("gives no star for one punch, but a star once a witness calls the police", () => {
    const punched = reportIncident(NOT_WANTED, "assault", GREEN_STREET);
    expect(starsOf(punched)).toBe(0);
    expect(starsOf(reportIncident(punched, "policeCalled", GREEN_STREET))).toBe(1);
  });

  it("climbs to five stars and no further", () => {
    let wanted = NOT_WANTED;
    for (let knockout = 0; knockout < 10; knockout += 1) {
      wanted = reportIncident(wanted, "officerKnockout", GREEN_STREET);
    }
    expect(starsOf(wanted)).toBe(5);
  });

  it("gives one star however many witnesses phone about one fight", () => {
    let wanted = reportIncident(NOT_WANTED, "knockout", GREEN_STREET);
    for (let call = 0; call < 8; call += 1) {
      wanted = reportIncident(wanted, "policeCalled", GREEN_STREET);
    }
    expect(starsOf(wanted)).toBe(1);
  });

  it("drops a star after a few seconds out of sight outside the search zone", () => {
    const wanted = reportIncident(
      reportIncident(NOT_WANTED, "knockout", GREEN_STREET),
      "knockout",
      GREEN_STREET,
    );
    expect(starsOf(wanted)).toBe(2);
    expect(isLosingStars(wait(wanted, 2, FAR_AWAY))).toBe(true);
    expect(starsOf(wait(wanted, 9, FAR_AWAY))).toBe(1);
    expect(starsOf(wait(wanted, 17, FAR_AWAY))).toBe(0);
  });

  it("keeps the stars while the police can see the player, and searches where they are", () => {
    const wanted = reportIncident(NOT_WANTED, "knockout", GREEN_STREET);
    const seen = wait(wanted, 60, FAR_AWAY, true);
    expect(starsOf(seen)).toBe(1);
    expect(seen.searchCentre).toEqual(FAR_AWAY);
  });

  it("sends more police for more stars", () => {
    expect(policeFor(0)).toEqual({ officers: 0, cars: 0, helicopters: 0 });
    expect(policeFor(3).helicopters).toBe(0);
    expect(policeFor(4).helicopters).toBeGreaterThan(0);
    expect(policeFor(1).cars).toBe(0);
    expect(policeFor(5).cars).toBeGreaterThan(policeFor(2).cars);
  });
});
