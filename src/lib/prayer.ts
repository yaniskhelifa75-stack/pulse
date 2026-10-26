// Today's prayer times for London.
// - First choice: the London Unified Prayer Timetable (East London Mosque's, the one most London mosques follow),
//   saved for whole years in src/data/prayer-times.json by scripts/build-prayer-times.mjs. Its server doesn't answer
//   Vercel's data centres, so the live site can't rely on asking it.
// - For a day the saved file doesn't have (a new year before it's been added), the same timetable live from
//   londonprayertimes.com, when LONDON_PRAYER_TIMES_KEY is set and it answers.
// - Otherwise: free calculated times from Aladhan (Moonsighting Committee method, Standard/Shafi'i Asr), a few
//   minutes different. Aladhan also gives the Islamic (Hijri) date.
// All times are London clock times, so they follow GMT/BST by themselves.

import saved from "@/data/prayer-times.json";
import { cached } from "./cache";
import { errorMessage, fetchJson } from "./http";
import type { PrayerKey, PrayerResponse, PrayerTime } from "./types";

const TZ = "Europe/London";
const LONDON = { lat: 51.5074, lon: -0.1278 };
const TTL = 6 * 60 * 60 * 1000; // a day's timetable doesn't change; 6 hours keeps memory tidy

const PRAYERS: [PrayerKey, string][] = [
  ["fajr", "Fajr"],
  ["sunrise", "Sunrise"],
  ["dhuhr", "Dhuhr"],
  ["asr", "Asr"],
  ["maghrib", "Maghrib"],
  ["isha", "Isha"],
];

type DayTimes = Record<PrayerKey, string>;

/** "2026-10-25" for the given moment, on London's calendar. */
export function londonDate(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "5:04", "05:04" or "05:04 (GMT)" -> "05:04"; anything else -> null. */
function cleanTime(value: unknown): string | null {
  const m = typeof value === "string" ? value.match(/(\d{1,2}):(\d{2})/) : null;
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

/** The exact moment of a London clock time on a London date, allowing for GMT/BST. */
function londonInstant(date: string, hhmm: string): string {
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

function complete(raw: Record<PrayerKey, unknown>): DayTimes {
  const out = {} as DayTimes;
  for (const [key] of PRAYERS) {
    const t = cleanTime(raw[key]);
    if (!t) throw new Error(`missing ${key} time`);
    out[key] = t;
  }
  return out;
}

interface LondonUnifiedDay {
  date?: string;
  fajr?: string;
  sunrise?: string;
  dhuhr?: string;
  asr?: string;
  magrib?: string;
  isha?: string;
}

/** A day from the saved London Unified timetable, if the file has it. */
function savedDay(date: string): DayTimes | null {
  const row = (saved.days as Record<string, string[]>)[date];
  if (!row || row.length !== PRAYERS.length) return null;
  try {
    return complete(Object.fromEntries(PRAYERS.map(([key], i) => [key, row[i]])) as Record<PrayerKey, string>);
  } catch {
    return null;
  }
}

/** The London Unified timetable for a day: from the saved file, or else live from londonprayertimes.com. */
async function londonUnified(date: string, key: string | undefined): Promise<DayTimes> {
  const day = savedDay(date);
  if (day) return day;
  if (!key) throw new Error("not in the saved timetable, and no key to ask for it");
  return cached(`prayer:lupt:${date}`, TTL, () => loadLondonUnified(date, key));
}

async function loadLondonUnified(date: string, key: string): Promise<DayTimes> {
  const url =
    `https://www.londonprayertimes.com/api/times/?format=json&24hours=true&date=${date}` +
    `&key=${encodeURIComponent(key)}`;
  const d = await fetchJson<LondonUnifiedDay>(url);
  if (d.date && d.date !== date) throw new Error("timetable answered for a different day");
  // Its "asr" is the Standard (Shafi'i) time; "asr_2" would be the Hanafi one.
  return complete({ fajr: d.fajr, sunrise: d.sunrise, dhuhr: d.dhuhr, asr: d.asr, maghrib: d.magrib, isha: d.isha });
}

interface AladhanDay {
  data?: {
    timings?: Record<string, string>;
    date?: { hijri?: { day?: string; year?: string; month?: { en?: string } } };
  };
}

async function loadAladhan(date: string): Promise<{ times: DayTimes; hijri?: string }> {
  const [y, m, d] = date.split("-");
  const url =
    `https://api.aladhan.com/v1/timings/${d}-${m}-${y}?latitude=${LONDON.lat}&longitude=${LONDON.lon}` +
    `&method=15&school=0&timezonestring=${encodeURIComponent(TZ)}`;
  const res = await fetchJson<AladhanDay>(url);
  const t = res.data?.timings ?? {};
  const h = res.data?.date?.hijri;
  return {
    times: complete({ fajr: t.Fajr, sunrise: t.Sunrise, dhuhr: t.Dhuhr, asr: t.Asr, maghrib: t.Maghrib, isha: t.Isha }),
    hijri: h?.day && h.month?.en && h.year ? `${Number(h.day)} ${h.month.en} ${h.year} AH` : undefined,
  };
}

function toList(date: string, times: DayTimes): PrayerTime[] {
  return PRAYERS.map(([key, name]) => ({ key, name, time: times[key], at: londonInstant(date, times[key]) }));
}

export async function getPrayerTimes(now = Date.now()): Promise<PrayerResponse> {
  const today = londonDate(now);
  const tomorrow = addDays(today, 1);
  const key = process.env.LONDON_PRAYER_TIMES_KEY?.trim();

  // Both sources at once: Aladhan is the fallback and also gives the Hijri date.
  const [unifiedToday, unifiedTomorrow, calcToday, calcTomorrow] = await Promise.allSettled([
    londonUnified(today, key),
    londonUnified(tomorrow, key),
    cached(`prayer:calc:${today}`, TTL, () => loadAladhan(today)),
    cached(`prayer:calc:${tomorrow}`, TTL, () => loadAladhan(tomorrow)),
  ]);

  const hijri = calcToday.status === "fulfilled" ? calcToday.value.hijri : undefined;
  const base = { fetchedAt: new Date().toISOString(), date: today, hijri };

  if (unifiedToday.status === "fulfilled") {
    const nextDay =
      unifiedTomorrow.status === "fulfilled"
        ? unifiedTomorrow.value
        : calcTomorrow.status === "fulfilled"
          ? calcTomorrow.value.times
          : null;
    return {
      ...base,
      source: "london-unified",
      sourceLabel: "London Unified Prayer Timetable",
      times: toList(today, unifiedToday.value),
      tomorrowFajr: nextDay ? toList(tomorrow, nextDay)[0] : undefined,
    };
  }

  if (calcToday.status === "rejected") throw calcToday.reason;
  return {
    ...base,
    source: "calculated",
    sourceLabel: "Calculated times (Moonsighting Committee)",
    times: toList(today, calcToday.value.times),
    tomorrowFajr: calcTomorrow.status === "fulfilled" ? toList(tomorrow, calcTomorrow.value.times)[0] : undefined,
    // Never include the key: errorMessage only gives things like "HTTP 401" or "timed out".
    warning: `London Unified timetable unavailable (${errorMessage(unifiedToday.reason)})`,
  };
}
