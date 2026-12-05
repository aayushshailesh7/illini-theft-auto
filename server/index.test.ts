import type { AddressInfo } from "node:net";
import { afterAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { PING, PONG, type ServerMessage } from "../src/netSync.ts";
import { startServer } from "./index.ts";

const server = startServer(0);
const port = (): number => (server.address() as AddressInfo).port;

afterAll(() => {
  server.close();
});

/** Connects to the server and collects what it says. */
async function connect() {
  await new Promise((resolve) =>
    server.listening ? resolve(null) : server.once("listening", resolve),
  );
  const socket = new WebSocket(`ws://127.0.0.1:${port()}/ws`);
  const received: ServerMessage[] = [];
  const texts: string[] = [];
  socket.on("message", (data) => {
    const text = String(data);
    if (text === PONG) {
      texts.push(text);
      return;
    }
    received.push(JSON.parse(text) as ServerMessage);
  });
  await new Promise((resolve) => socket.once("open", resolve));
  /** Waits until a message of a kind has arrived, and returns it. */
  const next = async (type: ServerMessage["type"]): Promise<ServerMessage> => {
    for (let tries = 0; tries < 100; tries += 1) {
      const found = received.find((message) => message.type === type);
      if (found) {
        received.splice(received.indexOf(found), 1);
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`No ${type} message`);
  };
  return {
    socket,
    next,
    texts,
    send: (message: object) => socket.send(JSON.stringify(message)),
  };
}

/** Tries to connect as a page at `origin` would, and says whether the server let it in. */
async function isLetIn(origin: string): Promise<boolean> {
  await new Promise((resolve) =>
    server.listening ? resolve(null) : server.once("listening", resolve),
  );
  const socket = new WebSocket(`ws://127.0.0.1:${port()}/ws`, { origin });
  const isOpen = await new Promise<boolean>((resolve) => {
    socket.once("open", () => resolve(true));
    socket.once("error", () => resolve(false));
  });
  socket.close();
  return isOpen;
}

describe("the multiplayer server", () => {
  it("runs the world over real WebSockets: join with a name, and pass on a position", async () => {
    const first = await connect();
    first.send({ type: "join", name: "First" });
    await first.next("joined");
    const second = await connect();
    second.send({ type: "join", name: "Second" });
    await second.next("joined");
    await first.next("player-joined");
    const pose = {
      mode: "driving",
      lng: -88.23,
      lat: 40.11,
      altitude: 0,
      heading: 45,
      pitch: 0,
      roll: 0,
      speed: 12,
      action: "idle",
      rotor: 0,
      color: "#ff5f05",
    };
    // Positions go only to players near enough to see: the first player stands close by.
    first.send({ type: "state", pose: { ...pose, mode: "walking", speed: 0, color: null } });
    second.send({ type: "state", pose });
    expect(await first.next("state")).toMatchObject({ type: "state", pose });
    first.socket.close();
    second.socket.close();
  });

  it("answers the game's PING with PONG, as Cloudflare does", async () => {
    const player = await connect();
    player.socket.send(PING);
    for (let tries = 0; tries < 100 && player.texts.length === 0; tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(player.texts).toEqual([PONG]);
    player.socket.close();
  });

  it("lets in the game's own pages and turns other websites away", async () => {
    expect(await isLetIn("http://127.0.0.1:5173")).toBe(true);
    expect(await isLetIn("https://somewhere-else.example")).toBe(false);
  });

  it("says it is up at /health, for checking whether it can be reached", async () => {
    await new Promise((resolve) =>
      server.listening ? resolve(null) : server.once("listening", resolve),
    );
    const response = await fetch(`http://127.0.0.1:${port()}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ ok: true, players: expect.any(Number) });
  });

  it("says it is running to anyone who looks at its page", async () => {
    await new Promise((resolve) =>
      server.listening ? resolve(null) : server.once("listening", resolve),
    );
    const response = await fetch(`http://127.0.0.1:${port()}/`);
    expect(await response.text()).toContain("multiplayer server");
  });
});
