import { createServer, type IncomingMessage, type Server } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { DEFAULT_SERVER_PORT, MOST_MESSAGE_BYTES, PING, PONG } from "../src/netSync.ts";
import { isAllowedOrigin, parseAllowedOrigins } from "./origins.ts";
import { createWorldServer } from "./world.ts";

/** Connections are checked this often, and closed if they did not answer the last check. */
const HEARTBEAT_MS = 15_000;
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export interface ServerOptions {
  /** Pages from other computers that may use the server (see origins.ts). */
  allowedOrigins?: string[];
}

/**
 * Where a connection comes from, for counting wrong codes; null for this computer itself, which
 * is never held back, so testing on a laptop cannot lock it out.
 */
function addressOf(request: IncomingMessage): string | null {
  const address = request.socket.remoteAddress ?? null;
  return address !== null && LOOPBACK.has(address) ? null : address;
}

/**
 * The multiplayer server for playing on a laptop or a home network: WebSockets at /ws for the
 * shared world (see world.ts), /health for checking it is up, and a plain page at / that says
 * it is running. The hosted game runs the same world on Cloudflare instead (cloudflare.ts).
 * Returns the HTTP server, listening on `port`.
 */
export function startServer(port: number, options: ServerOptions = {}): Server {
  const allowedOrigins = options.allowedOrigins ?? parseAllowedOrigins(process.env.ALLOWED_ORIGINS);
  const isDeveloping = process.env.NODE_ENV !== "production";
  const world = createWorldServer({
    // Bad hits and impossible moves are dropped quietly for players; this is for developing.
    onDroppedHit(reason, from, target) {
      if (isDeveloping) {
        console.log(`Dropped a hit from ${from} on ${target}: ${reason}`);
      }
    },
    onRefusedMove(id) {
      if (isDeveloping) {
        console.log(`Refused a move from ${id}: too fast to be real`);
      }
    },
  });
  const http = createServer((request, response) => {
    if (new URL(request.url ?? "/", "http://server").pathname === "/health") {
      response.writeHead(200, {
        "content-type": "application/json",
        // The game's development server is another origin, and asks this when it cannot connect.
        "access-control-allow-origin": "*",
      });
      response.end(JSON.stringify({ ok: true, players: world.playerCount() }));
      return;
    }
    const players = world.playerCount();
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    response.end(
      `Illini Theft Auto multiplayer server: ${players} ${players === 1 ? "player" : "players"} in the world.\n`,
    );
  });
  const sockets = new WebSocketServer({
    server: http,
    path: "/ws",
    maxPayload: MOST_MESSAGE_BYTES,
    verifyClient: ({ origin, req }: { origin?: string; req: IncomingMessage }) =>
      isAllowedOrigin(origin, req.headers.host, allowedOrigins),
  });
  const isAlive = new WeakMap<WebSocket, boolean>();
  sockets.on("connection", (socket, request) => {
    isAlive.set(socket, true);
    socket.on("pong", () => isAlive.set(socket, true));
    const session = world.open({
      send(message) {
        if (socket.readyState === socket.OPEN) {
          socket.send(JSON.stringify(message));
        }
      },
      close: (code) => socket.close(code),
      address: addressOf(request),
    });
    socket.on("message", (data) => {
      const text = String(data);
      // The game's own check that the connection is alive, answered as Cloudflare answers it.
      if (text === PING) {
        socket.send(PONG);
        return;
      }
      session.receive(text);
    });
    socket.on("close", () => session.closed());
    socket.on("error", () => socket.terminate());
  });
  // A connection that has silently died (a closed laptop, a lost signal) is noticed and closed.
  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!isAlive.get(socket)) {
        socket.terminate();
        continue;
      }
      isAlive.set(socket, false);
      socket.ping();
    }
  }, HEARTBEAT_MS);
  http.on("close", () => {
    clearInterval(heartbeat);
    sockets.close();
  });
  http.listen(port);
  return http;
}

// Run directly (npm run server), it listens on PORT, as hosts set it, or the usual port.
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT ?? DEFAULT_SERVER_PORT);
  startServer(port);
  console.log(`Illini Theft Auto multiplayer server listening on port ${port}`);
}
