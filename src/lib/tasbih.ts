"use client";

// The tasbih counter's state, shared by the Athkar tab and the overview card, and kept in this browser.
// - One count per phrase (سبحان الله, الحمد لله...), the phrase you're on, a target (33, 99, 100 or none)
//   and the total since Fajr across all phrases.
// - Every count goes back to 0 at Fajr each day (London time, from the prayer timetable). The last Fajr time seen is
//   kept, so this still works before the timetable has loaded; with no Fajr time known yet, nothing is cleared.
// - Every counter on the page, and in other open tabs, stays in step (useSyncExternalStore + the storage event).

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { PrayerResponse } from "./types";
import { usePrayerTimes } from "./usePrayerTimes";

/** `pace`: how often it counts while the button is held, in ms: quick on purpose, longer for the longer phrases. */
export const TASBIH_PHRASES = [
  { id: "subhan", ar: "سُبْحَانَ اللَّهِ", en: "SubhanAllah", pace: 500 },
  { id: "hamd", ar: "الْحَمْدُ لِلَّهِ", en: "Alhamdulillah", pace: 500 },
  { id: "akbar", ar: "اللَّهُ أَكْبَرُ", en: "Allahu Akbar", pace: 500 },
  { id: "istighfar", ar: "أَسْتَغْفِرُ اللَّهَ", en: "Astaghfirullah", pace: 600 },
  { id: "tahlil", ar: "لَا إِلَهَ إِلَّا اللَّهُ", en: "La ilaha illallah", pace: 750 },
  { id: "bihamdih", ar: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", en: "SubhanAllahi wa bihamdihi", pace: 800 },
  { id: "salawat", ar: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", en: "Salawat on the Prophet", pace: 1000 },
  { id: "hasbi", ar: "حَسْبِيَ اللَّهُ وَنِعْمَ الْوَكِيلُ", en: "Hasbiyallahu wa ni'mal wakil", pace: 1100 },
  // The two duas below are Quran verses, worded exactly as the Quran (Quran.com's plain-script text): Musa's dua,
  // Al-Qasas 28:24, and Yunus's dua, Al-Anbiya 21:87 (its "لَّا" after "أَن" is read "لَا" when said on its own).
  { id: "musa", ar: "رَبِّ إِنِّي لِمَا أَنزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ", en: "Dua of Musa (Al-Qasas 28:24)", pace: 2000 },
  { id: "yunus", ar: "لَا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ", en: "Dua of Yunus (Al-Anbiya 21:87)", pace: 2300 },
] as const;

export type TasbihPhrase = (typeof TASBIH_PHRASES)[number];

/** 0 means no target: it just keeps counting. */
export const TASBIH_TARGETS = [33, 99, 100, 0] as const;

interface Stored {
  phrase: string;
  target: number;
  counts: Record<string, number>;
  /** The London date of the Fajr the counts started from ("YYYY-MM-DD"). */
  period?: string;
  /** Total presses since that Fajr. */
  today: number;
  /** The last Fajr time seen ("HH:MM", London). */
  fajr?: string;
  /** Before the Fajr reset: the London date of `today`. Only read once, to carry today's counts over. */
  day?: string;
}

const KEY = "pulse.tasbih.v1";
const DEFAULT: Stored = { phrase: "subhan", target: 33, counts: {}, today: 0 };
const HHMM = /^\d{2}:\d{2}$/;

const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const clockFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Which day's counting `ms` falls in: from that day's Fajr until the next one. Null when no Fajr time is known. */
export function periodAt(ms: number, fajr: string | undefined): string | null {
  if (!fajr || !HHMM.test(fajr)) return null;
  return clockFmt.format(ms) >= fajr ? dateFmt.format(ms) : dateFmt.format(ms - 86_400_000);
}

/** Today's Fajr ("HH:MM") and the next one still to come, from the prayer timetable if it's for today. */
function fajrFrom(data: PrayerResponse | null, now: number): { today?: string; next?: string } {
  if (!data || !now) return {};
  const day = dateFmt.format(now);
  const fajr = data.times.find((t) => t.key === "fajr");
  if (data.date === day && fajr) return { today: fajr.time, next: now < Date.parse(fajr.at) ? fajr.time : data.tomorrowFajr?.time };
  // Just after midnight, before today's timetable has loaded: yesterday's "tomorrow" is today.
  if (data.tomorrowFajr && dateFmt.format(Date.parse(data.tomorrowFajr.at)) === day) {
    const t = data.tomorrowFajr;
    return { today: t.time, next: now < Date.parse(t.at) ? t.time : undefined };
  }
  return {};
}

let cache: Stored | null = null;
const listeners = new Set<() => void>();

function read(): Stored {
  if (cache) return cache;
  let next = DEFAULT;
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Stored> | null;
    if (v && typeof v === "object") {
      next = {
        phrase: TASBIH_PHRASES.some((p) => p.id === v.phrase) ? (v.phrase as string) : DEFAULT.phrase,
        target: TASBIH_TARGETS.includes(v.target as (typeof TASBIH_TARGETS)[number]) ? (v.target as number) : DEFAULT.target,
        counts: v.counts && typeof v.counts === "object" ? v.counts : {},
        period: typeof v.period === "string" ? v.period : undefined,
        today: typeof v.today === "number" ? v.today : 0,
        fajr: typeof v.fajr === "string" && HHMM.test(v.fajr) ? v.fajr : undefined,
        day: typeof v.day === "string" ? v.day : undefined,
      };
    }
  } catch {
    // storage blocked or broken: start fresh
  }
  cache = next;
  return next;
}

function write(next: Stored): void {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked or full: counting still works, it just won't be remembered
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Whether the stored counts belong to `period` (counts saved before the Fajr reset existed: if they're from today). */
function isCurrent(s: Stored, period: string | null, now: number): boolean {
  if (!period) return true; // no Fajr time known yet: never clear anything
  if (s.period) return s.period === period;
  return s.day === dateFmt.format(now);
}

/** The minute clock the counters use to notice Fajr arriving while the page is open. 0 before the page is on screen. */
function useMinuteClock(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return now;
}

export function useTasbih() {
  const state = useSyncExternalStore(subscribe, read, () => DEFAULT);
  const now = useMinuteClock();
  const { data } = usePrayerTimes(now);
  const fajr = fajrFrom(data, now);

  // Remember today's Fajr time for next time (and for before the timetable loads).
  useEffect(() => {
    if (fajr.today && fajr.today !== read().fajr) write({ ...read(), fajr: fajr.today });
  }, [fajr.today]);

  const period = now ? periodAt(now, fajr.today ?? state.fajr) : null;
  const current = isCurrent(state, period, now);
  const phrase = TASBIH_PHRASES.find((p) => p.id === state.phrase) ?? TASBIH_PHRASES[0];
  const count = current ? (state.counts[phrase.id] ?? 0) : 0;
  const sinceFajr = current ? state.today : 0;

  const add = useCallback(() => {
    const s = read();
    const t = Date.now();
    const p = periodAt(t, s.fajr);
    const fresh = !isCurrent(s, p, t);
    const counts = fresh ? {} : s.counts;
    write({
      ...s,
      counts: { ...counts, [s.phrase]: (counts[s.phrase] ?? 0) + 1 },
      period: p ?? s.period,
      today: (fresh ? 0 : s.today) + 1,
      // No Fajr time known yet (the very first presses): date them, so they aren't cleared once it is.
      day: p || s.period ? undefined : dateFmt.format(t),
    });
  }, []);
  const reset = useCallback(() => {
    const s = read();
    write({ ...s, counts: { ...s.counts, [s.phrase]: 0 } });
  }, []);
  const choosePhrase = useCallback((id: string) => write({ ...read(), phrase: id }), []);
  const chooseTarget = useCallback((n: number) => write({ ...read(), target: n }), []);

  /** When the counts next go back to 0 ("HH:MM"), if known. */
  const resetsAt = fajr.next ?? state.fajr;
  return { phrase, target: state.target, count, sinceFajr, resetsAt, add, reset, choosePhrase, chooseTarget };
}
