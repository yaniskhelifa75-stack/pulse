// When each alarm is next due: the prayer alerts (from the London Unified timetable, on time or a few minutes before)
// and your own alarms (a time, a name, and the days it repeats). Pure and safe in the browser: the server uses it to
// know when to wake the phone (src/lib/alarms/engine.ts), and the alarms sheet uses it to say what's next.
// Everything is worked out on London's calendar and clock, so GMT/BST changes are handled by the timetable helpers.

import { PRAYERS, addDays, londonDate, londonInstant, type DayTimes } from "../prayerTable";
import type { AlarmPrayer, AlarmSettings, LeadMin, OwnAlarm } from "../types";

/** The five prayers an alert can follow, in the day's order, with their names (sunrise is left out). */
export const ALARM_PRAYERS = PRAYERS.filter(([key]) => key !== "sunrise") as [AlarmPrayer, string][];

export const LEADS: LeadMin[] = [0, 5, 10, 15, 30];
export const MAX_ALARMS = 20;
export const MAX_LABEL = 40;

/** Looking this many days ahead covers a weekly alarm, plus a day to spare. */
export const HORIZON_DAYS = 8;

/** A day's prayer times ("HH:MM"), or null when they aren't known for that day. */
export type DayTimesLookup = (date: string) => DayTimes | null;

export interface Occurrence {
  /** The exact moment it rings, in milliseconds (always on a whole minute). */
  at: number;
  /** Different for every alarm and every time it rings; the notification uses it so a repeat can't show twice. */
  key: string;
  kind: "prayer" | "alarm";
  title: string;
  body: string;
  /** Where tapping the notification takes you. */
  url: string;
  prayer?: AlarmPrayer;
  alarmId?: string;
}

export const DEFAULT_SETTINGS: AlarmSettings = {
  version: 0,
  prayers: { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false },
  leadMin: 0,
  alarms: [],
};

/** Day of the week (0 = Sunday) of a London date like "2026-11-10". */
export function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** "07:30" as London shows it at that moment. */
export function londonClock(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
}

/**
 * The moment a London clock time happens on a London date. On the night the clocks go forward (last Sunday of March),
 * 01:00-01:59 doesn't exist: an alarm set then rings an hour later on the clock (01:30 rings at 02:30 BST), the
 * moment the clocks skip past it. When they go back in October, 01:00-01:59 happens twice: it rings once, the second time.
 */
export function clockInstant(date: string, hhmm: string): number {
  const at = Date.parse(londonInstant(date, hhmm));
  return londonClock(at) === hhmm ? at : at + 3_600_000;
}

/** "Fajr · 05:42" / "Time for Fajr", or with a lead "Fajr in 10 min" / "Fajr is at 05:42". */
export function prayerWords(name: string, time: string, leadMin: number): { title: string; body: string } {
  return leadMin > 0
    ? { title: `${name} in ${leadMin} min`, body: `${name} is at ${time}` }
    : { title: `${name} · ${time}`, body: `Time for ${name}` };
}

export function alarmWords(alarm: Pick<OwnAlarm, "label" | "time">): { title: string; body: string } {
  return { title: alarm.label.trim() || "Alarm", body: `${alarm.time} · Pulse alarm` };
}

/**
 * Every alarm due from `fromMs` (included) over the next `horizonDays`, soonest first. A once-only alarm counts just its
 * next time. Days whose prayer times aren't known are skipped for the prayer alerts (the server fills those in first).
 */
export function occurrences(settings: AlarmSettings, fromMs: number, dayTimes: DayTimesLookup, horizonDays = HORIZON_DAYS): Occurrence[] {
  const out: Occurrence[] = [];
  const today = londonDate(fromMs);
  const lead = settings.leadMin * 60_000;
  const onceDone = new Set<string>();

  for (let d = 0; d <= horizonDays; d++) {
    const date = addDays(today, d);

    const times = ALARM_PRAYERS.some(([p]) => settings.prayers[p]) ? dayTimes(date) : null;
    if (times) {
      for (const [prayer, name] of ALARM_PRAYERS) {
        if (!settings.prayers[prayer]) continue;
        const at = clockInstant(date, times[prayer]) - lead;
        if (at < fromMs) continue;
        out.push({ at, key: `prayer-${prayer}-${at}`, kind: "prayer", prayer, url: "/#athkar", ...prayerWords(name, times[prayer], settings.leadMin) });
      }
    }

    const day = weekday(date);
    for (const alarm of settings.alarms) {
      if (!alarm.enabled) continue;
      const once = alarm.days.length === 0;
      if (once ? onceDone.has(alarm.id) : !alarm.days.includes(day)) continue;
      const at = clockInstant(date, alarm.time);
      if (at < fromMs) continue;
      if (once) onceDone.add(alarm.id);
      out.push({ at, key: `alarm-${alarm.id}-${at}`, kind: "alarm", alarmId: alarm.id, url: "/", ...alarmWords(alarm) });
    }
  }

  return out.sort((a, b) => a.at - b.at || (a.kind === b.kind ? a.key.localeCompare(b.key) : a.kind === "prayer" ? -1 : 1));
}

/** The alarms due at exactly that moment (several can share a minute: they all ring). */
export function dueAt(settings: AlarmSettings, atMs: number, dayTimes: DayTimesLookup): Occurrence[] {
  return occurrences(settings, atMs, dayTimes, 1).filter((o) => o.at === atMs);
}

/** The next moment anything is due from `fromMs` (included), and everything due then. */
export function nextDue(settings: AlarmSettings, fromMs: number, dayTimes: DayTimesLookup): { at: number; items: Occurrence[] } | null {
  const all = occurrences(settings, fromMs, dayTimes);
  if (!all.length) return null;
  const at = all[0].at;
  return { at, items: all.filter((o) => o.at === at) };
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Once", "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri". */
export function repeatWords(days: number[]): string {
  const set = new Set(days);
  if (!set.size) return "Once";
  if (set.size === 7) return "Every day";
  const week = [1, 2, 3, 4, 5];
  if (set.size === 5 && week.every((d) => set.has(d))) return "Weekdays";
  if (set.size === 2 && set.has(0) && set.has(6)) return "Weekends";
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => set.has(d)).map((d) => DAY_SHORT[d]).join(", ");
}
