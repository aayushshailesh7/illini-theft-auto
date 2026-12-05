import type { Server } from "node:http";
import { createServer as createNetServer, type AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { startServer } from "../server/index.ts";
import {
  createMultiplayer,
  explainUnreachable,
  multiplayerUrl,
  readSeat,
  type ConnectionStatus,
  type SeatStorage,
} from "./multiplayer";
import {
  CLOSE_CODES,
  COME_BACK_WITHIN_MS,
  DEFAULT_SERVER_PORT,
  MOST_PLAYERS,
  PING_EVERY_MS,
  PONG,
  PONG_WITHIN_MS,
  type NetPlayer,
} from "./netSync";

let server: Server;
let url: string;

beforeAll(async () => {
  server = startServer(0);
  await new Promise((resolve) => server.once("listening", resolve));
  url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
});

afterAll(() => {
  server.close();
});

/** One tab's own session storage. */
function tabStorage(): SeatStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

/** The game open in one tab, with everything the server and the connection told it. */
function openGame(
  storage: SeatStorage = tabStorage(),
  now: () => number = Date.now,
  explainFailure?: () => Promise<string | null>,
) {
  const statuses: { status: ConnectionStatus; message: string }[] = [];
  const room = { you: "", name: "", players: [] as NetPlayer[] };
  const left: string[] = [];
  const joined: string[] = [];
  const multiplayer = createMultiplayer(
    url,
    {
      onStatus: (status, message) => statuses.push({ status, message }),
      onJoined(info) {
        Object.assign(room, info);
      },
      onPlayerJoined: (player) => joined.push(player.name),
      onPlayerLeft: (id) => left.push(id),
      onPlayerAway() {},
      onPose() {},
      onGoneFromView() {},
      onCorrection() {},
      onChat() {},
      onHit() {},
    },
    { storage, now, explainFailure },
  );
  return {
    multiplayer,
    statuses,
    room,
    left,
    joined,
    storage,
    last: () => statuses[statuses.length - 1],
    inGame: () => vi.waitFor(() => expect(room.you).not.toBe("")),
    offline: () => vi.waitFor(() => expect(multiplayer.status()).toBe("offline")),
  };
}

describe("finding the multiplayer server", () => {
  const onLaptop = { protocol: "http:", host: "localhost:5173", hostname: "localhost" };
  const hosted = {
    protocol: "https:",
    host: "illini-theft-auto.aayush.workers.dev",
    hostname: "illini-theft-auto.aayush.workers.dev",
  };
  const devServer = true;
  const built = false;

  it("while developing, uses the same computer as the page, on the server's usual port", () => {
    const expected = `ws://localhost:${DEFAULT_SERVER_PORT}/ws`;
    expect(multiplayerUrl(undefined, onLaptop, devServer)).toBe(expected);
    expect(multiplayerUrl("", onLaptop, devServer)).toBe(expected);
    expect(multiplayerUrl("   ", onLaptop, devServer)).toBe(expected);
  });

  it("as hosted, uses the page's own address, securely from a secure page", () => {
    expect(multiplayerUrl(undefined, hosted, built)).toBe(
      "wss://illini-theft-auto.aayush.workers.dev/ws",
    );
    expect(multiplayerUrl(undefined, onLaptop, built)).toBe("ws://localhost:5173/ws");
  });

  it("uses the address it was given, adding the WebSocket's path if it names none", () => {
    expect(multiplayerUrl("wss://server.example.com", hosted, built)).toBe(
      "wss://server.example.com/ws",
    );
    expect(multiplayerUrl("ws://192.168.1.20:9000", onLaptop, devServer)).toBe(
      "ws://192.168.1.20:9000/ws",
    );
    expect(multiplayerUrl("  wss://server.example.com/game ", hosted, built)).toBe(
      "wss://server.example.com/game",
    );
  });

  it("warns about an address that is not a server's, and goes on without it", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const wrong of ["server.example.com", "https://server.example.com", "wss://", "ws:// x"]) {
      expect(multiplayerUrl(wrong, onLaptop, devServer)).toBe(
        `ws://localhost:${DEFAULT_SERVER_PORT}/ws`,
      );
    }
    expect(warn).toHaveBeenCalledTimes(4);
    warn.mockRestore();
  });
});

describe("telling a used-up daily allowance from a server that is just out of reach", () => {
  const autumn = () => new Date("2026-11-05T15:00:00Z");
  const answer = (status: number, body: string) =>
    (async () => new Response(body, { status })) as unknown as typeof fetch;

  it("says when multiplayer is back when Cloudflare refuses for too many requests", async () => {
    expect(await explainUnreachable("wss://game.example.com/ws", answer(429, ""), autumn)).toBe(
      "Multiplayer is unavailable until 6 pm Central.",
    );
    expect(
      await explainUnreachable(
        "wss://game.example.com/ws",
        answer(503, "error code: 1027"),
        autumn,
      ),
    ).toBe("Multiplayer is unavailable until 6 pm Central.");
  });

  it("has nothing to add when the server is up, or nothing answers", async () => {
    expect(
      await explainUnreachable("wss://game.example.com/ws", answer(200, '{"ok":true}'), autumn),
    ).toBeNull();
    const nothing = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    expect(await explainUnreachable("ws://localhost:8787/ws", nothing, autumn)).toBeNull();
  });

  it("asks the server's own /health, over https for a secure connection", async () => {
    const asked: string[] = [];
    const recorder = (async (address: string) => {
      asked.push(address);
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    await explainUnreachable("wss://game.example.com/ws?anything=1", recorder, autumn);
    await explainUnreachable("ws://localhost:8787/ws", recorder, autumn);
    expect(asked).toEqual(["https://game.example.com/health", "http://localhost:8787/health"]);
  });
});

describe("being turned away", () => {
  it("says a name is not allowed, not that the player went offline", async () => {
    const game = openGame();
    game.multiplayer.join("Fuck");
    await game.offline();
    // Long enough for the connection's close to have arrived after the reason.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(game.last()).toEqual({
      status: "offline",
      message: "That name is not allowed. Pick another.",
    });
    expect(game.statuses.map((entry) => entry.message)).not.toContain("You went offline.");
  });

  it("says the world is full, not that the player went offline", async () => {
    const players = Array.from({ length: MOST_PLAYERS }, () => openGame());
    players.forEach((each, number) => each.multiplayer.join(`Full ${number}`));
    await Promise.all(players.map((each) => each.inGame()));
    const late = openGame();
    late.multiplayer.join("Late");
    await late.offline();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(late.last()).toEqual({
      status: "offline",
      message: "The world is full right now. Try again in a few minutes.",
    });
    for (const each of players) {
      each.multiplayer.leave();
    }
  });

  it("does not keep trying after being turned away", async () => {
    const game = openGame();
    game.multiplayer.join("Fuck");
    await game.offline();
    const statusesSoFar = game.statuses.length;
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(game.statuses.length).toBe(statusesSoFar);
  });

  it("says the server cannot be reached when nothing answers", async () => {
    // A port that was free a moment ago, so nothing is listening there.
    const free = createNetServer();
    await new Promise<void>((resolve) => free.listen(0, resolve));
    const { port } = free.address() as AddressInfo;
    await new Promise((resolve) => free.close(resolve));
    const statuses: string[] = [];
    const multiplayer = createMultiplayer(
      `ws://127.0.0.1:${port}`,
      {
        onStatus: (_status, message) => statuses.push(message),
        onJoined() {},
        onPlayerJoined() {},
        onPlayerLeft() {},
        onPlayerAway() {},
        onPose() {},
        onGoneFromView() {},
        onCorrection() {},
        onChat() {},
        onHit() {},
      },
      { storage: tabStorage() },
    );
    multiplayer.join("Sam");
    await vi.waitFor(() => expect(multiplayer.status()).toBe("offline"));
    expect(statuses[statuses.length - 1]).toBe("The multiplayer server could not be reached.");
  });

  it("says the player went offline only when they did", async () => {
    const game = openGame();
    game.multiplayer.join("Leaver");
    await game.inGame();
    game.multiplayer.leave();
    await game.offline();
    expect(game.last().message).toBe("You went offline.");
  });
});

describe("refreshing the page", () => {
  it("reclaims the player's place: the same player, and the others see nobody leave", async () => {
    const other = openGame();
    other.multiplayer.join("Other");
    await other.inGame();
    const storage = tabStorage();
    const before = openGame(storage);
    before.multiplayer.join("Refresher");
    await before.inGame();
    await vi.waitFor(() => expect(other.joined).toEqual(["Refresher"]));

    // A refresh: the page goes away, and a new one starts with the same tab's storage.
    before.multiplayer.rememberSeat();
    before.multiplayer.disconnectForTest();
    const after = openGame(storage);
    expect(after.multiplayer.resume()).toBe(true);
    await after.inGame();
    expect(after.room.you).toBe(before.room.you);
    expect(after.room.name).toBe("Refresher");
    expect(other.left).toEqual([]);
    expect(other.joined).toEqual(["Refresher"]);
    other.multiplayer.leave();
    after.multiplayer.leave();
  });

  it("keeps three tabs in one browser as three players", async () => {
    const tabs = [openGame(), openGame(), openGame()];
    tabs.forEach((tab, number) => tab.multiplayer.join(`Tab ${number}`));
    await Promise.all(tabs.map((tab) => tab.inGame()));
    expect(new Set(tabs.map((tab) => tab.room.you)).size).toBe(3);
    // A tab refreshed must take back its own place, and leave the others alone.
    tabs[1].multiplayer.rememberSeat();
    tabs[1].multiplayer.disconnectForTest();
    const refreshed = openGame(tabs[1].storage);
    refreshed.multiplayer.resume();
    await refreshed.inGame();
    expect(refreshed.room.you).toBe(tabs[1].room.you);
    expect(tabs[0].multiplayer.status()).toBe("connected");
    expect(tabs[2].multiplayer.status()).toBe("connected");
    for (const tab of [tabs[0], refreshed, tabs[2]]) {
      tab.multiplayer.leave();
    }
  });

  it("forgets the place after the time it would have been kept", () => {
    const storage = tabStorage();
    let time = 1_000_000;
    const game = openGame(storage, () => time);
    game.multiplayer.saveSeatForTest({ token: "secret", name: "Sam" });
    expect(readSeat(storage, time + COME_BACK_WITHIN_MS - 1)).not.toBeNull();
    time += COME_BACK_WITHIN_MS + 1;
    const later = openGame(storage, () => time);
    expect(later.multiplayer.resume()).toBe(false);
    expect(later.multiplayer.status()).toBe("offline");
    // Gone from storage, not just ignored.
    expect(readSeat(storage, 0)).toBeNull();
  });

  it("does not try to come back with nothing saved", () => {
    const game = openGame();
    expect(game.multiplayer.resume()).toBe(false);
    expect(game.statuses).toEqual([]);
  });

  it("forgets the place when the player goes offline, or is turned away", async () => {
    const leaver = openGame();
    leaver.multiplayer.join("Forgetter");
    await leaver.inGame();
    expect(readSeat(leaver.storage, Date.now())).not.toBeNull();
    leaver.multiplayer.leave();
    expect(readSeat(leaver.storage, Date.now())).toBeNull();

    const storage = tabStorage();
    const stale = openGame(storage);
    stale.multiplayer.saveSeatForTest({ token: "secret", name: "Fuck" });
    const after = openGame(storage);
    after.multiplayer.resume();
    await after.offline();
    expect(readSeat(storage, Date.now())).toBeNull();
    expect(after.last().message).toBe("That name is not allowed. Pick another.");
  });

  it("gives way without a fight when a duplicated tab takes the place over", async () => {
    const storage = tabStorage();
    const first = openGame(storage);
    first.multiplayer.join("Duplicate");
    await first.inGame();
    const duplicate = openGame(storage);
    duplicate.multiplayer.resume();
    await duplicate.inGame();
    await first.offline();
    expect(first.last().message).toBe("The game was opened in another tab or window.");
    await new Promise((resolve) => setTimeout(resolve, 1200));
    // The first tab has not come back to take it again.
    expect(first.multiplayer.status()).toBe("offline");
    expect(duplicate.multiplayer.status()).toBe("connected");
    duplicate.multiplayer.leave();
  });
});

/** A stand-in for the browser's WebSocket, for network failures a real server cannot stage. */
class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static made: FakeSocket[] = [];
  readonly url: string;
  readyState = FakeSocket.CONNECTING;
  sent: { type: string; token?: string }[] = [];
  private listeners = new Map<string, ((event: { code?: number; data?: string }) => void)[]>();

  constructor(url: string) {
    this.url = url;
    FakeSocket.made.push(this);
  }
  addEventListener(type: string, listener: (event: { code?: number; data?: string }) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  private fire(type: string, event: { code?: number; data?: string }) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }
  send(data: string) {
    this.sent.push(
      data === "ping" ? { type: "ping" } : (JSON.parse(data) as { type: string; token?: string }),
    );
  }
  close(code = 1000) {
    this.drop(code);
  }
  open() {
    this.readyState = FakeSocket.OPEN;
    this.fire("open", {});
  }
  receive(message: object) {
    this.fire("message", { data: JSON.stringify(message) });
  }
  receiveText(text: string) {
    this.fire("message", { data: text });
  }
  drop(code: number) {
    this.readyState = 3;
    this.fire("close", { code });
  }
}

describe("a connection that fails", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    FakeSocket.made = [];
  });

  function fakeGame() {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    const game = openGame();
    game.multiplayer.join("Sam");
    const socket = FakeSocket.made[0];
    socket.open();
    socket.receive({ type: "joined", you: "p1", token: "secret", name: "Sam", players: [] });
    return { game, socket };
  }

  it("comes back by itself after a dropped connection, with its secret", () => {
    const { game, socket } = fakeGame();
    socket.drop(1006);
    expect(game.last().status).toBe("reconnecting");
    vi.advanceTimersByTime(1000);
    const next = FakeSocket.made[1];
    next.open();
    expect(next.sent[0]).toMatchObject({ type: "join", name: "Sam", token: "secret" });
  });

  it("shows the server's reason if it arrived, even if the close says nothing", () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    const game = openGame();
    game.multiplayer.join("Sam");
    const socket = FakeSocket.made[0];
    socket.open();
    socket.receive({ type: "error", message: "That name is not allowed. Pick another." });
    socket.drop(1006);
    expect(game.last()).toEqual({
      status: "offline",
      message: "That name is not allowed. Pick another.",
    });
  });

  it("goes by the close code if that is all it has", () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    const game = openGame();
    game.multiplayer.join("Sam");
    FakeSocket.made[0].open();
    FakeSocket.made[0].drop(CLOSE_CODES.worldFull);
    expect(game.last()).toEqual({
      status: "offline",
      message: "The world is full right now. Try again in a few minutes.",
    });
  });

  it("stays in the world if the server only says something is wrong without closing", () => {
    const { game, socket } = fakeGame();
    socket.receive({ type: "error", message: "You are already in the world." });
    expect(game.multiplayer.status()).toBe("connected");
    socket.drop(1006);
    expect(game.last().status).toBe("reconnecting");
  });

  it("gives up in the end, and says so", () => {
    const { game, socket } = fakeGame();
    socket.drop(1006);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      vi.advanceTimersByTime(10_000);
      const latest = FakeSocket.made[FakeSocket.made.length - 1];
      if (latest.readyState === FakeSocket.CONNECTING) {
        latest.drop(1006);
      }
    }
    expect(game.last()).toEqual({
      status: "offline",
      message: "Lost the connection to the world.",
    });
    expect(readSeat(game.storage, Date.now())).toBeNull();
  });

  it("gives up on a server that never answers, rather than connecting for ever", () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    const game = openGame();
    game.multiplayer.join("Sam");
    expect(game.last().status).toBe("connecting");
    vi.advanceTimersByTime(30_000);
    expect(game.last()).toEqual({
      status: "offline",
      message: "The multiplayer server could not be reached.",
    });
  });

  it("connects to the one world's address, with nothing added to it", () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    openGame().multiplayer.join("Sam");
    openGame().multiplayer.join("Alex");
    expect(FakeSocket.made.map((socket) => socket.url)).toEqual([url, url]);
  });

  it("checks the connection is alive, and treats one that stops answering as dropped", () => {
    const { game, socket } = fakeGame();
    vi.advanceTimersByTime(PING_EVERY_MS);
    expect(socket.sent.filter((message) => message.type === "ping")).toHaveLength(1);
    socket.receiveText(PONG);
    vi.advanceTimersByTime(PONG_WITHIN_MS);
    expect(game.multiplayer.status()).toBe("connected");
    // The next ping goes unanswered: the connection is taken as lost, and reconnecting begins.
    vi.advanceTimersByTime(PING_EVERY_MS - PONG_WITHIN_MS + PONG_WITHIN_MS);
    expect(game.last().status).toBe("reconnecting");
  });

  it("says when multiplayer is back if the server's daily allowance has run out", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    const game = openGame(
      tabStorage(),
      Date.now,
      async () => "Multiplayer is unavailable until 6 pm Central.",
    );
    game.multiplayer.join("Sam");
    FakeSocket.made[0].drop(1006);
    await vi.waitFor(() => expect(game.multiplayer.status()).toBe("offline"));
    expect(game.last().message).toBe("Multiplayer is unavailable until 6 pm Central.");
  });

  it("does not let a late explanation undo leaving", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", FakeSocket);
    let explain: (reason: string) => void = () => {};
    const game = openGame(
      tabStorage(),
      Date.now,
      () => new Promise((resolve) => (explain = resolve)),
    );
    game.multiplayer.join("Sam");
    FakeSocket.made[0].drop(1006);
    game.multiplayer.leave();
    explain("Multiplayer is unavailable until 6 pm Central.");
    await Promise.resolve();
    await Promise.resolve();
    expect(game.last().message).toBe("You went offline.");
  });

  it("stops trying the moment the player leaves", () => {
    const { game, socket } = fakeGame();
    socket.drop(1006);
    game.multiplayer.leave();
    expect(game.last()).toEqual({ status: "offline", message: "You went offline." });
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.made.length).toBe(1);
  });
});
