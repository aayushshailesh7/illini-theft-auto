import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NetPlayer, NetPose, ServerMessage } from "../src/netSync.ts";
import { CLOSE_CODES, MOST_PLAYERS, PUNCH_COOLDOWN_MS, PUNCH_DAMAGE } from "../src/netSync.ts";
import { PLACEMENT_EVERY_MS } from "./movement.ts";
import {
  COME_BACK_WITHIN_MS,
  createWorld,
  createWorldServer,
  FAR_UPDATE_EVERY_MS,
  FULL_RATE_NEIGHBOURS,
  MOST_CONNECTIONS_PER_ADDRESS,
  NEAR_METERS,
  VIEW_METERS,
  type Connection,
  type ConnectionRecord,
  type DroppedHit,
  type WorldRecord,
} from "./world.ts";

const POSE: NetPose = {
  mode: "walking",
  lng: -88.23,
  lat: 40.11,
  altitude: 0,
  heading: 90,
  pitch: 0,
  roll: 0,
  speed: 1.4,
  action: "walk",
  rotor: 0,
  color: null,
};

/** About this many metres north of POSE. */
const north = (meters: number, from: NetPose = POSE): NetPose => ({
  ...from,
  lat: from.lat + meters / 111_320,
});

/** A pretend player's connection: what it was sent, and whether it was closed. */
function player(server: ReturnType<typeof createWorldServer>, address: string | null = null) {
  const received: ServerMessage[] = [];
  let isClosed = false;
  let closeCode: number | null = null;
  const session = server.open({
    send: (message) => received.push(message),
    close: (code) => {
      isClosed = true;
      closeCode = code;
    },
    address,
  });
  return {
    received,
    send: (message: object) => session.receive(JSON.stringify(message)),
    drop: () => session.closed(),
    isClosed: () => isClosed,
    closeCode: () => closeCode,
    last: () => received[received.length - 1],
    joined: () => received.find((message) => message.type === "joined"),
    /** Joins with a name, and returns this player's id. */
    join(name: string, token?: string): string {
      session.receive(JSON.stringify({ type: "join", name, token }));
      const joined = received.find((message) => message.type === "joined");
      return joined?.type === "joined" ? joined.you : "";
    },
    statesAbout: (id: string) =>
      received.filter((message) => message.type === "state" && message.id === id).length,
  };
}

/** A world on a clock the test moves on. */
function worldWithClock() {
  let time = 1_000_000;
  const refused: string[] = [];
  const server = createWorldServer({
    now: () => time,
    onRefusedMove: (id) => refused.push(id),
  });
  return {
    server,
    refused,
    wait: (ms: number) => {
      time += ms;
    },
  };
}

describe("joining the one shared world", () => {
  it("lets anyone in with just a name, and tells everyone who is there", () => {
    const server = createWorldServer();
    const first = player(server);
    first.join("Aayush");
    const second = player(server);
    second.join("Sam");
    const joined = second.joined();
    expect(joined?.type === "joined" && joined.players.map((each) => each.name)).toEqual([
      "Aayush",
      "Sam",
    ]);
    expect(first.last()).toMatchObject({ type: "player-joined", player: { name: "Sam" } });
    expect(server.playerCount()).toBe(2);
  });

  it("numbers a name someone already has, whatever its capitals", () => {
    const server = createWorldServer();
    player(server).join("Sam");
    const second = player(server);
    second.join("sam");
    const third = player(server);
    third.join("Sam");
    expect(second.joined()).toMatchObject({ name: "sam 2" });
    expect(third.joined()).toMatchObject({ name: "Sam 3" });
  });

  it("turns away an offensive name, saying why", () => {
    const server = createWorldServer();
    const rude = player(server);
    rude.join("xX_FuCk_Xx");
    expect(rude.last()).toEqual({
      type: "error",
      message: "That name is not allowed. Pick another.",
    });
    expect(rude.closeCode()).toBe(CLOSE_CODES.nameNotAllowed);
    expect(server.playerCount()).toBe(0);
  });

  it("cuts a long name down to 16 letters", () => {
    const server = createWorldServer();
    const long = player(server);
    long.join("A very long name indeed for a player");
    expect(long.joined()).toMatchObject({ name: "A very long name" });
  });

  it("turns players away once the world is full", () => {
    const server = createWorldServer();
    for (let number = 0; number < MOST_PLAYERS; number += 1) {
      player(server).join(`Player ${number}`);
    }
    const late = player(server);
    late.join("Late");
    expect(late.closeCode()).toBe(CLOSE_CODES.worldFull);
  });

  it("lets only a few players in from one address, but any number from the server's own", () => {
    const server = createWorldServer();
    for (let number = 0; number < MOST_CONNECTIONS_PER_ADDRESS; number += 1) {
      player(server, "1.2.3.4").join(`Tab ${number}`);
    }
    const tooMany = player(server, "1.2.3.4");
    tooMany.join("One more");
    expect(tooMany.closeCode()).toBe(CLOSE_CODES.tooManyConnections);
    const elsewhere = player(server, "5.6.7.8");
    elsewhere.join("Elsewhere");
    expect(elsewhere.joined()).toBeDefined();
    for (let number = 0; number < MOST_CONNECTIONS_PER_ADDRESS + 2; number += 1) {
      const local = player(server);
      local.join(`Local ${number}`);
      expect(local.joined()).toBeDefined();
    }
  });
});

describe("interest management: positions go only to players near enough to see", () => {
  it("passes a position to a player nearby, not back to the sender", () => {
    const server = createWorldServer();
    const near = player(server);
    near.join("Near");
    const mover = player(server);
    const moverId = mover.join("Mover");
    near.send({ type: "state", pose: POSE });
    mover.send({ type: "state", pose: north(20) });
    expect(near.received).toContainEqual({ type: "state", id: moverId, pose: north(20) });
    expect(mover.statesAbout(moverId)).toBe(0);
  });

  it("sends nothing about a player across campus", () => {
    const server = createWorldServer();
    const here = player(server);
    here.join("Here");
    const there = player(server);
    const thereId = there.join("There");
    here.send({ type: "state", pose: POSE });
    there.send({ type: "state", pose: north(VIEW_METERS + 200) });
    expect(here.statesAbout(thereId)).toBe(0);
  });

  it("shows a player standing still to someone who walks up to them", () => {
    const { server, wait } = worldWithClock();
    const still = player(server);
    const stillId = still.join("Still");
    still.send({ type: "state", pose: { ...POSE, speed: 0, action: "idle" } });
    const walker = player(server);
    walker.join("Walker");
    walker.send({ type: "state", pose: north(VIEW_METERS + 100) });
    expect(walker.statesAbout(stillId)).toBe(0);
    // Two hundred metres closer, twenty seconds later: now in sight.
    wait(20_000);
    walker.send({ type: "state", pose: north(VIEW_METERS - 100) });
    expect(walker.statesAbout(stillId)).toBe(1);
  });

  it("tells both players when they move out of each other's sight", () => {
    const { server, wait } = worldWithClock();
    const stay = player(server);
    const stayId = stay.join("Stay");
    stay.send({ type: "state", pose: POSE });
    const leaver = player(server);
    const leaverId = leaver.join("Leaver");
    leaver.send({ type: "state", pose: north(10) });
    wait(60_000);
    leaver.send({ type: "state", pose: north(VIEW_METERS + 100) });
    expect(stay.last()).toEqual({ type: "gone-from-view", id: leaverId });
    expect(leaver.last()).toEqual({ type: "gone-from-view", id: stayId });
  });

  it("sends far players' positions less often than near ones'", () => {
    const { server, wait } = worldWithClock();
    const watcher = player(server);
    watcher.join("Watcher");
    watcher.send({ type: "state", pose: POSE });
    const near = player(server);
    const nearId = near.join("Near");
    const far = player(server);
    const farId = far.join("Far");
    near.send({ type: "state", pose: north(NEAR_METERS / 2) });
    far.send({ type: "state", pose: north(NEAR_METERS + 60) });
    // Twelve updates in a second from each, moving a little.
    for (let step = 1; step <= 12; step += 1) {
      wait(1000 / 12);
      near.send({ type: "state", pose: north(NEAR_METERS / 2 + step * 0.5) });
      far.send({ type: "state", pose: north(NEAR_METERS + 60 + step * 0.5) });
    }
    expect(watcher.statesAbout(nearId)).toBe(13);
    expect(watcher.statesAbout(farId)).toBeLessThanOrEqual(1 + 1000 / FAR_UPDATE_EVERY_MS);
  });

  it("in a crowd, sends every update only from the nearest players", () => {
    const { server, wait } = worldWithClock();
    const watcher = player(server);
    watcher.join("Watcher");
    watcher.send({ type: "state", pose: POSE });
    const crowd = Array.from({ length: 30 }, (_, index) => {
      const member = player(server);
      return { member, id: member.join(`Crowd ${index}`), start: north(3 + index * 2) };
    });
    for (const { member, start } of crowd) {
      member.send({ type: "state", pose: start });
    }
    // The watcher looks round, so their nearest neighbours are worked out.
    wait(1000);
    watcher.send({ type: "state", pose: { ...POSE, heading: 91 } });
    const before = new Map(crowd.map(({ id }) => [id, watcher.statesAbout(id)]));
    for (let step = 1; step <= 12; step += 1) {
      wait(1000 / 12);
      for (const { member, start } of crowd) {
        member.send({ type: "state", pose: north(step * 0.5, start) });
      }
    }
    const sentEvery = crowd.filter(
      ({ id }) => watcher.statesAbout(id) - (before.get(id) ?? 0) === 12,
    );
    expect(sentEvery.map(({ id }) => id)).toEqual(
      crowd.slice(0, FULL_RATE_NEIGHBOURS).map(({ id }) => id),
    );
    // The rest still come, a few times a second.
    for (const { id } of crowd.slice(FULL_RATE_NEIGHBOURS)) {
      expect(watcher.statesAbout(id) - (before.get(id) ?? 0)).toBeGreaterThanOrEqual(3);
    }
  });

  it("does not show a player at the menus or indoors", () => {
    const server = createWorldServer();
    const viewer = player(server);
    viewer.join("Viewer");
    viewer.send({ type: "state", pose: POSE });
    const inside = player(server);
    const insideId = inside.join("Inside");
    inside.send({ type: "state", pose: { ...north(5), mode: "watching" } });
    expect(viewer.statesAbout(insideId)).toBe(0);
  });

  it("is told where everyone near already is on coming into the world", () => {
    const server = createWorldServer();
    const first = player(server);
    const firstId = first.join("First");
    first.send({ type: "state", pose: { ...POSE, speed: 0 } });
    const newcomer = player(server);
    newcomer.join("Newcomer");
    newcomer.send({ type: "state", pose: north(30) });
    expect(newcomer.received).toContainEqual({
      type: "state",
      id: firstId,
      pose: { ...POSE, speed: 0 },
    });
  });
});

describe("checking that moves are possible", () => {
  it("lets players walk, drive and fly at their real speeds", () => {
    const { server, wait, refused } = worldWithClock();
    const mover = player(server);
    mover.join("Mover");
    mover.send({ type: "state", pose: POSE });
    wait(1000);
    mover.send({ type: "state", pose: north(11) });
    wait(1000);
    mover.send({ type: "state", pose: { ...north(55), mode: "driving" } });
    wait(1000);
    mover.send({ type: "state", pose: { ...north(95), mode: "flying", altitude: 30 } });
    expect(refused).toEqual([]);
  });

  it("refuses a teleport and puts the player back where they were", () => {
    const { server, wait, refused } = worldWithClock();
    const watcher = player(server);
    watcher.join("Watcher");
    watcher.send({ type: "state", pose: POSE });
    const cheat = player(server);
    const cheatId = cheat.join("Cheat");
    cheat.send({ type: "state", pose: north(5) });
    wait(100);
    cheat.send({ type: "state", pose: north(250) });
    expect(refused).toEqual([cheatId]);
    expect(cheat.last()).toEqual({ type: "correction", pose: north(5) });
    // Nobody else saw the jump.
    expect(watcher.received).not.toContainEqual({ type: "state", id: cheatId, pose: north(250) });
  });

  it("allows a respawn somewhere new now and then, but not over and over", () => {
    const { server, wait, refused } = worldWithClock();
    const runner = player(server);
    const runnerId = runner.join("Runner");
    runner.send({ type: "state", pose: POSE });
    wait(PLACEMENT_EVERY_MS);
    runner.send({ type: "state", pose: { ...north(800), spawn: 1 } });
    expect(refused).toEqual([]);
    wait(500);
    runner.send({ type: "state", pose: { ...north(1600), spawn: 2 } });
    expect(refused).toEqual([runnerId]);
  });

  it("lets a player back from the menus start somewhere else", () => {
    const { server, wait, refused } = worldWithClock();
    const player1 = player(server);
    player1.join("Player");
    player1.send({ type: "state", pose: POSE });
    wait(PLACEMENT_EVERY_MS);
    player1.send({ type: "state", pose: { ...POSE, mode: "watching", lng: 0, lat: 0 } });
    wait(1000);
    player1.send({ type: "state", pose: { ...north(1200), mode: "flying" } });
    expect(refused).toEqual([]);
  });
});

describe("rate limits", () => {
  it("drops a flood of messages, and closes a connection that keeps flooding", () => {
    const server = createWorldServer();
    const watcher = player(server);
    watcher.join("Watcher");
    watcher.send({ type: "state", pose: POSE });
    const flooder = player(server);
    flooder.join("Flooder");
    const before = watcher.received.length;
    for (let message = 0; message < 100; message += 1) {
      flooder.send({ type: "chat", text: "spam" });
    }
    expect(watcher.received.length - before).toBeLessThanOrEqual(30);
    for (let message = 0; message < 200; message += 1) {
      flooder.send({ type: "chat", text: "spam" });
    }
    expect(flooder.isClosed()).toBe(true);
  });

  it("ignores a message too big to be one the game sends", () => {
    const server = createWorldServer();
    const first = player(server);
    first.join("First");
    const second = player(server);
    second.join("Second");
    const before = first.received.length;
    second.send({ type: "chat", text: "x".repeat(20_000) });
    expect(first.received.length).toBe(before);
  });
});

describe("dropped connections and coming back", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a player's place while they reconnect, then lets them go", () => {
    const server = createWorldServer();
    const stay = player(server);
    stay.join("Stay");
    const guest = player(server);
    guest.join("Guest");
    const { you, token } = guest.joined() as { you: string; token: string };
    guest.drop();
    expect(stay.last()).toEqual({ type: "player-away", id: you, isAway: true });
    vi.advanceTimersByTime(COME_BACK_WITHIN_MS / 2);
    // Back in time: the same player, the same name, and the others told they are back.
    const back = player(server);
    back.join("Guest", token);
    expect(back.joined()).toMatchObject({ type: "joined", you, name: "Guest" });
    expect(stay.last()).toEqual({ type: "player-away", id: you, isAway: false });
    // Gone for good if they do not come back in time.
    back.drop();
    vi.advanceTimersByTime(COME_BACK_WITHIN_MS + 1);
    expect(stay.last()).toEqual({ type: "player-left", id: you });
    expect(server.playerCount()).toBe(1);
  });

  it("stops showing a player whose connection dropped", () => {
    const server = createWorldServer();
    const watcher = player(server);
    watcher.join("Watcher");
    watcher.send({ type: "state", pose: POSE });
    const dropper = player(server);
    const dropperId = dropper.join("Dropper");
    dropper.send({ type: "state", pose: north(5) });
    dropper.drop();
    expect(watcher.received.slice(-2)).toEqual([
      { type: "gone-from-view", id: dropperId },
      { type: "player-away", id: dropperId, isAway: true },
    ]);
  });

  it("closes the older connection when the same player comes back on a newer one", () => {
    const server = createWorldServer();
    const first = player(server);
    first.join("Twin");
    const { token, you } = first.joined() as { token: string; you: string };
    const second = player(server);
    second.join("Twin", token);
    expect(first.closeCode()).toBe(CLOSE_CODES.replaced);
    expect(second.joined()).toMatchObject({ you, name: "Twin" });
    // The older connection closing afterwards must not count against the player.
    first.drop();
    const guest = player(server);
    guest.join("Guest");
    second.send({ type: "chat", text: "still here" });
    expect(guest.last()).toMatchObject({ type: "chat", text: "still here" });
  });

  it("lets a full world take back a player whose place is being kept", () => {
    const server = createWorldServer();
    const first = player(server);
    first.join("First");
    const { token } = first.joined() as { token: string };
    for (let number = 1; number < MOST_PLAYERS; number += 1) {
      player(server).join(`Player ${number}`);
    }
    first.drop();
    const back = player(server);
    back.join("First", token);
    expect(back.joined()).toMatchObject({ type: "joined", name: "First" });
  });

  it("tells someone joining which players are away at that moment", () => {
    const server = createWorldServer();
    const away = player(server);
    away.join("Away");
    away.drop();
    const guest = player(server);
    guest.join("Guest");
    const { players } = guest.joined() as { players: NetPlayer[] };
    expect(players.find((listed) => listed.name === "Away")?.isAway).toBe(true);
    expect(players.find((listed) => listed.name === "Guest")?.isAway).toBeUndefined();
  });

  it("takes a player out at once when they go offline", () => {
    const server = createWorldServer();
    const stay = player(server);
    stay.join("Stay");
    const leaver = player(server);
    const leaverId = leaver.join("Leaver");
    leaver.send({ type: "leave" });
    expect(stay.last()).toEqual({ type: "player-left", id: leaverId });
    expect(server.playerCount()).toBe(1);
  });
});

describe("a world that sleeps between messages, as it does on Cloudflare", () => {
  /** A connection straight to the world, with what it was sent and what it keeps with it. */
  function connection() {
    const received: ServerMessage[] = [];
    let kept: ConnectionRecord | null = null;
    const link: Connection = {
      send: (message) => received.push(message),
      close: () => {},
      remember: (record) => {
        kept = record;
      },
    };
    return { link, received, kept: () => kept };
  }

  function worldServices() {
    let time = 1_000_000;
    const saved: WorldRecord[] = [];
    const wakes: (number | null)[] = [];
    return {
      saved,
      wakes,
      lastSaved: () => saved[saved.length - 1],
      wait: (ms: number) => void (time += ms),
      services: {
        now: () => time,
        random: Math.random,
        save: (record: WorldRecord) => void saved.push(record),
        wakeAt: (at: number | null) => void wakes.push(at),
      },
    };
  }

  it("saves who is in it, and carries on from that and the connections still open", () => {
    const first = worldServices();
    const world = createWorld({ members: [] }, first.services);
    const one = connection();
    const two = connection();
    world.join(one.link, { name: "One" });
    world.join(two.link, { name: "Two" });
    const twoId = two.kept()?.memberId ?? "";
    world.receive(one.link, { type: "state", pose: POSE });
    world.receive(two.link, { type: "state", pose: POSE });
    const record = first.lastSaved();
    expect(record.members.map((member) => member.name)).toEqual(["One", "Two"]);
    // Positions change many times a second: they are kept with each connection, not saved.
    expect(JSON.stringify(record)).not.toContain("lng");
    expect(two.kept()).toMatchObject({ memberId: twoId, pose: POSE });

    // The world slept and lost its memory: rebuilt, it carries on as before.
    const woken = createWorld(record, worldServices().services, [
      [one.link, one.kept() as ConnectionRecord],
      [two.link, two.kept() as ConnectionRecord],
    ]);
    woken.receive(one.link, { type: "chat", text: "still here" });
    expect(two.received[two.received.length - 1]).toMatchObject({
      type: "chat",
      name: "One",
      text: "still here",
    });
    // Punches are still checked against the positions the connections kept.
    woken.receive(one.link, { type: "hit", target: twoId, damage: PUNCH_DAMAGE });
    expect(two.received[two.received.length - 1]).toMatchObject({ type: "hit" });
  });

  it("asks to be woken to let go of a player who has not come back, and does so then", () => {
    const run = worldServices();
    const world = createWorld({ members: [] }, run.services);
    const one = connection();
    const two = connection();
    world.join(one.link, { name: "One" });
    world.join(two.link, { name: "Two" });
    const twoId = two.kept()?.memberId;
    world.closed(two.link);
    expect(run.wakes[run.wakes.length - 1]).toBe(1_000_000 + COME_BACK_WITHIN_MS);
    run.wait(COME_BACK_WITHIN_MS);
    world.wake();
    expect(one.received[one.received.length - 1]).toEqual({ type: "player-left", id: twoId });
    expect(run.wakes[run.wakes.length - 1]).toBeNull();
  });

  it("stays open with nobody in it, ready for the next player", () => {
    const run = worldServices();
    const world = createWorld({ members: [] }, run.services);
    const one = connection();
    world.join(one.link, { name: "One" });
    world.receive(one.link, { type: "leave" });
    expect(run.lastSaved()).toEqual({ members: [], duels: [] });
    const late = connection();
    world.join(late.link, { name: "Late" });
    expect(late.received[0]).toMatchObject({ type: "joined", name: "Late" });
  });
});

describe("checking punches between players", () => {
  const northOf = (meters: number): NetPose => north(meters);

  function fight() {
    let time = 100_000;
    const dropped: DroppedHit[] = [];
    const server = createWorldServer({
      now: () => time,
      onDroppedHit: (reason) => dropped.push(reason),
    });
    const attacker = player(server);
    attacker.send({ type: "join", name: "Attacker" });
    const { you: attackerId } = attacker.joined() as { you: string };
    const target = player(server);
    target.send({ type: "join", name: "Target" });
    const { you: targetId } = target.joined() as { you: string };
    return {
      server,
      attacker,
      target,
      attackerId,
      targetId,
      dropped,
      punch: (damage = PUNCH_DAMAGE) => attacker.send({ type: "hit", target: targetId, damage }),
      hitsLanded: () => target.received.filter((message) => message.type === "hit").length,
      pose: (attackerPose: NetPose | null, targetPose: NetPose | null) => {
        if (attackerPose) {
          attacker.send({ type: "state", pose: attackerPose });
        }
        if (targetPose) {
          target.send({ type: "state", pose: targetPose });
        }
      },
      wait: (ms: number) => {
        time += ms;
      },
    };
  }

  it("delivers a punch within reach", () => {
    const { punch, pose, hitsLanded, dropped, target, attackerId } = fight();
    pose(POSE, northOf(1.5));
    punch();
    expect(hitsLanded()).toBe(1);
    expect(dropped).toEqual([]);
    expect(target.last()).toEqual({ type: "hit", from: attackerId, damage: PUNCH_DAMAGE });
  });

  it("allows a little for lag beyond the reach, and no more", () => {
    const near = fight();
    near.pose(POSE, northOf(4));
    near.punch();
    expect(near.hitsLanded()).toBe(1);

    const far = fight();
    far.pose(POSE, northOf(6));
    far.punch();
    expect(far.hitsLanded()).toBe(0);
    expect(far.dropped).toEqual(["out-of-range"]);
  });

  it("counts height: a walker on a roof overhead is out of reach", () => {
    const { punch, pose, hitsLanded, dropped } = fight();
    pose(POSE, { ...POSE, altitude: 18 });
    punch();
    expect(hitsLanded()).toBe(0);
    expect(dropped).toEqual(["out-of-range"]);
  });

  it("goes by the server's own positions, whatever the puncher's client believes", () => {
    const { punch, pose, hitsLanded, dropped, wait } = fight();
    pose(POSE, northOf(1));
    // The target is put somewhere far off (a respawn), which the server allows now and then.
    wait(PLACEMENT_EVERY_MS);
    pose(null, { ...northOf(500), spawn: 1 });
    punch();
    expect(hitsLanded()).toBe(0);
    expect(dropped).toEqual(["out-of-range"]);
  });

  it("takes one punch per cooldown from each player, and says nothing about the one dropped", () => {
    const { punch, pose, hitsLanded, dropped, wait, attacker } = fight();
    pose(POSE, northOf(1));
    const before = attacker.received.length;
    punch();
    punch();
    expect(hitsLanded()).toBe(1);
    expect(dropped).toEqual(["cooldown"]);
    // One message for the punch that landed (the target's health); none for the one dropped.
    expect(attacker.received.length).toBe(before + 1);
    wait(PUNCH_COOLDOWN_MS + 1);
    punch();
    expect(hitsLanded()).toBe(2);
  });

  it("does not start the cooldown over on a punch that was thrown away", () => {
    const { punch, pose, hitsLanded, wait } = fight();
    pose(POSE, northOf(1));
    punch();
    wait(PUNCH_COOLDOWN_MS - 50);
    punch();
    wait(60);
    punch();
    expect(hitsLanded()).toBe(2);
  });

  it("refuses a punch from a player in a car or a helicopter, or at the menus", () => {
    for (const mode of ["driving", "flying", "watching"] as const) {
      const { punch, pose, hitsLanded, dropped } = fight();
      pose({ ...POSE, mode }, northOf(1));
      punch();
      expect(hitsLanded()).toBe(0);
      expect(dropped).toEqual(["attacker-not-on-foot"]);
    }
  });

  it("refuses a punch on a player inside a vehicle or a building", () => {
    for (const mode of ["driving", "flying", "watching"] as const) {
      const { punch, pose, hitsLanded, dropped } = fight();
      pose(POSE, { ...northOf(1), mode });
      punch();
      expect(hitsLanded()).toBe(0);
      expect(dropped).toEqual(["target-not-on-foot"]);
    }
  });

  it("needs both players alive", () => {
    const downed: NetPose[] = [
      { ...POSE, action: "down" },
      { ...POSE, health: 0 },
    ];
    for (const down of downed) {
      const attackerDown = fight();
      attackerDown.pose(down, POSE);
      attackerDown.punch();
      expect(attackerDown.hitsLanded()).toBe(0);
      expect(attackerDown.dropped).toEqual(["attacker-down"]);

      const targetDown = fight();
      targetDown.pose(POSE, down);
      targetDown.punch();
      expect(targetDown.hitsLanded()).toBe(0);
      expect(targetDown.dropped).toEqual(["target-down"]);
    }
  });

  it("refuses a punch before either position is known", () => {
    const { punch, pose, hitsLanded, dropped } = fight();
    punch();
    pose(POSE, null);
    punch();
    expect(hitsLanded()).toBe(0);
    expect(dropped).toEqual(["no-position", "no-position"]);
  });

  it("refuses a punch on a player across campus, on nobody, or on themselves", () => {
    const { server, attacker, attackerId, pose, hitsLanded, dropped } = fight();
    pose(POSE, null);
    const elsewhere = player(server);
    elsewhere.send({ type: "join", name: "Elsewhere" });
    const { you } = elsewhere.joined() as { you: string };
    elsewhere.send({ type: "state", pose: northOf(900) });
    attacker.send({ type: "hit", target: you, damage: PUNCH_DAMAGE });
    attacker.send({ type: "hit", target: "nobody", damage: PUNCH_DAMAGE });
    attacker.send({ type: "hit", target: attackerId, damage: PUNCH_DAMAGE });
    expect(elsewhere.received.some((message) => message.type === "hit")).toBe(false);
    expect(hitsLanded()).toBe(0);
    expect(dropped).toEqual(["out-of-range", "target-not-in-world", "hit-self"]);
  });

  it("refuses a punch on a player whose connection has dropped", () => {
    const { punch, pose, target, dropped } = fight();
    pose(POSE, northOf(1));
    target.drop();
    punch();
    expect(dropped).toEqual(["target-away"]);
  });

  it("never lets a player claim a stronger punch than a punch", () => {
    const { punch, pose, target } = fight();
    pose(POSE, northOf(1));
    punch(50);
    expect(target.last()).toMatchObject({ type: "hit", damage: PUNCH_DAMAGE });
  });
});

describe("health, weapons and duels, decided by the server", () => {
  /** About this many metres north of POSE, and POSE facing north, towards it. */
  const northOf = (meters: number): NetPose => ({ ...POSE, lat: POSE.lat + meters / 111_320 });
  const FACING_NORTH: NetPose = { ...POSE, heading: 0 };

  function arena() {
    let time = 100_000;
    const dropped: DroppedHit[] = [];
    const server = createWorldServer({
      now: () => time,
      onDroppedHit: (reason) => dropped.push(reason),
    });
    const one = player(server);
    one.send({ type: "join", name: "One" });
    const { you: oneId } = one.joined() as { you: string };
    const two = player(server);
    two.send({ type: "join", name: "Two" });
    const { you: twoId } = two.joined() as { you: string };
    one.send({ type: "state", pose: FACING_NORTH });
    two.send({ type: "state", pose: { ...northOf(2), heading: 180 } });
    const duelOf = (who: typeof one) =>
      [...who.received].reverse().find((message) => message.type === "duel") as
        Extract<ServerMessage, { type: "duel" }> | undefined;
    const healthOf = (id: string) =>
      (
        [...one.received]
          .reverse()
          .find((message) => message.type === "vitals" && message.id === id) as
          Extract<ServerMessage, { type: "vitals" }> | undefined
      )?.health;
    return {
      one,
      two,
      oneId,
      twoId,
      dropped,
      duelOf,
      healthOf,
      wait: (ms: number) => {
        time += ms;
      },
      /** One hits Two with a weapon, after its cooldown. */
      strike: (weapon: "hands" | "blaster" | "blade", from = one, target = twoId) => {
        time += 400;
        from.send({ type: "hit", target, damage: 50, weapon });
      },
    };
  }

  it("takes each weapon's own damage off the target, whatever the attacker claims", () => {
    const { strike, healthOf, twoId } = arena();
    strike("blaster");
    expect(healthOf(twoId)).toBe(75);
    strike("blade");
    expect(healthOf(twoId)).toBe(35);
    strike("hands");
    expect(healthOf(twoId)).toBe(23);
  });

  it("drops a shot from someone facing away, or from beyond the weapon's reach", () => {
    const { one, strike, dropped, healthOf, twoId, wait } = arena();
    one.send({ type: "state", pose: { ...FACING_NORTH, heading: 180 } });
    strike("blaster");
    expect(dropped).toEqual(["not-facing"]);
    // Two seconds to walk 30 metres back, which the server's speed check allows.
    wait(2000);
    one.send({ type: "state", pose: { ...FACING_NORTH, lat: POSE.lat - 30 / 111_320 } });
    strike("blade");
    expect(dropped).toEqual(["not-facing", "out-of-range"]);
    expect(healthOf(twoId)).toBeUndefined();
    // The blaster reaches that far.
    strike("blaster");
    expect(healthOf(twoId)).toBe(75);
  });

  it("lets health come back after a rest, and knocks a player out at none", () => {
    const { strike, healthOf, wait, twoId, one, two, oneId } = arena();
    strike("blade");
    wait(8000);
    // 60, plus five seconds of rest at 8 a second, before this punch's 12.
    strike("hands");
    expect(healthOf(twoId)).toBe(88);
    strike("blade");
    strike("blade");
    strike("blade");
    expect(healthOf(twoId)).toBe(0);
    expect(one.received).toContainEqual({ type: "stats", id: oneId, wins: 0, knockouts: 1 });
    // Down, they cannot be hit again, nor get up at once; then they are back at full health.
    two.send({ type: "respawn" });
    expect(healthOf(twoId)).toBe(0);
    wait(2000);
    two.send({ type: "respawn" });
    expect(healthOf(twoId)).toBe(100);
  });

  it("does not let a player's own game raise their health, only lower it", () => {
    const { strike, healthOf, two, twoId } = arena();
    strike("blade");
    two.send({ type: "state", pose: { ...northOf(2), heading: 180, health: 100 } });
    strike("hands");
    expect(healthOf(twoId)).toBe(48);
    // A fall reported by their own game does count.
    two.send({ type: "state", pose: { ...northOf(2), heading: 180, health: 10 } });
    strike("hands");
    expect(healthOf(twoId)).toBe(0);
  });

  it("runs a duel: challenge, accept, countdown, rounds, and a winner at three knockouts", () => {
    const { one, two, oneId, twoId, duelOf, strike, wait, dropped } = arena();
    one.send({ type: "duel", action: "challenge", target: twoId });
    expect(duelOf(two)?.duel).toMatchObject({ state: "offered", challenger: oneId });
    two.send({ type: "duel", action: "accept" });
    expect(duelOf(one)?.duel).toMatchObject({ state: "countdown", startsInMs: 3000, target: 3 });
    // No hits count until the countdown is over.
    strike("blade");
    expect(dropped).toEqual(["duel-not-started"]);
    wait(3000);
    for (let round = 1; round <= 3; round += 1) {
      strike("blade");
      strike("blade");
      strike("blade");
      if (round < 3) {
        expect(duelOf(one)?.duel).toMatchObject({ state: "between", scores: [round, 0] });
        wait(2000);
        two.send({ type: "respawn" });
        expect(duelOf(two)?.duel.state).toBe("countdown");
        wait(3000);
      }
    }
    expect(duelOf(two)?.duel).toMatchObject({
      state: "over",
      scores: [3, 0],
      winner: oneId,
      reason: "won",
    });
    expect(one.received).toContainEqual({ type: "stats", id: oneId, wins: 1, knockouts: 3 });
  });

  it("keeps others out of a duel, and lets a challenge be declined or run out", () => {
    const { one, two, twoId, oneId, duelOf, strike, wait, dropped } = arena();
    one.send({ type: "duel", action: "challenge", target: twoId });
    two.send({ type: "duel", action: "decline" });
    expect(duelOf(one)?.duel).toMatchObject({ state: "over", reason: "declined", winner: null });
    one.send({ type: "duel", action: "challenge", target: twoId });
    wait(21_000);
    two.send({ type: "duel", action: "accept" });
    expect(duelOf(one)?.duel).toMatchObject({ state: "over", reason: "expired" });
    // Two challenges back; One accepts; a third player cannot hit either of them.
    two.send({ type: "duel", action: "challenge", target: oneId });
    one.send({ type: "duel", action: "accept" });
    wait(3000);
    strike("hands");
    expect(dropped).toEqual([]);
  });

  it("gives the duel to the one who stays when the other leaves", () => {
    const { one, two, twoId, oneId, duelOf, wait } = arena();
    one.send({ type: "duel", action: "challenge", target: twoId });
    two.send({ type: "duel", action: "accept" });
    wait(3000);
    two.send({ type: "leave" });
    expect(duelOf(one)?.duel).toMatchObject({ state: "over", reason: "left", winner: oneId });
  });
});
