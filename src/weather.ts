/** The weather the world can have, and the time of day each one starts at. */

export type Weather = "sunny" | "rainy" | "winter" | "neon";

export interface WeatherInfo {
  id: Weather;
  name: string;
  /** When the clock starts in this weather, in minutes after midnight. */
  startsAtMinutes: number;
}

export const WEATHERS: WeatherInfo[] = [
  { id: "sunny", name: "Sunny", startsAtMinutes: 14 * 60 + 10 },
  { id: "rainy", name: "Rainy", startsAtMinutes: 17 * 60 + 20 },
  { id: "winter", name: "Winter", startsAtMinutes: 10 * 60 + 40 },
  { id: "neon", name: "Neon night", startsAtMinutes: 23 * 60 + 40 },
];

export function isWeather(value: unknown): value is Weather {
  return WEATHERS.some((weather) => weather.id === value);
}

export function weatherInfo(weather: Weather): WeatherInfo {
  return WEATHERS.find((entry) => entry.id === weather) ?? WEATHERS[0];
}

/** The weather after this one, for the hotkey that cycles through them all. */
export function nextWeather(weather: Weather): Weather {
  const index = WEATHERS.findIndex((entry) => entry.id === weather);
  return WEATHERS[(index + 1) % WEATHERS.length].id;
}

/** A time of day as a clock shows it, such as "2:10 PM", from minutes after midnight. */
export function clockText(minutes: number): string {
  const inDay = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(inDay / 60);
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(inDay % 60).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}
