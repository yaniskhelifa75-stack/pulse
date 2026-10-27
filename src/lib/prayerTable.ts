// The saved London Unified Prayer Timetable (src/data/prayer-times.json) and the clock-time helpers around it. Safe in
// the browser: the server uses it for /api/prayer (src/lib/prayer.ts), and the page uses it to show today's times
// straight away and with no internet (src/lib/usePrayerTimes.ts).

import saved from "@/data/prayer-times.json";
import type { PrayerKey, PrayerResponse, PrayerTime } from "./types";

export const TZ = "Europe/London";

export const PRAYERS: [PrayerKey, string][] = [
  ["fajr", "Fajr"],
  ["sunrise", "Sunrise"],
  ["dhuhr", "Dhuhr"],
  ["asr", "Asr"],
  ["maghrib", "Maghrib"],
  ["isha", "Isha"],
];

export type DayTimes = Record<PrayerKey, string>;

export const TIMETABLE_LABEL = "London Unified Prayer Timetable";

/** "2026-10-25" for the given moment, on London's calendar. */
export function londonDate(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "5:04", "05:04" or "05:04 (GMT)" -> "05:04"; anything else -> null. */
export function cleanTime(value: unknown): string | null {
  const m = typeof value === "string" ? value.match(/(\d{1,2}):(\d{2})/) : null;
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

/** The exact moment of a London clock time on a London date, allowing for GMT/BST. */
export function londonInstant(date: string, hhmm: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  );
  const shownInLondon = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess - (shownInLondon - guess)).toISOString();
}

export function complete(raw: Record<PrayerKey, unknown>): DayTimes {
  const out = {} as DayTimes;
  for (const [key] of PRAYERS) {
    const t = cleanTime(raw[key]);
    if (!t) throw new Error(`missing ${key} time`);
    out[key] = t;
  }
  return out;
}

/** A day from the saved London Unified timetable, if the file has it. */
export function savedDay(date: string): DayTimes | null {
  const row = (saved.days as Record<string, string[]>)[date];
  if (!row || row.length !== PRAYERS.length) return null;
  try {
    return complete(Object.fromEntries(PRAYERS.map(([key], i) => [key, row[i]])) as Record<PrayerKey, string>);
  } catch {
    return null;
  }
}

export function toList(date: string, times: DayTimes): PrayerTime[] {
  return PRAYERS.map(([key, name]) => ({ key, name, time: times[key], at: londonInstant(date, times[key]) }));
}

/** Today's times straight from the saved timetable (no Islamic date), or null for a day it doesn't have. */
export function timetableFor(now: number): PrayerResponse | null {
  const today = londonDate(now);
  const day = savedDay(today);
  if (!day) return null;
  const next = savedDay(addDays(today, 1));
  return {
    fetchedAt: new Date(now).toISOString(),
    date: today,
    source: "london-unified",
    sourceLabel: TIMETABLE_LABEL,
    times: toList(today, day),
    tomorrowFajr: next ? toList(addDays(today, 1), next)[0] : undefined,
  };
}
