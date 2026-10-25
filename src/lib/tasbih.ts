"use client";

// The tasbih counter's state, shared by the Athkar tab and the overview card, and kept in this browser.
// - One running count per phrase (سبحان الله, الحمد لله...), the phrase you're on, a target (33, 99, 100 or none)
//   and today's total across all phrases (London date; it starts again at midnight).
// - Every counter on the page, and in other open tabs, stays in step (useSyncExternalStore + the storage event).

import { useCallback, useSyncExternalStore } from "react";

export const TASBIH_PHRASES = [
  { id: "subhan", ar: "سُبْحَانَ اللَّهِ", en: "SubhanAllah" },
  { id: "hamd", ar: "الْحَمْدُ لِلَّهِ", en: "Alhamdulillah" },
  { id: "akbar", ar: "اللَّهُ أَكْبَرُ", en: "Allahu Akbar" },
  { id: "istighfar", ar: "أَسْتَغْفِرُ اللَّهَ", en: "Astaghfirullah" },
  { id: "tahlil", ar: "لَا إِلَهَ إِلَّا اللَّهُ", en: "La ilaha illallah" },
  { id: "bihamdih", ar: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", en: "SubhanAllahi wa bihamdihi" },
  { id: "salawat", ar: "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ", en: "Salawat on the Prophet" },
] as const;

export type TasbihPhrase = (typeof TASBIH_PHRASES)[number];

/** 0 means no target: it just keeps counting. */
export const TASBIH_TARGETS = [33, 99, 100, 0] as const;

interface Stored {
  phrase: string;
  target: number;
  counts: Record<string, number>;
  /** London date of `today`. */
  day: string;
  today: number;
}

const KEY = "pulse.tasbih.v1";
const DEFAULT: Stored = { phrase: "subhan", target: 33, counts: {}, day: "", today: 0 };

const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });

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
        day: typeof v.day === "string" ? v.day : "",
        today: typeof v.today === "number" ? v.today : 0,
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

export function useTasbih() {
  const state = useSyncExternalStore(subscribe, read, () => DEFAULT);
  const phrase = TASBIH_PHRASES.find((p) => p.id === state.phrase) ?? TASBIH_PHRASES[0];
  const count = state.counts[phrase.id] ?? 0;
  const today = state.day === dateFmt.format(Date.now()) ? state.today : 0;

  const add = useCallback(() => {
    const s = read();
    const day = dateFmt.format(Date.now());
    write({
      ...s,
      counts: { ...s.counts, [s.phrase]: (s.counts[s.phrase] ?? 0) + 1 },
      day,
      today: (s.day === day ? s.today : 0) + 1,
    });
  }, []);
  const reset = useCallback(() => {
    const s = read();
    write({ ...s, counts: { ...s.counts, [s.phrase]: 0 } });
  }, []);
  const choosePhrase = useCallback((id: string) => write({ ...read(), phrase: id }), []);
  const chooseTarget = useCallback((n: number) => write({ ...read(), target: n }), []);

  return { phrase, target: state.target, count, today, add, reset, choosePhrase, chooseTarget };
}
