// Today's prayer times for London.
// - First choice: the London Unified Prayer Timetable (East London Mosque's, the one most London mosques follow),
//   saved for whole years in src/data/prayer-times.json by scripts/build-prayer-times.mjs. Its server doesn't answer
//   Vercel's data centres, so the live site can't rely on asking it.
// - For a day the saved file doesn't have (a new year before it's been added), the same timetable live from
//   londonprayertimes.com, when LONDON_PRAYER_TIMES_KEY is set and it answers.
// - Otherwise: free calculated times from Aladhan (Moonsighting Committee method, Standard/Shafi'i Asr), a few
//   minutes different. Aladhan also gives the Islamic (Hijri) date.
// All times are London clock times, so they follow GMT/BST by themselves.
// prayerDayTimes() gives any one day's times the same way, for the prayer alerts (src/lib/alarms/).

import { cached } from "./cache";
import { errorMessage, fetchJson } from "./http";
import { TIMETABLE_LABEL, TZ, addDays, complete, londonDate, savedDay, toList, type DayTimes } from "./prayerTable";
import type { PrayerResponse } from "./types";

export { londonDate };

const LONDON = { lat: 51.5074, lon: -0.1278 };
const TTL = 6 * 60 * 60 * 1000; // a day's timetable doesn't change; 6 hours keeps memory tidy

interface LondonUnifiedDay {
  date?: string;
  fajr?: string;
  sunrise?: string;
  dhuhr?: string;
  asr?: string;
  magrib?: string;
  isha?: string;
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

/**
 * One day's times for the prayer alerts (src/lib/alarms/), with the same backups as the panel: the saved London Unified
 * timetable, else the same timetable live, else Aladhan's calculated times. Null if none of them answers.
 */
export async function prayerDayTimes(date: string): Promise<DayTimes | null> {
  try {
    return await londonUnified(date, process.env.LONDON_PRAYER_TIMES_KEY?.trim());
  } catch {
    try {
      return (await cached(`prayer:calc:${date}`, TTL, () => loadAladhan(date))).times;
    } catch {
      return null;
    }
  }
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
      sourceLabel: TIMETABLE_LABEL,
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
