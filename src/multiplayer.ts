import {
  CLOSE_CODES,
  CLOSE_REASONS,
  COME_BACK_WITHIN_MS,
  DEFAULT_SERVER_PORT,
  PING,
  PING_EVERY_MS,
  PONG,
  PONG_WITHIN_MS,
  unavailableUntilText,
  type ClientMessage,
  type NetPlayer,
  type NetPose,
  type ServerMessage,
  WEAPONS,
  type DuelAction,
  type NetDuel,
  type Weapon,
} from "./netSync";

/** How the link to the multiplayer server stands. */
export type ConnectionStatus = "offline" | "connecting" | "connected" | "reconnecting";

/** What the server has to say, as it arrives. */
export interface MultiplayerEvents {
  /** The connection changed: a short message says how, for showing to the player. */
  onStatus(status: ConnectionStatus, message: string): void;
  /** In the world: this player's id and name, and everyone in it. */
  onJoined(world: { you: string; name: string; players: NetPlayer[] }): void;
  onPlayerJoined(player: NetPlayer): void;
  onPlayerLeft(id: string): void;
  /** A player's connection dropped and their place is being kept, or they came back. */
  onPlayerAway(id: string, isAway: boolean): void;
  onPose(id: string, pose: NetPose): void;
  /** A player went out of sight: they are no longer drawn until they come back into it. */
  onGoneFromView(id: string): void;
  /** The server refused a move as too fast: the player is to be put back here. */
  onCorrection(pose: NetPose): void;
  onChat(message: { id: string; name: string; text: string }): void;
  onHit(from: string, damage: number): void;
  /** A player's health as the server has it now; `by` is who hit them, if anyone did. */
  onVitals?(id: string, health: number, by: string | null): void;
  /** A duel this player is in was offered, moved on, or ended. */
  onDuel?(duel: NetDuel): void;
  /** A player's duels won and knockouts this session. */
  onStats?(id: string, wins: number, knockouts: number): void;
}

export interface Multiplayer {
  /** Joins the one shared world with a name. */
  join(name: string): void;
  /**
   * Goes back into the world, if this tab's place there can still be kept, as after
   * refreshing the page. Returns whether it is trying.
   */
  resume(): boolean;
  leave(): void;
  /** Notes the moment this page is going away, which the place's time is counted from. */
  rememberSeat(): void;
  sendPose(pose: NetPose): void;
  chat(text: string): void;
  /** Claims a hit on another player with a weapon; the server decides whether it counts. */
  attack(target: string, weapon: Weapon): void;
  /** Challenges a player to a duel, or answers or withdraws one. */
  duel(action: DuelAction, target?: string): void;
  /** Tells the server this player is back on their feet after being knocked out. */
  respawn(): void;
  status(): ConnectionStatus;
  /** For tests: the connection drops, as when a page is refreshed. */
  disconnectForTest(): void;
  /** For tests: a place saved as if the player had been in the world. */
  saveSeatForTest(seat: { token: string; name: string }): void;
}

/** What this tab remembers, to get back its place in the world: the secret, and the name. */
export interface Seat {
  token: string;
  name: string;
  /** When the player was last known to be connected, in milliseconds. */
  at: number;
}

/** The parts of the browser's storage used. */
export type SeatStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface MultiplayerOptions {
  /**
   * Where the place in the world is kept. This is the tab's session storage, not local storage:
   * a refresh gets the place back, but three tabs in one browser stay three players.
   */
  storage?: SeatStorage;
  now?: () => number;
  /**
   * Asked, when the server could not be reached at all, whether there is a reason worth
   * telling the player, such as a free host's daily allowance having run out.
   */
  explainFailure?(): Promise<string | null>;
}

const SEAT_KEY = "illini-theft-auto-world-seat";
/** After a dropped connection, tries again after these waits, then gives up. */
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 8000, 8000];
/** A server that has not answered in this long is not going to. */
const CONNECT_TIMEOUT_MS = 8000;
const CANNOT_REACH_SERVER = "The multiplayer server could not be reached.";
const LEFT_THE_WORLD = "You went offline.";
const LOST_CONNECTION = "Lost the connection to the world.";
const SERVER_CLOSE_CODES: number[] = Object.values(CLOSE_CODES);
/** The standard code for a connection lost without a proper close. */
const ABNORMAL_CLOSE = 1006;
/** How long to wait for the server's /health when it could not be reached. */
const HEALTH_TIMEOUT_MS = 4000;

/**
 * The address of the multiplayer server's WebSocket: the one this build was given
 * (VITE_MULTIPLAYER_URL, with /ws added if it names no path), or otherwise the page's own
 * site. The hosted game serves the page and the server from one address; while developing,
 * the game's own server (Vite) is separate from `npm run server`, on its usual port. The
 * connection is secure if the page came over a secure one: browsers refuse anything less.
 */
export function multiplayerUrl(
  configured: string | undefined,
  page: Pick<Location, "protocol" | "host" | "hostname">,
  isDevServer: boolean,
): string {
  const address = configured?.trim();
  if (address) {
    if (/^wss?:\/\/[^\s/]/i.test(address) && URL.canParse(address)) {
      const given = new URL(address);
      if (given.pathname === "/") {
        given.pathname = "/ws";
      }
      return given.href;
    }
    console.warn("VITE_MULTIPLAYER_URL should start with ws:// or wss://, so it was not used.");
  }
  const scheme = page.protocol === "https:" ? "wss" : "ws";
  return isDevServer
    ? `${scheme}://${page.hostname}:${DEFAULT_SERVER_PORT}/ws`
    : `${scheme}://${page.host}/ws`;
}

/**
 * Asks the server's /health whether a free host's daily allowance has run out. That is the
 * one reason worth telling apart from "could not be reached": it says when multiplayer is
 * back. Cloudflare answers with its own error page (error 1027, "too many requests") instead
 * of running the server. Null if that is not it, or if nothing answers at all.
 */
export async function explainUnreachable(
  serverUrl: string,
  fetcher: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<string | null> {
  const health = new URL(serverUrl);
  health.protocol = health.protocol === "wss:" ? "https:" : "http:";
  health.pathname = "/health";
  health.search = "";
  try {
    const response = await fetcher(health.href, {
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    const text = await response.text();
    if (response.status === 429 || /\b1027\b/.test(text)) {
      return unavailableUntilText(now());
    }
  } catch {
    // Nothing answered: the server is simply out of reach.
  }
  return null;
}

/**
 * The place in the world saved in this tab, if there is one and it can still be being kept. A
 * place too old to be kept any more is forgotten.
 */
export function readSeat(storage: SeatStorage, now: number): Seat | null {
  let seat: Partial<Seat> | null = null;
  try {
    seat = JSON.parse(storage.getItem(SEAT_KEY) ?? "null") as Partial<Seat> | null;
  } catch {
    // Damaged, so as good as not there.
  }
  const isGood =
    seat !== null &&
    typeof seat.token === "string" &&
    typeof seat.name === "string" &&
    typeof seat.at === "number" &&
    now - seat.at <= COME_BACK_WITHIN_MS;
  if (!isGood) {
    forgetSeat(storage);
    return null;
  }
  return seat as Seat;
}

function forgetSeat(storage: SeatStorage): void {
  try {
    storage.removeItem(SEAT_KEY);
  } catch {
    // Storage can be blocked, as in a private window: then nothing was saved.
  }
}

function saveSeat(storage: SeatStorage, seat: Seat): void {
  try {
    storage.setItem(SEAT_KEY, JSON.stringify(seat));
  } catch {
    // Storage can be blocked: a refresh then starts afresh, and nothing else is lost.
  }
}

/** Storage that holds nothing, where the browser's own is not to be had. */
const NO_STORAGE: SeatStorage = {
  getItem: () => null,
  setItem() {},
  removeItem() {},
};

/**
 * The game's link to the multiplayer server at `url`. A dropped connection is retried a few
 * times, coming back to the same place in the world with the secret the server gave, and
 * so is a refreshed page (see `resume`). The server's reason for turning a player away is what
 * the player is told, and nothing is retried after one.
 */
export function createMultiplayer(
  url: string,
  events: MultiplayerEvents,
  options: MultiplayerOptions = {},
): Multiplayer {
  const storage = options.storage ?? NO_STORAGE;
  const now = options.now ?? Date.now;
  let socket: WebSocket | null = null;
  let status: ConnectionStatus = "offline";
  /** This player's place in the world, kept for coming back to it after a dropped connection. */
  let seat: { token: string; name: string } | null = null;
  let wantedName = "";
  let reconnects = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let pongTimer: ReturnType<typeof setTimeout> | null = null;
  /** Counts attempts, so that a late answer about an old one is not taken for a newer one's. */
  let attempts = 0;
  /** The reason the server gave for turning the player away, until the connection closes. */
  let rejection: string | null = null;

  function setStatus(next: ConnectionStatus, message: string): void {
    status = next;
    events.onStatus(next, message);
  }

  function send(message: ClientMessage): void {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  }

  function stopTimers(): void {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (connectTimer !== null) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (pongTimer !== null) {
      clearTimeout(pongTimer);
      pongTimer = null;
    }
  }

  /** Says PING every so often; a connection whose PONG does not come back is taken as lost. */
  function startHeartbeat(opened: WebSocket): void {
    pingTimer = setInterval(() => {
      if (socket !== opened || opened.readyState !== WebSocket.OPEN) {
        return;
      }
      opened.send(PING);
      pongTimer ??= setTimeout(() => {
        pongTimer = null;
        if (socket === opened) {
          // Nothing came back: the connection is dead, whatever the browser believes.
          socket = null;
          opened.close();
          closed(ABNORMAL_CLOSE);
        }
      }, PONG_WITHIN_MS);
    }, PING_EVERY_MS);
  }

  function open(hello: ClientMessage, isComingBack: boolean): void {
    attempts += 1;
    rejection = null;
    setStatus(
      isComingBack ? "reconnecting" : "connecting",
      isComingBack ? "Reconnecting…" : "Connecting…",
    );
    let opened: WebSocket;
    try {
      opened = new WebSocket(url);
    } catch {
      setStatus("offline", CANNOT_REACH_SERVER);
      return;
    }
    socket = opened;
    connectTimer = setTimeout(() => {
      connectTimer = null;
      opened.close();
    }, CONNECT_TIMEOUT_MS);
    opened.addEventListener("open", () => {
      if (connectTimer !== null) {
        clearTimeout(connectTimer);
        connectTimer = null;
      }
      send(hello);
      startHeartbeat(opened);
    });
    opened.addEventListener("message", (event) => receive(String(event.data)));
    opened.addEventListener("close", (event) => {
      if (socket === opened) {
        socket = null;
        closed(event.code);
      }
    });
    // A connection that never got going may report only this, with no close to follow.
    opened.addEventListener("error", () => {
      if (socket === opened && opened.readyState !== WebSocket.OPEN) {
        socket = null;
        closed(ABNORMAL_CLOSE);
      }
    });
  }

  /** Done with online play: nothing will be retried, and the place in the world is forgotten. */
  function giveUp(message: string): void {
    attempts += 1;
    stopTimers();
    seat = null;
    forgetSeat(storage);
    setStatus("offline", message);
  }

  function closed(code: number): void {
    stopTimers();
    const reason = rejection;
    rejection = null;
    // The most specific reason wins. The server closing with a reason of its own, or having
    // given one before the connection went, always comes before anything more general.
    if (SERVER_CLOSE_CODES.includes(code) || (reason && !seat)) {
      giveUp(reason ?? CLOSE_REASONS[code] ?? LOST_CONNECTION);
      return;
    }
    if (seat && reconnects < RECONNECT_DELAYS_MS.length) {
      const comeBack = seat;
      const delay = RECONNECT_DELAYS_MS[reconnects];
      reconnects += 1;
      saveSeat(storage, { ...comeBack, at: now() });
      setStatus("reconnecting", "Connection lost. Reconnecting…");
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        open({ type: "join", name: comeBack.name, token: comeBack.token }, true);
      }, delay);
      return;
    }
    const fallback = seat ? LOST_CONNECTION : CANNOT_REACH_SERVER;
    const explain = options.explainFailure;
    if (!explain) {
      giveUp(fallback);
      return;
    }
    // Asked first, in case there is more to say than that the server could not be reached.
    const attempt = attempts;
    void explain()
      .catch(() => null)
      .then((reason) => {
        if (attempt === attempts && socket === null) {
          giveUp(reason ?? fallback);
        }
      });
  }

  function receive(raw: string): void {
    if (raw === PONG) {
      if (pongTimer !== null) {
        clearTimeout(pongTimer);
        pongTimer = null;
      }
      return;
    }
    let message: ServerMessage;
    try {
      message = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }
    switch (message.type) {
      case "joined":
        // The name asked for is kept for coming back: the server numbers it again if need be.
        seat = { token: message.token, name: wantedName };
        reconnects = 0;
        saveSeat(storage, { ...seat, at: now() });
        setStatus("connected", "Online.");
        events.onJoined(message);
        break;
      case "error":
        // Kept for when the connection closes. If it does not, the player is still playing.
        rejection = message.message;
        break;
      case "player-joined":
        events.onPlayerJoined(message.player);
        break;
      case "player-left":
        events.onPlayerLeft(message.id);
        break;
      case "player-away":
        events.onPlayerAway(message.id, message.isAway);
        break;
      case "state":
        events.onPose(message.id, message.pose);
        break;
      case "gone-from-view":
        events.onGoneFromView(message.id);
        break;
      case "correction":
        events.onCorrection(message.pose);
        break;
      case "chat":
        events.onChat(message);
        break;
      case "hit":
        events.onHit(message.from, message.damage);
        break;
      case "vitals":
        events.onVitals?.(message.id, message.health, message.by);
        break;
      case "duel":
        events.onDuel?.(message.duel);
        break;
      case "stats":
        events.onStats?.(message.id, message.wins, message.knockouts);
        break;
    }
  }

  return {
    join(name) {
      wantedName = name;
      open({ type: "join", name }, false);
    },
    resume() {
      const saved = readSeat(storage, now());
      if (!saved) {
        return false;
      }
      seat = { token: saved.token, name: saved.name };
      wantedName = saved.name;
      open({ type: "join", name: saved.name, token: saved.token }, true);
      return true;
    },
    leave() {
      send({ type: "leave" });
      // At once, whatever the network is doing: nothing more is heard from this connection.
      const leaving = socket;
      socket = null;
      leaving?.close();
      giveUp(LEFT_THE_WORLD);
    },
    rememberSeat() {
      if (seat && status === "connected") {
        saveSeat(storage, { ...seat, at: now() });
      }
    },
    sendPose: (pose) => send({ type: "state", pose }),
    chat: (text) => send({ type: "chat", text }),
    attack: (target, weapon) =>
      send({ type: "hit", target, damage: WEAPONS[weapon].damage, weapon }),
    duel: (action, target) => send({ type: "duel", action, ...(target ? { target } : {}) }),
    respawn: () => send({ type: "respawn" }),
    status: () => status,
    disconnectForTest() {
      stopTimers();
      const dropped = socket;
      socket = null;
      seat = null;
      dropped?.close();
    },
    saveSeatForTest(seat) {
      saveSeat(storage, { ...seat, at: now() });
    },
  };
}
