"use client";

// The Quran part of the Athkar tab: Surat al-Baqarah and Surat Al Imran, to read inside Pulse.
// - The text is the Tanzil Project's Uthmani (Mushaf) text, checked verse by verse against Quran.com's
//   (scripts/build-quran.mjs, src/data/quran.json), shown exactly as it is, in the Amiri Quran font.
// - It's loaded on its own (about 35 KB), when the Athkar tab is first shown, so the rest of Pulse doesn't wait for it.
//   The offline helper keeps it like the app's other files, so the surahs open with no internet afterwards.
// - Pulse remembers the verse you reached in each surah (in this browser), and opens there next time.
// - The text size can be made bigger or smaller (also remembered).

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { arabicDigits } from "@/lib/athkar";
import { CloseIcon } from "./Icons";
import { Sheet, useCloseAfterAnimation, useScrollLock } from "./Sheet";

interface QuranData {
  source: { name: string; url: string; license: string; checkedAgainst: string };
  basmala: string;
  surahs: { number: number; nameAr: string; nameEn: string; meaning: string; ayahs: string[] }[];
}

/** What the cards show before the text itself has loaded. */
const SURAHS = [
  { number: 2, nameAr: "سورة البقرة", nameEn: "Al-Baqarah", meaning: "The Cow", verses: 286 },
  { number: 3, nameAr: "سورة آل عمران", nameEn: "Al Imran", meaning: "The Family of Imran", verses: 200 },
] as const;

const ACCENT = { ["--accent" as string]: "var(--color-prayer)" } as CSSProperties;
const PLACE_KEY = "pulse.quran.place.v1";
const SIZE_KEY = "pulse.quran.size.v1";
const SIZES = [22, 26, 30, 35];
const DEFAULT_SIZE = 1;

let loading: Promise<QuranData> | null = null;
function loadQuran(): Promise<QuranData> {
  loading ??= import("@/data/quran.json").then((m) => m.default as unknown as QuranData);
  loading.catch(() => {
    loading = null; // offline before it was ever kept: try again next time
  });
  return loading;
}

function readPlaces(): Record<string, number> {
  try {
    const v = JSON.parse(window.localStorage.getItem(PLACE_KEY) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(v).filter(([, n]) => typeof n === "number" && n >= 1)) as Record<string, number>;
  } catch {
    return {};
  }
}

function savePlace(surah: number, ayah: number): void {
  try {
    window.localStorage.setItem(PLACE_KEY, JSON.stringify({ ...readPlaces(), [surah]: ayah }));
  } catch {
    // storage full or blocked: it just won't remember
  }
}

/** Where a verse starts on screen: the top of its first line (a verse can run over many lines). */
function startTop(el: HTMLElement): number {
  return el.getClientRects()[0]?.top ?? el.getBoundingClientRect().top;
}

function readSize(): number {
  try {
    const n = Number(window.localStorage.getItem(SIZE_KEY));
    return Number.isInteger(n) && n >= 0 && n < SIZES.length ? n : DEFAULT_SIZE;
  } catch {
    return DEFAULT_SIZE;
  }
}

// ---------- the section in the Athkar tab ----------

export function QuranSection() {
  const [places, setPlaces] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<{ surah: number; closing: boolean } | null>(null);
  const originRef = useRef<HTMLElement | null>(null);

  // Read where you stopped, and fetch the text quietly so it's kept for reading offline.
  useEffect(() => {
    setPlaces(readPlaces());
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000));
    idle(() => void loadQuran().catch(() => {}));
  }, []);

  const close = useCallback(() => setOpen((s) => (s && !s.closing ? { ...s, closing: true } : s)), []);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useCloseAfterAnimation(!!open?.closing, reducedMotion, () => {
    setOpen(null);
    setPlaces(readPlaces());
    if (originRef.current?.isConnected) originRef.current.focus();
  });
  useScrollLock(!!open);

  return (
    <section data-zone="quran" className="mt-14" aria-labelledby="quran-heading" style={ACCENT}>
      <div className="mb-5">
        <h2 id="quran-heading" className="flex flex-wrap items-baseline gap-x-3 font-display text-[22px] font-semibold tracking-tight sm:text-[26px]">
          <span className="neon-dot size-2.5 self-center" aria-hidden />
          Quran
          <span lang="ar" className="font-arabic text-[24px] font-normal text-[var(--accent)]">
            القرآن
          </span>
        </h2>
        <p className="mt-2 text-[14px] text-muted">Tap a surah to read it. Pulse opens it where you stopped last time.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {SURAHS.map((s) => {
          const place = places[s.number];
          return (
            <button
              key={s.number}
              type="button"
              className="quran-card"
              onClick={(e) => {
                originRef.current = e.currentTarget;
                setOpen({ surah: s.number, closing: false });
              }}
            >
              <span className="min-w-0 flex-1">
                <span lang="ar" dir="rtl" className="block font-arabic text-[24px] leading-snug text-ink">
                  {s.nameAr}
                </span>
                <span className="mt-0.5 block text-[13px] text-muted">
                  {s.nameEn} · {s.meaning} · {s.verses} verses
                </span>
              </span>
              <span className="shrink-0 text-[13px] font-medium text-[var(--accent)]">
                {place && place > 1 ? `Continue · verse ${place}` : "Read"}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[12px] text-faint">
        Quran text:{" "}
        <a href="https://tanzil.net" target="_blank" rel="noreferrer" className="underline decoration-line-2 underline-offset-2 hover:text-muted">
          Tanzil Project
        </a>{" "}
        (Uthmani), checked verse by verse against Quran.com.
      </p>
      {open ? <QuranReader surah={open.surah} closing={open.closing} onClose={close} /> : null}
    </section>
  );
}

// ---------- the reading panel ----------

function QuranReader({ surah, closing, onClose }: { surah: number; closing: boolean; onClose: () => void }) {
  const titleId = useId();
  const meta = SURAHS.find((s) => s.number === surah)!;
  const [data, setData] = useState<QuranData | null>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [current, setCurrent] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const ayahRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const restored = useRef(false);

  useEffect(() => {
    setSize(readSize());
    let live = true;
    loadQuran()
      .then((d) => live && setData(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const text = data?.surahs.find((s) => s.number === surah);

  /**
   * The verse you're reading: the first verse that starts on the line at the top of the panel (or, in the middle of a
   * long verse, the one that line belongs to). Opening at a verse puts its first line at the top, so reading it back
   * gives the same verse: the place doesn't creep back or forward each time.
   */
  const topVerse = useCallback((): number => {
    const box = scrollRef.current;
    const els = ayahRefs.current;
    if (!box || !els.length || !els[0]) return 1;
    const limit = box.getBoundingClientRect().top + 18;
    let lo = 0;
    let hi = els.length - 1;
    let found = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const el = els[mid];
      if (el && startTop(el) <= limit) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    const line = startTop(els[found]!);
    while (found > 0 && els[found - 1] && Math.abs(startTop(els[found - 1]!) - line) < 4) found--;
    return found + 1;
  }, []);

  /** Puts a verse's first line at the top of the panel. */
  const showVerse = useCallback((n: number) => {
    const box = scrollRef.current;
    const el = ayahRefs.current[n - 1];
    if (box && el) box.scrollTop += startTop(el) - box.getBoundingClientRect().top - 12;
  }, []);

  // Open where you stopped last time.
  useEffect(() => {
    if (!text || restored.current) return;
    restored.current = true;
    const place = readPlaces()[surah];
    if (place && place > 1) showVerse(place);
    setCurrent(place && place > 1 ? place : 1);
  }, [text, surah, showVerse]);

  // Keep track of the verse you're on while you scroll (and remember it, a moment after you stop).
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || !text) return;
    let frame = 0;
    let timer = 0;
    let last = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const v = topVerse();
        last = v;
        setCurrent(v);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => savePlace(surah, v), 400);
      });
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      box.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      // Closed straight after scrolling: keep the last verse seen (the page is already gone, so it can't be read now).
      if (last) savePlace(surah, last);
    };
  }, [text, surah, topVerse]);

  const resize = (by: number) => {
    const v = topVerse();
    const next = Math.min(SIZES.length - 1, Math.max(0, size + by));
    setSize(next);
    try {
      window.localStorage.setItem(SIZE_KEY, String(next));
    } catch {
      // fine
    }
    // Keep the same verse at the top after the text grows or shrinks.
    requestAnimationFrame(() => {
      if (v > 1) showVerse(v);
    });
  };

  return (
    <Sheet closing={closing} onClose={onClose} labelledBy={titleId} style={ACCENT} wide>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="flex items-baseline gap-2 truncate">
            <span lang="ar" dir="rtl" className="font-arabic text-[20px] text-ink">
              {meta.nameAr}
            </span>
            <span className="truncate text-[13px] text-muted">{meta.nameEn}</span>
          </h2>
          <p className="text-[12px] tabular-nums text-faint" aria-live="off">
            Verse {current} of {meta.verses}
          </p>
        </div>
        <div role="group" aria-label="Text size" className="flex shrink-0 gap-1.5">
          <button type="button" className="icon-btn size-9 text-[13px] font-semibold" onClick={() => resize(-1)} disabled={size === 0} aria-label="Smaller text">
            A−
          </button>
          <button type="button" className="icon-btn size-9 text-[15px] font-semibold" onClick={() => resize(1)} disabled={size === SIZES.length - 1} aria-label="Bigger text">
            A+
          </button>
        </div>
        <button type="button" className="icon-btn size-9" onClick={onClose} aria-label="Close (Esc)" title="Close (Esc)">
          <CloseIcon />
        </button>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] pt-6 sm:px-8">
        {text && data ? (
          <div lang="ar" dir="rtl" className="quran-text" style={{ fontSize: SIZES[size] }}>
            <p className="quran-basmala">{data.basmala}</p>
            <p>
              {text.ayahs.map((ayah, i) => (
                <span key={i}>
                  <span ref={(el) => void (ayahRefs.current[i] = el)}>{ayah}</span>
                  <span className="quran-mark" aria-label={`verse ${i + 1}`}>
                    ﴿{arabicDigits(i + 1)}﴾
                  </span>{" "}
                </span>
              ))}
            </p>
            <p className="mt-8 text-center font-sans text-[12.5px] text-faint" dir="ltr">
              End of {meta.nameEn} · {meta.verses} verses
            </p>
          </div>
        ) : failed ? (
          <p className="text-[14px] text-muted">The surah couldn&apos;t be loaded. It needs the internet the very first time; try again once you&apos;re online.</p>
        ) : (
          <p className="text-[14px] text-muted" role="status">
            Opening the surah…
          </p>
        )}
      </div>
    </Sheet>
  );
}
