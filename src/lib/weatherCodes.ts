// What Open-Meteo's weather codes (the WMO codes) mean, in plain words, and which picture to show. Safe in the browser.

export type WeatherKind = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "thunder";

const CODES: Record<number, { label: string; kind: WeatherKind }> = {
  0: { label: "Clear", kind: "clear" },
  1: { label: "Mostly clear", kind: "clear" },
  2: { label: "Partly cloudy", kind: "partly" },
  3: { label: "Cloudy", kind: "cloudy" },
  45: { label: "Fog", kind: "fog" },
  48: { label: "Freezing fog", kind: "fog" },
  51: { label: "Light drizzle", kind: "drizzle" },
  53: { label: "Drizzle", kind: "drizzle" },
  55: { label: "Heavy drizzle", kind: "drizzle" },
  56: { label: "Freezing drizzle", kind: "drizzle" },
  57: { label: "Freezing drizzle", kind: "drizzle" },
  61: { label: "Light rain", kind: "rain" },
  63: { label: "Rain", kind: "rain" },
  65: { label: "Heavy rain", kind: "rain" },
  66: { label: "Freezing rain", kind: "rain" },
  67: { label: "Freezing rain", kind: "rain" },
  71: { label: "Light snow", kind: "snow" },
  73: { label: "Snow", kind: "snow" },
  75: { label: "Heavy snow", kind: "snow" },
  77: { label: "Snow grains", kind: "snow" },
  80: { label: "Showers", kind: "rain" },
  81: { label: "Heavy showers", kind: "rain" },
  82: { label: "Violent showers", kind: "rain" },
  85: { label: "Snow showers", kind: "snow" },
  86: { label: "Heavy snow showers", kind: "snow" },
  95: { label: "Thunderstorm", kind: "thunder" },
  96: { label: "Thunderstorm with hail", kind: "thunder" },
  99: { label: "Thunderstorm with hail", kind: "thunder" },
};

export function weatherOf(code: number): { label: string; kind: WeatherKind } {
  return CODES[code] ?? { label: "Unsettled", kind: "cloudy" };
}

/** Rain, drizzle, showers, snow or storms: anything falling. */
export function isWet(code: number): boolean {
  const kind = weatherOf(code).kind;
  return kind === "drizzle" || kind === "rain" || kind === "snow" || kind === "thunder";
}
