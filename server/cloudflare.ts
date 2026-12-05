import { DurableObject } from "cloudflare:workers";
import {
  CLOSE_CODES,
  CLOSE_REASONS,
  parseClientMessage,
  PING,
  PING_EVERY_MS,
  PONG,
  secureRandom,
} from "../src/netSync.ts";
import { isAllowedOrigin, parseAllowedOrigins } from "./origins.ts";
import { unavailableMessage } from "./unavailable.ts";
import {
  createMessageGate,
  createWorld,
  type Connection,
  type ConnectionRecord,
  type World,
  type WorldRecord,
  type WorldServices,
} from "./world.ts";

/**
 * The hosted game on Cloudflare's free plan. The built game (dist/) is served as files, free
 * and unlimited, without running any of this. Only two addresses run code: /health, and /ws,
 * the WebSocket the game is played over. The one shared world is a single Durable Object
 * (WorldObject), running the same world as the Node server (world.ts).
 */

interface Env {
  WORLD: DurableObjectNamespace<WorldObject>;
  /** Pages on other sites that may use the server, separated by commas; usually empty. */
  ALLOWED_ORIGINS?: string;
}

/** The one world's name: every connection goes to the same object. */
const WORLD_NAME = "campus";
const WORLD_KEY = "world";
/** The header the front door passes a player's address in, for the per-address limit. */
const ADDRESS_HEADER = "x-illini-address";
/** How often the world, with players connected, checks that each is still there. */
const HEARTBEAT_CHECK_MS = 60_000;
/** A player who has not said PING in this long (it is said every 30 s) has gone. */
const HEARTBEAT_TIMEOUT_MS = 2.5 * PING_EVERY_MS;
/** The standard close code for a connection the server had to end. */
const SERVER_ERROR = 1011;

/** What each connection keeps with it, so a world that slept can find its players again. */
interface SocketRecord {
  openedAt: number;
  address: string | null;
  live: ConnectionRecord | null;
}

/**
 * Turns a connection away with a reason the game can show, the same way the world does: by
 * accepting it just long enough to say why, then closing it with a code for the reason.
 */
function refuse(code: number, message: string): Response {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ type: "error", message }));
  server.close(code, "");
  return new Response(null, { status: 101, webSocket: client });
}

function worldOf(env: Env): DurableObjectStub<WorldObject> {
  return env.WORLD.get(env.WORLD.idFromName(WORLD_NAME));
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true });
    }
    if (url.pathname !== "/ws") {
      return new Response("Not found", { status: 404 });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("This address is for the game's WebSocket.", { status: 426 });
    }
    const allowed = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    if (!isAllowedOrigin(request.headers.get("Origin"), url.host, allowed)) {
      return new Response("This page may not use the game server.", { status: 403 });
    }
    try {
      const headers = new Headers(request.headers);
      headers.set(ADDRESS_HEADER, request.headers.get("CF-Connecting-IP") ?? "");
      return await worldOf(env).fetch(new Request(request, { headers }));
    } catch (error) {
      return refuse(CLOSE_CODES.unavailable, unavailableMessage(error, new Date()));
    }
  },
} satisfies ExportedHandler<Env>;

/**
 * The one shared world. Players' connections are accepted with the Hibernation API, so while
 * nobody says anything the object sleeps and costs nothing, and Cloudflare answers PING with
 * PONG without waking it. Because it can sleep and lose its memory, the world's lasting record
 * is saved, and what changes often (each player's position) is kept with their connection.
 */
export class WorldObject extends DurableObject<Env> {
  private record: WorldRecord = { members: [] };
  private world: World | null = null;
  /** The next time the world wants waking, to let go of a player who has not come back. */
  private awayWakeAt: number | null = null;
  private readonly connections = new WeakMap<WebSocket, Connection>();
  private readonly gates = new WeakMap<WebSocket, ReturnType<typeof createMessageGate>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    void ctx.blockConcurrencyWhile(async () => {
      this.record = (await ctx.storage.get<WorldRecord>(WORLD_KEY)) ?? { members: [] };
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      openedAt: Date.now(),
      address: request.headers.get(ADDRESS_HEADER) || null,
      live: null,
    } satisfies SocketRecord);
    await this.scheduleAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== "string") {
      return;
    }
    const connection = this.connectionOf(socket);
    let gate = this.gates.get(socket);
    if (!gate) {
      gate = createMessageGate(Date.now);
      this.gates.set(socket, gate);
    }
    const verdict = gate.admit(data);
    if (verdict === "close") {
      connection.close(CLOSE_CODES.tooManyMessages);
      await this.dropped(socket);
      return;
    }
    const message = verdict === "ok" ? parseClientMessage(data) : null;
    if (!message) {
      return;
    }
    const world = this.loadWorld();
    if (message.type !== "join") {
      world.receive(connection, message);
    } else if (world.has(connection)) {
      connection.send({ type: "error", message: "You are already in the world." });
    } else {
      world.join(connection, message);
    }
  }

  async webSocketClose(socket: WebSocket, code: number, reason: string): Promise<void> {
    // Finishes the closing handshake: without this the player's browser can be left waiting,
    // still believing the connection is open (1005, 1006 and 1015 cannot be sent back).
    try {
      socket.close([1005, 1006, 1015].includes(code) ? 1000 : code, reason);
    } catch {
      // Already closed.
    }
    await this.dropped(socket);
  }

  async webSocketError(socket: WebSocket): Promise<void> {
    await this.dropped(socket);
  }

  /** Lets go of players who have not come back, and of connections that have gone quiet. */
  async alarm(): Promise<void> {
    const world = this.loadWorld();
    const time = Date.now();
    for (const socket of this.ctx.getWebSockets()) {
      const socketRecord = socket.deserializeAttachment() as SocketRecord;
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0;
      if (time - Math.max(lastPing, socketRecord.openedAt) > HEARTBEAT_TIMEOUT_MS) {
        try {
          socket.close(SERVER_ERROR, "No heartbeat");
        } catch {
          // Already closed.
        }
        world.closed(this.connectionOf(socket));
      }
    }
    world.wake();
    await this.scheduleAlarm();
  }

  private async dropped(socket: WebSocket): Promise<void> {
    this.loadWorld().closed(this.connectionOf(socket));
    await this.scheduleAlarm();
  }

  /** The world, rebuilt from its saved record and the connections still open, after a sleep. */
  private loadWorld(): World {
    if (this.world) {
      return this.world;
    }
    const connected: [Connection, ConnectionRecord][] = [];
    for (const socket of this.ctx.getWebSockets()) {
      const socketRecord = socket.deserializeAttachment() as SocketRecord | null;
      if (socketRecord?.live) {
        connected.push([this.connectionOf(socket), socketRecord.live]);
      }
    }
    this.world = createWorld(this.record, this.services(), connected);
    return this.world;
  }

  private services(): WorldServices {
    return {
      now: () => Date.now(),
      random: secureRandom,
      save: (record) => {
        this.record = record;
        void this.ctx.storage.put(WORLD_KEY, record);
      },
      wakeAt: (time) => {
        this.awayWakeAt = time;
        void this.scheduleAlarm();
      },
    };
  }

  private connectionOf(socket: WebSocket): Connection {
    let connection = this.connections.get(socket);
    if (!connection) {
      const socketRecord = socket.deserializeAttachment() as SocketRecord | null;
      connection = {
        address: socketRecord?.address ?? null,
        send(message) {
          try {
            socket.send(JSON.stringify(message));
          } catch {
            // The connection has closed; its closing is handled on its own.
          }
        },
        close(code) {
          try {
            socket.close(code, CLOSE_REASONS[code] ?? "");
          } catch {
            // Already closed.
          }
        },
        remember(live) {
          const current = socket.deserializeAttachment() as SocketRecord;
          socket.serializeAttachment({ ...current, live } satisfies SocketRecord);
        },
      };
      this.connections.set(socket, connection);
    }
    return connection;
  }

  /**
   * One alarm does two jobs: letting go of players who have not come back, and, while anyone
   * is connected, checking every minute that each connection is alive. Each alarm counts as a
   * request, so none is set while the world is empty.
   */
  private async scheduleAlarm(): Promise<void> {
    const isAnyoneConnected = this.ctx.getWebSockets().length > 0;
    const times = [this.awayWakeAt, isAnyoneConnected ? Date.now() + HEARTBEAT_CHECK_MS : null];
    const wanted = times.filter((time): time is number => time !== null);
    if (wanted.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const next = Math.min(...wanted);
    const current = await this.ctx.storage.getAlarm();
    // Setting an alarm is itself a write, so an alarm already due sooner is left alone.
    if (current === null || next < current) {
      await this.ctx.storage.setAlarm(next);
    }
  }
}
