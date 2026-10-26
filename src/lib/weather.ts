// London's weather for the main page, from Open-Meteo (https://open-meteo.com): free for personal, non-commercial
// use, no key, and it asks to be credited (the page says "Open-Meteo"). Its robots.txt is there to keep search
// engines out; the API itself is meant to be called by apps like this one.
// - One request gives the weather now, both days' highs, lows and chance of rain, and the hours of today and
//   tomorrow (for "Rain likely from 15:00").
// - Kept for 15 minutes (about 96 requests a day, far below its 10,000 a day). If it doesn't answer, the last good
//   copy is shown.

import { cached } from "./cache";
import { fetchJson } from "./http";
import type { WeatherDay, WeatherResponse } from "./types";

const LONDON = { lat: 51.5074, lon: -0.1278 };
const TTL = 15 * 60 * 1000;

interface OpenMeteo {
  current: { temperature_2m: number; apparent_temperature: number; weather_code: number; is_day: number; wind_speed_10m: number };
  hourly: { time: number[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; weather_code: number[] };
  daily: { temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[]; weather_code: number[] };
}

let lastGood: WeatherResponse | null = null;

function day(d: OpenMeteo["daily"], i: number): WeatherDay | undefined {
  if (d.temperature_2m_max[i] === undefined) return undefined;
  return {
    high: Math.round(d.temperature_2m_max[i]),
    low: Math.round(d.temperature_2m_min[i]),
    rain: d.precipitation_probability_max[i] ?? 0,
    code: d.weather_code[i],
  };
}

async function load(): Promise<WeatherResponse> {
  const params = new URLSearchParams({
    latitude: String(LONDON.lat),
    longitude: String(LONDON.lon),
    current: "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m",
    hourly: "temperature_2m,precipitation_probability,weather_code",
    daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
    timezone: "Europe/London",
    timeformat: "unixtime",
    forecast_days: "2",
    wind_speed_unit: "mph",
  });
  const d = await fetchJson<OpenMeteo>(`https://api.open-meteo.com/v1/forecast?${params}`, { timeoutMs: 8000 });
  const today = day(d.daily, 0);
  if (!today) throw new Error("Open-Meteo sent no forecast");
  return {
    fetchedAt: new Date().toISOString(),
    now: {
      temp: Math.round(d.current.temperature_2m),
      feels: Math.round(d.current.apparent_temperature),
      code: d.current.weather_code,
      isDay: d.current.is_day === 1,
      wind: Math.round(d.current.wind_speed_10m),
    },
    today,
    tomorrow: day(d.daily, 1),
    hours: d.hourly.time.map((t, i) => ({
      at: new Date(t * 1000).toISOString(),
      temp: Math.round(d.hourly.temperature_2m[i]),
      rain: d.hourly.precipitation_probability[i] ?? 0,
      code: d.hourly.weather_code[i],
    })),
  };
}

export async function getLondonWeather(): Promise<WeatherResponse> {
  try {
    lastGood = await cached("weather:london", TTL, load);
    return lastGood;
  } catch (err) {
    if (lastGood) return lastGood;
    throw err;
  }
}
