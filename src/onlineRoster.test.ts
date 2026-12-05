import { describe, expect, it } from "vitest";
import { distanceMeters } from "./geo";
import { MOST_PLAYERS, type NetPlayer, type NetPose } from "./netSync";
import { createRoster, MEETING_ALONG_METERS, meetingSpot } from "./onlineRoster";
import { STARTING_HEADING, STARTING_SPOT } from "./places";
import { movePosition } from "./walk";

const ALICE: NetPlayer = { id: "a", name: "Alice", color: "#ff0000" };
const BOB: NetPlayer = { id: "b", name: "Bob", color: "#00ff00" };
const CARA: NetPlayer = { id: "c", name: "Cara", color: "#0000ff" };

function poseAt(lng: number): NetPose {
  return {
    mode: "walking",
    lng,
    lat: 40.11,
    altitude: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    action: "idle",
    rotor: 0,
    color: null,
  };
}

function roomWithAliceAsMe(players: NetPlayer[] = [ALICE, BOB]) {
  const roster = createRoster();
  roster.reset({ you: "a", players });
  return roster;
}

describe("who is in the online world", () => {
  it("counts everyone, this player included", () => {
    const roster = roomWithAliceAsMe();
    expect(roster.count()).toBe(2);
    roster.add(CARA);
    expect(roster.count()).toBe(3);
    roster.remove("b");
    expect(roster.count()).toBe(2);
  });

  it("lists everyone for the player list: this player first, then the others by name", () => {
    const roster = roomWithAliceAsMe([{ ...CARA, isAway: true }, BOB, ALICE]);
    expect(roster.list()).toEqual([
      { id: "a", name: "Alice", color: "#ff0000", isMe: true, isAway: false },
      { id: "b", name: "Bob", color: "#00ff00", isMe: false, isAway: false },
      { id: "c", name: "Cara", color: "#0000ff", isMe: false, isAway: true },
    ]);
  });

  it("gives this player their place in the order people joined", () => {
    const roster = createRoster();
    roster.reset({ you: "b", players: [ALICE, BOB, CARA] });
    expect(roster.myIndex()).toBe(1);
  });

  it("is empty after going offline", () => {
    const roster = roomWithAliceAsMe();
    roster.clear();
    expect(roster.count()).toBe(0);
    expect(roster.list()).toEqual([]);
    expect(roster.othersAt(1000)).toEqual([]);
  });
});

describe("the other players to draw", () => {
  it("leaves out a player not seen yet, and this player themselves", () => {
    const roster = roomWithAliceAsMe();
    expect(roster.othersAt(1000)).toEqual([]);
    roster.setPose("a", poseAt(-88.2), 1000);
    expect(roster.othersAt(1000)).toEqual([]);
  });

  it("includes another player once they have been seen, with their name and colour", () => {
    const roster = roomWithAliceAsMe();
    roster.setPose("b", poseAt(-88.2), 1000);
    expect(roster.othersAt(1000)).toMatchObject([
      { id: "b", name: "Bob", color: "#00ff00", isAway: false, pose: { lng: -88.2 } },
    ]);
  });

  it("stops drawing a player who has left", () => {
    const roster = roomWithAliceAsMe();
    roster.setPose("b", poseAt(-88.2), 1000);
    roster.remove("b");
    expect(roster.othersAt(1000)).toEqual([]);
  });

  it("ignores a position for someone who is not in the game", () => {
    const roster = roomWithAliceAsMe();
    roster.setPose("nobody", poseAt(-88.2), 1000);
    expect(roster.othersAt(1000)).toEqual([]);
  });

  it("marks a player whose connection dropped, until they come back", () => {
    const roster = roomWithAliceAsMe();
    roster.setPose("b", poseAt(-88.2), 1000);
    roster.setAway("b", true);
    expect(roster.othersAt(1000)[0].isAway).toBe(true);
    roster.setAway("b", false);
    expect(roster.othersAt(1000)[0].isAway).toBe(false);
  });

  it("knows a player was already away when joining, from the list the server gives", () => {
    const roster = roomWithAliceAsMe([ALICE, { ...BOB, isAway: true }]);
    roster.setPose("b", poseAt(-88.2), 1000);
    expect(roster.othersAt(1000)[0].isAway).toBe(true);
  });

  it("keeps a player where they were when this player's connection comes back", () => {
    const roster = roomWithAliceAsMe();
    roster.setPose("b", poseAt(-88.2), 1000);
    roster.reset({ you: "a", players: [ALICE, BOB] });
    expect(roster.othersAt(1000)).toMatchObject([{ id: "b", pose: { lng: -88.2 } }]);
  });

  it("stops drawing a player who went out of sight, until a new position comes", () => {
    const roster = roomWithAliceAsMe();
    roster.setPose("b", poseAt(-88.2), 1000);
    roster.hide("b");
    expect(roster.othersAt(1000)).toEqual([]);
    expect(roster.count()).toBe(2);
    roster.setPose("b", poseAt(-88.21), 2000);
    expect(roster.othersAt(2000)).toMatchObject([{ id: "b", pose: { lng: -88.21 } }]);
  });

  it("forgets a player who left while this player's connection was down", () => {
    const roster = roomWithAliceAsMe();
    roster.setPose("b", poseAt(-88.2), 1000);
    roster.reset({ you: "a", players: [ALICE] });
    expect(roster.othersAt(1000)).toEqual([]);
  });
});

describe("where online players start", () => {
  const spots = Array.from({ length: MOST_PLAYERS }, (_, index) => meetingSpot(index));

  it("starts the first player facing the way a single player does", () => {
    expect(spots[0].heading).toBeCloseTo(STARTING_HEADING);
  });

  it("does not start any two players inside each other", () => {
    spots.forEach((spot, index) => {
      spots.slice(index + 1).forEach((other) => {
        expect(distanceMeters(spot.position, other.position)).toBeGreaterThan(1.2);
      });
    });
  });

  it("starts the first few players close together", () => {
    for (const spot of spots.slice(0, 4)) {
      expect(distanceMeters(spot.position, STARTING_SPOT)).toBeLessThan(10);
    }
  });

  it("keeps everyone on the street, near the start", () => {
    for (const spot of spots) {
      expect(distanceMeters(spot.position, STARTING_SPOT)).toBeLessThanOrEqual(
        MEETING_ALONG_METERS + 0.01,
      );
    }
  });

  it("points everyone at the middle, so that they see each other", () => {
    for (const spot of spots) {
      const ahead = movePosition(spot.position, spot.heading, 1, 0);
      expect(distanceMeters(ahead, STARTING_SPOT)).toBeLessThan(
        distanceMeters(spot.position, STARTING_SPOT),
      );
    }
  });

  it("gives a heading a game can use, whole-circle and never negative", () => {
    for (const spot of spots) {
      expect(spot.heading).toBeGreaterThanOrEqual(0);
      expect(spot.heading).toBeLessThan(360);
    }
  });
});
