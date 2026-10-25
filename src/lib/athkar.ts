"use client";

// Helpers for the Athkar tab. Safe to use in the browser.
// - The text comes from src/data/athkar.json, made once from Hisn al-Muslim by scripts/build-athkar.mjs
//   (Pulse never contacts hisnmuslim.com while it runs).
// - Which list it is now: morning from Fajr until Asr, evening from Asr until the next Fajr, using London's
//   prayer times. Until those have loaded (or if they can't be), morning is before 15:00 London time and
//   evening after.
// - The tap counter's progress is kept in this browser, separately for each list and each day.
//   An evening that runs past midnight still counts as that evening (until Fajr), so it isn't wiped at 00:00.

import { useCallback, useEffect, useState } from "react";
import raw from "@/data/athkar.json";
import type { PrayerResponse } from "./types";
import { usePrayerTimes } from "./usePrayerTimes";

export type AthkarList = "morning" | "evening";

export interface Dhikr {
  id: number;
  /** The book's Arabic, exactly as given (see scripts/build-athkar.mjs). */
  text: string;
  /** How many times to say it. */
  repeat: number;
  /** True for the evening items whose wording the book's evening note changes. */
  adapted?: boolean;
}

export interface DuaChapter {
  chapter: number;
  title: string;
  items: Dhikr[];
}

export interface AthkarData {
  source: { book: string; author: string; attribution: string; url: string; api: string; built: string };
  morning: { title: string; chapter: number; items: Dhikr[] };
  evening: { title: string; chapter: number; items: Dhikr[] };
  duas: DuaChapter[];
}

export const ATHKAR = raw as AthkarData;

export const LIST_LABEL: Record<AthkarList, { ar: string; en: string }> = {
  morning: { ar: ATHKAR.morning.title, en: "Morning" },
  evening: { ar: ATHKAR.evening.title, en: "Evening" },
};

// ---------- laying the text out for reading ----------
// Display only: no word of the book is changed or dropped. The book's (( )) quote marks are left out of the
// display, Quran passages (in ﴿ ﴾) get their own block with one verse per line (the book marks verse ends
// with *), and the book's closing instruction, e.g. "(ثلاثَ مرَّاتٍ إذا أصبحَ)", goes on its own small line.

export type DhikrBlock = { kind: "text"; text: string } | { kind: "quran"; verses: string[] };

export interface DhikrLayout {
  blocks: DhikrBlock[];
  /** The book's instruction after the words, without its brackets, e.g. "ثلاثَ مرَّاتٍ إذا أصبحَ". */
  note?: string;
}

/** Spaces and stray full stops or commas left at the edges of a piece once the brackets are taken out. */
function trimPiece(s: string): string {
  return s.replace(/^[\s.،,؛]+|[\s.،,؛]+$/g, "").replace(/\s+/g, " ");
}

export function layoutDhikr(raw: string): DhikrLayout {
  let main = raw.trim();
  let note: string | undefined;

  // Some items are wrapped in single brackets: "( الْحَمْدُ للَّهِ ... )".
  if (main.startsWith("(") && !main.startsWith("((")) {
    const m = main.match(/^\(\s*([\s\S]*?)\s*\)\s*\.?$/);
    if (m && !m[1].includes("(") && !m[1].includes(")")) main = m[1];
  }

  // The instruction after the last closing mark: "(ثلاثَ مرَّاتٍ)", "بَعْدَ كُلِّ صَلاَةٍ"...
  const closeQuote = main.lastIndexOf("))");
  const closeQuran = main.lastIndexOf("﴾");
  const end = Math.max(closeQuote >= 0 ? closeQuote + 2 : -1, closeQuran >= 0 ? closeQuran + 1 : -1);
  if (end > 0) {
    const after = trimPiece(main.slice(end).replace(/[()]/g, " "));
    if (after) {
      note = after;
      main = main.slice(0, end);
    }
  }

  // Split into (( )) pieces, ﴿ ﴾ passages and the text between them, in order.
  const blocks: DhikrBlock[] = [];
  const pushText = (s: string) => {
    const t = trimPiece(s);
    if (t) blocks.push({ kind: "text", text: t });
  };
  const re = /\(\(([\s\S]*?)\)\)|﴿([^﴾]*)﴾/g;
  let last = 0;
  for (let m = re.exec(main); m; m = re.exec(main)) {
    pushText(main.slice(last, m.index));
    if (m[1] !== undefined) pushText(m[1]);
    else blocks.push({ kind: "quran", verses: m[2].split("*").map((v) => v.trim()).filter(Boolean) });
    last = re.lastIndex;
  }
  pushText(main.slice(last));
  return { blocks, note };
}

/** Well-known names, shown as a small label on a few long items. */
const KNOWN_NAMES: Record<number, string> = {
  75: "آية الكرسي",
  76: "سورة الإخلاص والمعوذتان",
  79: "سيد الاستغفار",
};

export function knownName(item: Dhikr): string | undefined {
  return KNOWN_NAMES[item.id];
}

// ---------- Arabic numbers and counts ----------

const DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** 12 -> "١٢" */
export function arabicDigits(n: number): string {
  return String(n).replace(/\d/g, (d) => DIGITS[Number(d)]);
}

/** The count badge: "مرة واحدة", "٣ مرات", "١٠ مرات", "١٠٠ مرة" (3 to 10 take مرات, 11 and up take مرة). */
export function timesLabel(n: number): string {
  if (n === 1) return "مرة واحدة";
  if (n === 2) return "مرتان";
  if (n <= 10) return `${arabicDigits(n)} مرات`;
  return `${arabicDigits(n)} مرة`;
}

// ---------- morning or evening ----------

const FALLBACK_HOUR = 15;

const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" });

/** The London date, "YYYY-MM-DD". */
export function londonDate(ms: number): string {
  return dateFmt.format(ms);
}

function londonHour(ms: number): number {
  return Number(hourFmt.format(ms));
}

function dayBefore(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export interface AthkarTime {
  /** The list for right now. */
  list: AthkarList;
  /** "prayer" when it comes from today's prayer times, "clock" when it's the 15:00 fallback. */
  basis: "prayer" | "clock";
  /** When the current list ends, as "HH:MM" London time, and the prayer that ends it. */
  until?: { name: string; time: string };
  /** Today's Fajr and Asr, when the prayer times are loaded. */
  fajrAt?: number;
}

/** Morning from Fajr until Asr, evening from Asr until the next Fajr; or before / after 15:00 without prayer times. */
export function athkarTime(now: number, prayer: PrayerResponse | null): AthkarTime {
  const today = londonDate(now);
  if (prayer && prayer.date === today) {
    const fajr = prayer.times.find((t) => t.key === "fajr");
    const asr = prayer.times.find((t) => t.key === "asr");
    if (fajr && asr) {
      const fajrAt = Date.parse(fajr.at);
      const asrAt = Date.parse(asr.at);
      if (now >= fajrAt && now < asrAt) return { list: "morning", basis: "prayer", until: { name: asr.name, time: asr.time }, fajrAt };
      const next = now < fajrAt ? fajr : prayer.tomorrowFajr;
      return { list: "evening", basis: "prayer", until: next ? { name: next.name, time: next.time } : undefined, fajrAt };
    }
  }
  return londonHour(now) < FALLBACK_HOUR
    ? { list: "morning", basis: "clock", until: { name: "", time: "15:00" } }
    : { list: "evening", basis: "clock" };
}

/**
 * Which day a list's progress belongs to. The evening between midnight and Fajr is still the evening before,
 * so progress made at 23:50 is still there at 00:10. Everything else is simply today's London date.
 */
export function progressDay(list: AthkarList, now: number, time: AthkarTime): string {
  const today = londonDate(now);
  return list === "evening" && time.fajrAt !== undefined && now < time.fajrAt ? dayBefore(today) : today;
}

// ---------- remembering a hand-picked list ----------

const PICK_KEY = "pulse.athkar.pick.v1";

/**
 * Switching by hand lasts until the automatic choice changes (at Fajr or Asr), then it's automatic again.
 * `period` names the automatic choice it overrode, e.g. "evening:2026-10-25".
 */
export function readPick(period: string): AthkarList | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(PICK_KEY) ?? "null") as { list?: AthkarList; period?: string } | null;
    return v?.period === period && (v.list === "morning" || v.list === "evening") ? v.list : null;
  } catch {
    return null;
  }
}

export function writePick(period: string, list: AthkarList | null): void {
  try {
    if (list) window.localStorage.setItem(PICK_KEY, JSON.stringify({ list, period }));
    else window.localStorage.removeItem(PICK_KEY);
  } catch {
    // storage blocked: the choice just won't survive a reload
  }
}

/**
 * Which list to show now, for both the Athkar tab and the overview card: the automatic choice, unless it was
 * switched by hand during this same morning or evening. `now` is the page's clock (0 before it starts).
 */
export function useAthkarNow(now: number) {
  const { data: prayer } = usePrayerTimes(now);
  const time = now ? athkarTime(now, prayer) : null;
  const period = time ? `${time.list}:${progressDay(time.list, now, time)}` : null;
  const [pick, setPick] = useState<{ period: string; list: AthkarList } | null>(null);

  useEffect(() => {
    if (!period) return;
    const list = readPick(period);
    setPick(list ? { period, list } : null);
  }, [period]);

  const manual = pick && pick.period === period ? pick.list : null;
  const list = manual ?? time?.list ?? null;
  const day = list && time ? progressDay(list, now, time) : null;

  const autoList = time?.list;
  const choose = useCallback(
    (next: AthkarList | null) => {
      if (!period || !autoList) return;
      // Picking the automatic choice (or "Back to automatic") forgets the hand-picked one.
      const keep = next && next !== autoList ? next : null;
      writePick(period, keep);
      setPick(keep ? { period, list: keep } : null);
    },
    [period, autoList],
  );

  return { time, list, day, manual: !!manual, choose };
}

// ---------- the tap counter's progress ----------

const PROGRESS_KEY = "pulse.athkar.progress.v1";

/** For each list: the day it's for, and how many times each item has been tapped that day. */
type Stored = Partial<Record<AthkarList, { day: string; taps: Record<string, number> }>>;

function readAll(): Stored {
  try {
    const v = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as Stored) : {};
  } catch {
    return {};
  }
}

function readTaps(list: AthkarList, day: string): Record<string, number> {
  const entry = readAll()[list];
  return entry && entry.day === day && entry.taps && typeof entry.taps === "object" ? entry.taps : {};
}

function writeTaps(list: AthkarList, day: string, taps: Record<string, number>): void {
  try {
    const all = readAll();
    all[list] = { day, taps };
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
  } catch {
    // storage blocked or full: counting still works, it just won't be remembered
  }
}

export function itemsOf(list: AthkarList): Dhikr[] {
  return ATHKAR[list].items;
}

/** How many of a list's items are finished, given the taps. */
export function finishedCount(items: Dhikr[], taps: Record<string, number>): number {
  return items.filter((it) => (taps[it.id] ?? 0) >= it.repeat).length;
}

/**
 * The taps for one list on one day, kept in this browser. `day` is null until the page knows the time
 * (so nothing is read during the server render). Other open tabs stay in step.
 */
export function useAthkarProgress(list: AthkarList | null, day: string | null) {
  const [state, setState] = useState<{ key: string; taps: Record<string, number> } | null>(null);
  const key = list && day ? `${list}|${day}` : null;

  useEffect(() => {
    if (!list || !day) return;
    const load = () => setState({ key: `${list}|${day}`, taps: readTaps(list, day) });
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === PROGRESS_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [list, day]);

  const taps = state && state.key === key ? state.taps : null;

  const tap = useCallback(
    (item: Dhikr) => {
      if (!list || !day) return;
      setState((s) => {
        const current = s && s.key === `${list}|${day}` ? s.taps : readTaps(list, day);
        const done = current[item.id] ?? 0;
        if (done >= item.repeat) return s;
        const next = { ...current, [item.id]: done + 1 };
        writeTaps(list, day, next);
        return { key: `${list}|${day}`, taps: next };
      });
    },
    [list, day],
  );

  const reset = useCallback(() => {
    if (!list || !day) return;
    writeTaps(list, day, {});
    setState({ key: `${list}|${day}`, taps: {} });
  }, [list, day]);

  return { taps, tap, reset };
}
