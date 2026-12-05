import { requireElement } from "./dom";
import type { PlayMode } from "./game";
import type { ViewCenter } from "./gameStage";
import {
  createMultiplayer,
  explainUnreachable,
  readSeat,
  type ConnectionStatus,
  type SeatStorage,
} from "./multiplayer";
import { countdownText, DUEL_KEYS, duelPrompt, duelResult, duelScore, opponentOf } from "./duel";
import {
  CLOSE_CODES,
  CLOSE_REASONS,
  cleanName,
  POSES_PER_SECOND,
  type NetDuel,
  type NetPose,
  type Weapon,
} from "./netSync";
import { createRoster, meetingSpot, type RosterEntry } from "./onlineRoster";
import { isOffensiveName } from "./playerNames";
import { shouldSendPose } from "./poseSending";
import type { MenuPage, PauseMenu } from "./pauseMenu";
import type { OtherPlayer } from "./worldPlayers";

/** The menu's pages for online play. */
export type OnlinePage = "online-join" | "online-room";

/** What online play needs from the rest of the game, which takes a while to load. */
export interface OnlinePlayParts {
  menu: PauseMenu;
  /** Where the player is now, or null while not playing. */
  snapshot(): NetPose | null;
  /** Opens a page of the menu, from wherever the player is. */
  openPage(page: OnlinePage): void;
  /** Starts playing, or carries on if already playing. */
  play(mode: PlayMode): void;
  /** Closes the menu, back to the game under it. */
  resume(): void;
  /** The other player under the crosshair, by their number, or null. */
  aimedPlayer(): string | null;
  /** Who to tell when this player's weapon reaches another player. */
  onStrike(handler: (id: string, weapon: Weapon) => void): void;
  /** Sets the player's health to what the server says it is. */
  syncHealth(health: number): void;
  /** Where the player gets up after a knockout, or null for the usual place. */
  setRespawnSpot(spot: ViewCenter | null): void;
  /** Where the player is, or null when not playing. */
  whereabouts(): ViewCenter | null;
  /** The server refused a move as too fast to be real: puts the player back where it says. */
  correctPosition(pose: NetPose): void;
}

export interface OnlinePlay {
  /** The game has loaded: the player can now go online and be seen. */
  attach(parts: OnlinePlayParts): void;
  /** The other players, where they are at this moment, for drawing. */
  otherPlayers(): OtherPlayer[];
  /**
   * Where to start, the first time this player plays after joining the world, so that players
   * starting together see each other. Null after that, or when offline.
   */
  takeMeetingSpot(): ViewCenter | null;
  /** The player is back on their feet after being knocked out. */
  backOnFeet(): void;
  /** A page of the menu was just shown. */
  pageShown(page: MenuPage): void;
}

/** Where the player's name is kept in this browser between visits. */
const NAME_KEY = "illini-theft-auto-name";
const NOTICE_MS = 6000;
/** How often the duel prompt and countdown are brought up to date, and how long a result shows. */
const DUEL_REFRESH_MS = 100;
const DUEL_RESULT_MS = 6000;
/** The key held down to see everyone online. */
const PLAYER_LIST_KEY = "Tab";
/** Shown to others while the player is at the menus: out of sight. */
const WATCHING_POSE: NetPose = {
  mode: "watching",
  lng: 0,
  lat: 0,
  altitude: 0,
  heading: 0,
  pitch: 0,
  roll: 0,
  speed: 0,
  action: "idle",
  rotor: 0,
  color: null,
};

/**
 * The tab's own session storage, where the place in the world is kept. Undefined where it is
 * blocked, and then a refresh simply starts afresh.
 */
function tabStorage(): SeatStorage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

function savedName(): string {
  try {
    const name = cleanName(window.localStorage.getItem(NAME_KEY));
    if (name) {
      return name;
    }
  } catch {
    // Storage can be blocked, as in a private window.
  }
  return "";
}

function saveName(name: string): void {
  try {
    window.localStorage.setItem(NAME_KEY, name);
  } catch {
    // Remembering the name is only a convenience.
  }
}

function playersOnline(count: number): string {
  return count === 1 ? "1 player online" : `${count} players online`;
}

/**
 * What is wrong with a name typed for playing online, or null if it will do. The server checks
 * again, and has the last word.
 */
export function nameProblem(typed: string): string | null {
  const name = cleanName(typed);
  if (!name) {
    return "Type a name for other players to see.";
  }
  return isOffensiveName(name) ? CLOSE_REASONS[CLOSE_CODES.nameNotAllowed] : null;
}

/** Fills a list element with players: a dot in their colour, their name, and how they stand. */
function renderPlayerList(list: HTMLUListElement, entries: RosterEntry[]): void {
  list.replaceChildren(
    ...entries.map((entry) => {
      const item = document.createElement("li");
      item.className = "player-row";
      item.classList.toggle("is-me", entry.isMe);
      item.classList.toggle("is-away", entry.isAway);
      const dot = document.createElement("span");
      dot.className = "player-dot";
      dot.style.background = entry.color;
      const name = document.createElement("span");
      name.className = "player-name";
      name.textContent = entry.name;
      item.append(dot, name);
      if (entry.isMe || entry.isAway) {
        const note = document.createElement("span");
        note.className = "player-note";
        note.textContent = entry.isMe ? "you" : "reconnecting…";
        item.append(note);
      }
      return item;
    }),
  );
}

/**
 * Online play: the Play online page (a name, then Play), the Online page with everyone in the
 * world, the chip and Tab list that show who is online, and carrying the other players'
 * positions to and from the game. Nothing connects to anything until the player presses Play,
 * or comes back to the world after a refresh.
 */
export function createOnlinePlay(serverUrl: string): OnlinePlay {
  const chip = requireElement<HTMLButtonElement>("online-chip");
  const chipText = requireElement("online-chip-text");
  const notice = requireElement("online-notice");
  const joinForm = requireElement<HTMLFormElement>("join-form");
  const joinName = requireElement<HTMLInputElement>("join-name");
  const joinSubmit = requireElement<HTMLButtonElement>("join-submit");
  const joinStatus = requireElement("join-status");
  const roomSummary = requireElement("room-summary");
  const roomStatus = requireElement("room-status");
  const roomPlayers = requireElement<HTMLUListElement>("room-players");
  const playerList = requireElement("player-list");
  const playerListTitle = requireElement("player-list-title");
  const playerListItems = requireElement<HTMLUListElement>("player-list-items");
  const startOnline = requireElement<HTMLButtonElement>("start-online");
  const startRoom = requireElement<HTMLButtonElement>("start-room");
  const startRoomHint = requireElement("start-room-hint");
  const pauseJoin = requireElement("pause-join");
  const pauseRoom = requireElement("pause-room");

  const duelScoreLine = requireElement("duel-score");
  const duelPromptLine = requireElement("duel-prompt");
  const duelCountdown = requireElement("duel-countdown");
  const duelResultBox = requireElement("duel-result");
  const duelResultTitle = requireElement("duel-result-title");
  const duelResultNote = requireElement("duel-result-note");
  const duelResultStats = requireElement("duel-result-stats");

  const roster = createRoster();
  /** The duel this player is in, offered or under way, and when its countdown ends. */
  let duel: NetDuel | null = null;
  let roundStartsAt = -Infinity;
  let resultTimer: number | null = null;
  const storage = tabStorage();
  let parts: OnlinePlayParts | null = null;
  let status: ConnectionStatus = "offline";
  /** Whether this player is in the world, or trying to get back into it. */
  let isOnline = false;
  /** The name others see this player by, as the server gave it. */
  let myName = "";
  let isMeetingSpotDue = false;
  let isShownWatching = false;
  /** The last pose sent, and when, so that only changes are sent. */
  let lastSent: { pose: NetPose; at: number } | null = null;
  let poseTimer: number | null = null;
  let noticeTimer: number | null = null;

  function showNotice(text: string): void {
    notice.textContent = text;
    notice.hidden = false;
    if (noticeTimer !== null) {
      window.clearTimeout(noticeTimer);
    }
    noticeTimer = window.setTimeout(() => {
      notice.hidden = true;
    }, NOTICE_MS);
  }

  function showLine(line: HTMLElement, text: string, isError = false): void {
    line.textContent = text;
    line.classList.toggle("is-error", isError);
  }

  const isJoinPageShowing = (): boolean => parts?.menu.page() === "online-join";

  function render(): void {
    const isReconnecting = status === "reconnecting";
    const count = playersOnline(roster.count());
    chip.hidden = !isOnline;
    chip.dataset.status = status;
    chipText.textContent = isReconnecting ? "Reconnecting…" : count;
    startOnline.hidden = isOnline;
    startRoom.hidden = !isOnline;
    startRoomHint.textContent = isReconnecting ? "Reconnecting…" : count;
    pauseJoin.hidden = isOnline;
    pauseRoom.hidden = !isOnline;
    showLine(roomStatus, isReconnecting ? "Connection lost. Reconnecting…" : "");
    roomSummary.textContent = myName ? `You are ${myName}. ${count}.` : "";
    const entries = roster.list();
    renderPlayerList(roomPlayers, entries);
    playerListTitle.textContent = count;
    renderPlayerList(playerListItems, entries);
    joinSubmit.disabled = status === "connecting";
  }

  /**
   * Checked 12 times a second, but sent only when something changed (see poseSending.ts): a
   * player standing still says nothing, which keeps a free host's daily allowance for play.
   */
  function sendPose(): void {
    const pose = parts?.snapshot() ?? null;
    const now = Date.now();
    if (pose) {
      isShownWatching = false;
      if (shouldSendPose(lastSent, pose, now)) {
        lastSent = { pose, at: now };
        multiplayer.sendPose({ ...pose, sentAt: now });
      }
    } else if (!isShownWatching) {
      // At the menus there is nothing new to say, so this is said once.
      isShownWatching = true;
      lastSent = null;
      multiplayer.sendPose({ ...WATCHING_POSE, sentAt: now });
    }
  }

  function startSendingPoses(): void {
    isShownWatching = false;
    lastSent = null;
    if (poseTimer === null) {
      poseTimer = window.setInterval(sendPose, 1000 / POSES_PER_SECOND);
    }
  }

  function stopSendingPoses(): void {
    if (poseTimer !== null) {
      window.clearInterval(poseTimer);
      poseTimer = null;
    }
  }

  /** Shows or hides a line of the duel display, with its text. */
  function showDuelLine(line: HTMLElement, text: string): void {
    line.hidden = text === "";
    if (line.textContent !== text) {
      line.textContent = text;
    }
  }

  /** Brings the duel prompt, score and countdown up to date. */
  function renderDuel(): void {
    const isPlaying = isOnline && parts?.whereabouts() != null;
    const me = roster.me();
    const nameOf = (id: string): string => roster.nameOf(id);
    const aimedAt = isPlaying ? (parts?.aimedPlayer() ?? null) : null;
    showDuelLine(duelPromptLine, isPlaying ? duelPrompt(duel, me, nameOf, aimedAt) : "");
    showDuelLine(duelScoreLine, isPlaying ? duelScore(duel, me, nameOf) : "");
    const isCounting = duel?.state === "countdown" || duel?.state === "fighting";
    showDuelLine(
      duelCountdown,
      isPlaying && isCounting ? countdownText(roundStartsAt - performance.now()) : "",
    );
  }

  /** A duel was offered, moved on, or ended. */
  function handleDuel(next: NetDuel): void {
    const me = roster.me();
    if (next.state === "over") {
      duel = null;
      parts?.setRespawnSpot(null);
      const { title, note } = duelResult(next, me, (id) => roster.nameOf(id));
      const { wins, knockouts } = roster.statsOf(me);
      duelResultTitle.textContent = title;
      duelResultNote.textContent = note;
      duelResultStats.textContent = `This session: ${wins} ${wins === 1 ? "duel" : "duels"} won · ${knockouts} ${knockouts === 1 ? "knockout" : "knockouts"}`;
      duelResultBox.hidden = false;
      if (resultTimer !== null) {
        window.clearTimeout(resultTimer);
      }
      resultTimer = window.setTimeout(() => {
        duelResultBox.hidden = true;
      }, DUEL_RESULT_MS);
    } else {
      if (next.state === "countdown") {
        roundStartsAt = performance.now() + next.startsInMs;
        if (!duel || duel.state === "offered") {
          // Each round starts again from where the duel began, not from Green Street.
          parts?.setRespawnSpot(parts.whereabouts());
          showNotice(`Duel with ${roster.nameOf(opponentOf(next, me))}: first to ${next.target}.`);
        }
      }
      duel = next;
    }
    renderDuel();
  }

  const isTypingIn = (target: EventTarget | null): boolean =>
    target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);

  /** X challenges whoever is under the crosshair, or withdraws; Y and N answer a challenge. */
  function handleDuelKey(event: KeyboardEvent): void {
    if (!isOnline || isTypingIn(event.target) || parts?.menu.isOpen() || !parts?.whereabouts()) {
      return;
    }
    const me = roster.me();
    if (event.code === DUEL_KEYS.challenge) {
      const aimedAt = parts.aimedPlayer();
      if (duel?.state === "offered" && duel.challenger === me) {
        multiplayer.duel("cancel");
      } else if (!duel && aimedAt) {
        multiplayer.duel("challenge", aimedAt);
      }
    } else if (duel?.state === "offered" && duel.challenged === me) {
      if (event.code === DUEL_KEYS.accept) {
        multiplayer.duel("accept");
      } else if (event.code === DUEL_KEYS.decline) {
        multiplayer.duel("decline");
      }
    }
  }

  /** Holding Tab while playing online shows everyone in the world. */
  function handlePlayerListKey(event: KeyboardEvent): void {
    if (event.key !== PLAYER_LIST_KEY) {
      return;
    }
    const canShow =
      isOnline && !isTypingIn(event.target) && !parts?.menu.isOpen() && parts?.whereabouts();
    if (event.type === "keydown" && canShow) {
      // Tab would otherwise move the keyboard's focus round the page.
      event.preventDefault();
      playerList.hidden = false;
    } else if (event.type === "keyup") {
      playerList.hidden = true;
    }
  }

  /** No longer in the world: back to single player, saying why. */
  function backToSinglePlayer(message: string): void {
    const wasOnline = isOnline;
    duel = null;
    parts?.setRespawnSpot(null);
    renderDuel();
    isOnline = false;
    myName = "";
    isMeetingSpotDue = false;
    playerList.hidden = true;
    stopSendingPoses();
    roster.clear();
    if (isJoinPageShowing() && !wasOnline) {
      showLine(joinStatus, message, true);
      joinName.focus();
      return;
    }
    showNotice(wasOnline ? `${message} Playing on your own now.` : message);
    if (parts?.menu.page() === "online-room") {
      parts.menu.back();
    }
  }

  const multiplayer = createMultiplayer(
    serverUrl,
    {
      onStatus(next, message) {
        status = next;
        if (next === "offline") {
          backToSinglePlayer(message);
        } else if (next === "connecting" && isJoinPageShowing()) {
          showLine(joinStatus, message);
        }
        render();
      },
      onJoined(world) {
        const isComingBack = isOnline;
        isOnline = true;
        myName = world.name;
        roster.reset(world);
        startSendingPoses();
        if (isJoinPageShowing()) {
          // Straight into the world: from the start screen on foot among the others, or
          // carrying on from wherever the player was when they paused.
          isMeetingSpotDue = parts?.whereabouts() == null;
          if (isMeetingSpotDue) {
            parts?.play("walking");
          } else {
            parts?.resume();
          }
          showNotice(`Online as ${world.name}. Hold Tab to see who is playing.`);
        } else {
          isMeetingSpotDue = !isComingBack && parts?.whereabouts() == null;
          showNotice(isComingBack ? "Back online." : `Online as ${world.name}.`);
        }
        render();
      },
      onPlayerJoined(player) {
        roster.add(player);
        showNotice(`${player.name} joined.`);
        render();
      },
      onPlayerLeft(id) {
        const name = roster.nameOf(id);
        roster.remove(id);
        showNotice(`${name} left.`);
        render();
      },
      onPlayerAway(id, isAway) {
        roster.setAway(id, isAway);
        render();
      },
      onPose: (id, pose) => roster.setPose(id, pose, Date.now()),
      onGoneFromView: (id) => roster.hide(id),
      onCorrection: (pose) => parts?.correctPosition(pose),
      onChat() {},
      onHit() {},
      onVitals(id, health, by) {
        if (id === roster.me()) {
          parts?.syncHealth(health);
        } else {
          roster.setHealth(id, health, by === null ? null : Date.now());
        }
      },
      onDuel: handleDuel,
      onStats: (id, wins, knockouts) => roster.setStats(id, wins, knockouts),
    },
    { storage, explainFailure: () => explainUnreachable(serverUrl) },
  );

  joinForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const problem = nameProblem(joinName.value);
    if (problem) {
      showLine(joinStatus, problem, true);
      joinName.focus();
      return;
    }
    const name = cleanName(joinName.value) ?? "";
    saveName(name);
    multiplayer.join(name);
  });
  joinName.addEventListener("input", () => showLine(joinStatus, ""));
  joinName.addEventListener("focus", () => joinName.select());

  requireElement("room-leave").addEventListener("click", () => multiplayer.leave());
  requireElement("room-play").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-play]");
    if (button) {
      parts?.play(button.dataset.play as PlayMode);
    }
  });
  chip.addEventListener("click", () => parts?.openPage("online-room"));
  startOnline.addEventListener("click", () => parts?.openPage("online-join"));
  startRoom.addEventListener("click", () => parts?.openPage("online-room"));
  // A refresh keeps the place in the world: the time it is kept for starts from now.
  window.addEventListener("pagehide", () => multiplayer.rememberSeat());
  window.addEventListener("keydown", handlePlayerListKey);
  window.addEventListener("keyup", handlePlayerListKey);
  // Letting go of Tab outside the page (alt-tabbing away) still hides the list.
  window.addEventListener("blur", () => {
    playerList.hidden = true;
  });

  joinName.value = savedName();
  // Straight away, not after the campus has loaded, which can take longer than the place is kept.
  if (storage && readSeat(storage, Date.now())) {
    isOnline = true;
  }
  multiplayer.resume();
  render();

  return {
    attach(attached) {
      parts = attached;
      // The server decides whether a hit on another player counts; this only claims it.
      attached.onStrike((id, weapon) => multiplayer.attack(id, weapon));
      window.addEventListener("keydown", handleDuelKey);
      window.setInterval(renderDuel, DUEL_REFRESH_MS);
      startOnline.disabled = false;
    },
    otherPlayers: () => roster.othersAt(Date.now()),
    backOnFeet() {
      if (isOnline) {
        multiplayer.respawn();
      }
    },
    takeMeetingSpot() {
      if (!isMeetingSpotDue) {
        return null;
      }
      isMeetingSpotDue = false;
      return meetingSpot(roster.myIndex());
    },
    pageShown(page) {
      if (page === "online-join") {
        showLine(joinStatus, "");
        joinName.focus();
      }
    },
  };
}
