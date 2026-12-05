import { createElement, requireElement } from "./dom";
import { WEATHERS, type Weather } from "./weather";

/** How sharp the picture is: chosen for smoothness automatically, or fixed. */
export type Sharpness = "auto" | "fast" | "sharp";

/** How good the picture is: Low runs on any laptop; High has every effect. */
export type Quality = "low" | "medium" | "high";

export interface Settings {
  quality: Quality;
  /** The glow round bright lights at night. */
  glow: boolean;
  /** The names floating over campus landmarks. */
  labels: boolean;
  sharpness: Sharpness;
  /** Sirens and crashes. */
  sound: boolean;
  /** The frame rate counter in the corner. */
  showFps: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: "medium",
  glow: true,
  labels: true,
  sharpness: "auto",
  sound: true,
  showFps: false,
};

/** Reads saved settings back, keeping the defaults for anything missing or damaged. */
export function readSettings(saved: string | null): Settings {
  try {
    const parsed: unknown = JSON.parse(saved ?? "{}");
    const values = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<
      string,
      unknown
    >;
    return {
      quality: ["low", "medium", "high"].includes(values.quality as string)
        ? (values.quality as Quality)
        : DEFAULT_SETTINGS.quality,
      glow: typeof values.glow === "boolean" ? values.glow : DEFAULT_SETTINGS.glow,
      labels: typeof values.labels === "boolean" ? values.labels : DEFAULT_SETTINGS.labels,
      sharpness: ["auto", "fast", "sharp"].includes(values.sharpness as string)
        ? (values.sharpness as Sharpness)
        : DEFAULT_SETTINGS.sharpness,
      sound: typeof values.sound === "boolean" ? values.sound : DEFAULT_SETTINGS.sound,
      showFps: typeof values.showFps === "boolean" ? values.showFps : DEFAULT_SETTINGS.showFps,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** The menu's pages: the pause list, and the pages it leads to. */
export type MenuPage =
  "main" | "weather" | "settings" | "controls" | "credits" | "quit" | "online-join" | "online-room";

/**
 * Where Back (or Esc) leads from a page: a page opened from the pause list goes back to the
 * list; the list itself, or a page opened straight from the start screen, closes the menu,
 * back to the game or to the start screen.
 */
export function backFrom(page: MenuPage, isFromStart: boolean): MenuPage | "closed" {
  return page === "main" || isFromStart ? "closed" : "main";
}

export interface PauseMenuOptions {
  settings: Settings;
  /** The menu closed, by Resume, Back or Esc. */
  onClose(): void;
  onQuit(): void;
  onWeather(weather: Weather): void;
  onSettings(settings: Settings): void;
  /** A page was just shown. */
  onPage(page: MenuPage): void;
}

export interface PauseMenu {
  /**
   * Opens the menu at a page: the pause list, or straight to the weather, settings or
   * controls. With `isFromStart`, Back and Esc close the menu, back to the start screen.
   */
  open(page?: MenuPage, isFromStart?: boolean): void;
  close(): void;
  isOpen(): boolean;
  /** Moves to another page while the menu is open. */
  showPage(page: MenuPage): void;
  /** Goes back from the page showing, as Back and Esc do. */
  back(): void;
  /** The page showing, or null with the menu closed. */
  page(): MenuPage | null;
  /** Marks the weather now showing in the weather page. */
  showWeather(weather: Weather): void;
  /** Changes some settings from outside the menu, as a hotkey does, and saves them. */
  changeSettings(change: Partial<Settings>): void;
  settings(): Settings;
}

/**
 * The pause menu: Resume, Weather, Controls, Settings, Credits and Quit to main menu (which
 * asks first), one page at a time, each with its own heading, on a dark panel. Esc goes back a page, as Back does.
 */
export function createPauseMenu(options: PauseMenuOptions): PauseMenu {
  const menu = requireElement("pause-menu");
  const dialog = menu.querySelector<HTMLElement>("[role=dialog]");
  const pages = [...menu.querySelectorAll<HTMLElement>(".pause-page")];
  const weatherChoices = requireElement("weather-choices");
  const glowSwitch = requireElement<HTMLInputElement>("setting-glow");
  const labelsSwitch = requireElement<HTMLInputElement>("setting-labels");
  const soundSwitch = requireElement<HTMLInputElement>("setting-sound");
  const fpsSwitch = requireElement<HTMLInputElement>("setting-fps");
  const sharpnessButtons = [
    ...requireElement("setting-sharpness").querySelectorAll<HTMLButtonElement>("button"),
  ];
  const qualityButtons = [
    ...requireElement("setting-quality").querySelectorAll<HTMLButtonElement>("button"),
  ];
  let settings = options.settings;
  let isFromStart = false;
  let page: MenuPage = "main";

  for (const weather of WEATHERS) {
    const choice = createElement(
      "button",
      {
        className: "weather-choice",
        attributes: { type: "button", "data-weather": weather.id, "aria-pressed": "false" },
      },
      [
        createElement("span", {
          className: `weather-icon weather-icon-${weather.id}`,
          attributes: { "aria-hidden": "true" },
        }),
        document.createTextNode(weather.name),
      ],
    );
    choice.addEventListener("click", () => options.onWeather(weather.id));
    weatherChoices.append(choice);
  }

  function showPage(name: MenuPage): void {
    page = name;
    for (const section of pages) {
      section.hidden = section.dataset.page !== name;
    }
    const shown = pages.find((section) => !section.hidden);
    const heading = shown?.querySelector<HTMLElement>(".pause-title");
    if (heading?.id) {
      dialog?.setAttribute("aria-labelledby", heading.id);
    }
    shown?.querySelector<HTMLElement>("button, input")?.focus();
    options.onPage(name);
  }

  /** Back, or Esc: to the pause list, or out of the menu. */
  function goBack(): void {
    const destination = backFrom(page, isFromStart);
    if (destination === "closed") {
      close();
    } else {
      showPage(destination);
    }
  }

  function renderSettings(): void {
    glowSwitch.checked = settings.glow;
    labelsSwitch.checked = settings.labels;
    soundSwitch.checked = settings.sound;
    fpsSwitch.checked = settings.showFps;
    for (const button of sharpnessButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.sharpness === settings.sharpness));
    }
    for (const button of qualityButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.quality === settings.quality));
    }
  }

  function changeSettings(change: Partial<Settings>): void {
    settings = { ...settings, ...change };
    renderSettings();
    options.onSettings(settings);
  }

  function close(): void {
    if (menu.hidden) {
      return;
    }
    menu.hidden = true;
    window.removeEventListener("keydown", handleKey, true);
    options.onClose();
  }

  /** While the menu is open, Esc goes back and no key reaches the game underneath. */
  function handleKey(event: KeyboardEvent): void {
    if (event.code === "Escape") {
      event.preventDefault();
      goBack();
    }
    event.stopPropagation();
  }

  menu.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!button) {
      return;
    }
    if (button.classList.contains("menu-back")) {
      goBack();
    } else if (button.dataset.open) {
      showPage(button.dataset.open as MenuPage);
    } else if (button.dataset.action === "resume") {
      close();
    } else if (button.dataset.action === "quit") {
      close();
      options.onQuit();
    } else if (button.dataset.sharpness) {
      changeSettings({ sharpness: button.dataset.sharpness as Sharpness });
    } else if (button.dataset.quality) {
      changeSettings({ quality: button.dataset.quality as Quality });
    }
  });
  glowSwitch.addEventListener("change", () => changeSettings({ glow: glowSwitch.checked }));
  labelsSwitch.addEventListener("change", () => changeSettings({ labels: labelsSwitch.checked }));
  soundSwitch.addEventListener("change", () => changeSettings({ sound: soundSwitch.checked }));
  fpsSwitch.addEventListener("change", () => changeSettings({ showFps: fpsSwitch.checked }));
  renderSettings();

  return {
    open(startPage = "main", fromStart = false) {
      isFromStart = fromStart;
      // Over the start screen's moving flight the world is not blurred: re-blurring it every
      // frame would cost frame rate. The panel keeps the text readable instead.
      menu.classList.toggle("is-over-start", fromStart);
      if (menu.hidden) {
        menu.hidden = false;
        window.addEventListener("keydown", handleKey, true);
      }
      showPage(startPage);
    },
    close,
    isOpen: () => !menu.hidden,
    showPage,
    back: goBack,
    page: () => (menu.hidden ? null : page),
    changeSettings,
    settings: () => settings,
    showWeather(weather) {
      for (const choice of weatherChoices.querySelectorAll<HTMLButtonElement>("button")) {
        choice.setAttribute("aria-pressed", String(choice.dataset.weather === weather));
      }
    },
  };
}
