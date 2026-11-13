"use client";

// The Quran part of the Athkar tab: Surat al-Baqarah and Surat Al Imran, read like a book inside Pulse.
// - The text is the Tanzil Project's Uthmani (Mushaf) text, checked verse by verse against Quran.com's
//   (scripts/build-quran.mjs, src/data/quran.json), shown exactly as it is, in the Amiri Quran font.
// - Pages: the surah is laid out in pages that exactly fit the screen at the chosen text size, and you turn them like
//   an Arabic book: swipe (the next page comes in from the left), tap the left or right edge of the page, or use the
//   buttons or the arrow keys. Like a printed Mushaf, a verse can carry on to the next page.
// - It's loaded on its own (about 35 KB), when the Athkar tab is first shown, so the rest of Pulse doesn't wait for it.
//   The offline helper keeps it like the app's other files, so the surahs open with no internet afterwards.
// - Pulse remembers the exact place you reached in each surah (in this browser) and opens there next time, also after
//   the text size or the screen changes. The text size is remembered too.

import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { arabicDigits } from "@/lib/athkar";
import { ArrowRightIcon, CloseIcon } from "./Icons";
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
const SIZES = [20, 24, 28, 33];
const DEFAULT_SIZE = 1;
/** Space around the text on each page (the bottom holds the page number). Also used to work out the text's room. */
const PAD = { x: 22, top: 16, bottom: 44 };

/** A place in a surah: the verse, and the word in it (0 = its start). */
interface Place {
  ayah: number;
  word: number;
}

/** Words `from` to `to` (not included) of one verse; `end` when its last word is there (then its number follows). */
interface Segment {
  ayah: number;
  from: number;
  to: number;
  end: boolean;
}

interface Page {
  segments: Segment[];
  /** The first page starts with the surah's name and the Basmala. */
  opening: boolean;
}

let loading: Promise<QuranData> | null = null;
function loadQuran(): Promise<QuranData> {
  loading ??= import("@/data/quran.json").then((m) => m.default as unknown as QuranData);
  loading.catch(() => {
    loading = null; // offline before it was ever kept: try again next time
  });
  return loading;
}

function readPlaces(): Record<string, Place> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(PLACE_KEY) ?? "{}") as Record<string, unknown>;
    const out: Record<string, Place> = {};
    for (const [surah, v] of Object.entries(raw)) {
      // Older copies kept just the verse number.
      if (typeof v === "number" && v >= 1) out[surah] = { ayah: v, word: 0 };
      else if (v && typeof v === "object" && typeof (v as Place).ayah === "number") out[surah] = { ayah: (v as Place).ayah, word: Math.max(0, Number((v as Place).word) || 0) };
    }
    return out;
  } catch {
    return {};
  }
}

function savePlace(surah: number, place: Place): void {
  try {
    window.localStorage.setItem(PLACE_KEY, JSON.stringify({ ...readPlaces(), [surah]: place }));
  } catch {
    // storage full or blocked: it just won't remember
  }
}

function readSize(): number {
  try {
    const n = Number(window.localStorage.getItem(SIZE_KEY));
    return Number.isInteger(n) && n >= 0 && n < SIZES.length ? n : DEFAULT_SIZE;
  } catch {
    return DEFAULT_SIZE;
  }
}

function before(a: Place, b: Place): boolean {
  return a.ayah < b.ayah || (a.ayah === b.ayah && a.word < b.word);
}

/** The page holding a place: the last page that starts at or before it. */
function pageOf(pages: Page[], place: Place): number {
  let found = 0;
  pages.forEach((p, i) => {
    const s = p.segments[0];
    if (s && !before(place, { ayah: s.ayah, word: s.from })) found = i;
  });
  return found;
}

function startOf(page: Page | undefined): Place {
  const s = page?.segments[0];
  return s ? { ayah: s.ayah, word: s.from } : { ayah: 1, word: 0 };
}

// ---------- laying the surah out in pages ----------

/**
 * Fills pages of the given text height, verse by verse, in the hidden measuring box (which has the pages' width, font
 * and size). A verse that doesn't fit whole goes on as far as whole words fit, and carries on on the next page.
 */
function paginate(words: string[][], box: HTMLDivElement, opening: HTMLElement | null, height: number): Page[] {
  const pages: Page[] = [];
  let segments: Segment[] = [];
  let first = true;
  let para: HTMLParagraphElement = document.createElement("p");

  const freshPage = () => {
    box.textContent = "";
    if (first && opening) box.appendChild(opening.cloneNode(true));
    para = document.createElement("p");
    box.appendChild(para);
  };
  const fits = () => box.offsetHeight <= height;
  /** Adds a piece of a verse exactly the way the page shows it, and returns what to take away again. */
  const add = (ayah: number, from: number, to: number, end: boolean): Node[] => {
    const nodes: Node[] = [document.createTextNode(words[ayah - 1].slice(from, to).join(" ") + (end ? " " : ""))];
    if (end) {
      const mark = document.createElement("span");
      mark.className = "quran-mark";
      mark.textContent = `﴿${arabicDigits(ayah)}﴾`;
      nodes.push(mark);
    }
    nodes.push(document.createTextNode(" "));
    nodes.forEach((n) => para.appendChild(n));
    return nodes;
  };
  const remove = (nodes: Node[]) => nodes.forEach((n) => para.removeChild(n));
  const turn = () => {
    pages.push({ segments, opening: first });
    segments = [];
    first = false;
    freshPage();
  };

  freshPage();
  for (let ayah = 1; ayah <= words.length; ayah++) {
    const n = words[ayah - 1].length;
    let from = 0;
    while (from < n) {
      const whole = add(ayah, from, n, true);
      if (fits()) {
        segments.push({ ayah, from, to: n, end: true });
        break;
      }
      remove(whole);
      // As many whole words as fit (keeping at least the last word for the next page, with the verse's number).
      let lo = 0;
      let hi = n - from - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        const part = add(ayah, from, from + mid, false);
        const ok = fits();
        remove(part);
        if (ok) lo = mid;
        else hi = mid - 1;
      }
      if (lo === 0 && segments.length === 0) lo = 1; // a page holds at least one word, however big the text
      if (lo > 0) {
        const end = from + lo === n;
        const part = add(ayah, from, from + lo, end);
        segments.push({ ayah, from, to: from + lo, end });
        remove(part);
        from += lo;
        if (end) break;
      }
      turn();
    }
  }
  if (segments.length) pages.push({ segments, opening: first });
  box.textContent = "";
  return pages;
}

// ---------- the section in the Athkar tab ----------

export function QuranSection() {
  const [places, setPlaces] = useState<Record<string, Place>>({});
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
        <p className="mt-2 text-[14px] text-muted">Tap a surah to read it like a book: swipe to turn the pages. Pulse opens it where you stopped.</p>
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
                {place && (place.ayah > 1 || place.word > 0) ? `Continue · verse ${place.ayah}` : "Read"}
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

// ---------- the book ----------

function Opening({ nameAr, basmala }: { nameAr: string; basmala: string }) {
  return (
    <div className="quran-opening">
      <p className="quran-opening__name">{nameAr}</p>
      <p className="quran-basmala">{basmala}</p>
    </div>
  );
}

function QuranReader({ surah, closing, onClose }: { surah: number; closing: boolean; onClose: () => void }) {
  const titleId = useId();
  const meta = SURAHS.find((s) => s.number === surah)!;
  const [data, setData] = useState<QuranData | null>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [index, setIndex] = useState(0);
  const bookRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const openingRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLElement | null)[]>([]);
  /**
   * The place you're reading: the saved place when it opens, then the top of each page you turn to. A new layout
   * (another text size, the phone turned) opens at the page holding it, so changing the size back and forth never
   * moves you on or back.
   */
  const readAt = useRef<Place | null>(null);
  /** The page Pulse itself just jumped to after a layout (its scroll isn't you turning a page). */
  const jumped = useRef(-1);
  /** Bumped to lay the pages out again: when a font finishes loading, or a page turned out not to fit. */
  const [relayout, setRelayout] = useState(0);
  const retries = useRef(0);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const text = data?.surahs.find((s) => s.number === surah);
  const words = useRef<string[][]>([]);

  useEffect(() => {
    setSize(readSize());
    readAt.current = readPlaces()[surah] ?? null;
    let live = true;
    loadQuran()
      .then((d) => live && setData(d))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [surah]);

  // A font that finishes loading after the pages were laid out changes how much fits: lay them out again.
  useEffect(() => {
    const fonts = document.fonts;
    let timer = 0;
    const onDone = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRelayout((n) => n + 1), 60);
    };
    fonts.addEventListener("loadingdone", onDone);
    return () => {
      fonts.removeEventListener("loadingdone", onDone);
      window.clearTimeout(timer);
    };
  }, []);

  // The room the text has on a page; read again when the panel changes size (turning the phone, resizing the window).
  useLayoutEffect(() => {
    const book = bookRef.current;
    if (!book) return;
    let timer = 0;
    const read = () => {
      const w = Math.floor(book.clientWidth - PAD.x * 2);
      const h = Math.floor(book.clientHeight - PAD.top - PAD.bottom);
      setRoom((r) => (r && Math.abs(r.w - w) < 2 && Math.abs(r.h - h) < 2 ? r : { w, h }));
    };
    read();
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 120);
    });
    ro.observe(book);
    return () => {
      ro.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  // Lay the surah out in pages: once the text and its fonts are ready, and again when the size, the room or a font
  // changes. The measuring box is told to fit 2 px less than a page holds, to be safe.
  useEffect(() => {
    if (!text || !data || !room || room.w < 80 || room.h < 80) return;
    let live = true;
    words.current = text.ayahs.map((a) => a.split(" "));
    const px = SIZES[size];
    Promise.all([document.fonts.load(`${px}px "Amiri Quran"`, "ٱلرَّحْمَٰنِ"), document.fonts.load(`${px}px Amiri`, "سورة")])
      .catch(() => [])
      .then(() => document.fonts.ready)
      .then(() => {
        const box = measureRef.current;
        if (!live || !box) return;
        setPages(paginate(words.current, box, (openingRef.current?.firstElementChild as HTMLElement | null) ?? null, room.h - 2));
      });
    return () => {
      live = false;
    };
  }, [text, data, room, size, relayout]);

  const goTo = useCallback(
    (i: number, smooth = true) => {
      const el = pageRefs.current[i];
      if (!el) return;
      el.scrollIntoView({ block: "nearest", inline: "start", behavior: smooth && !reducedMotion ? "smooth" : "instant" });
    },
    [reducedMotion],
  );

  // After laying out: check every page really fits (if not, lay out again, twice at most), then open at your place.
  useLayoutEffect(() => {
    if (!pages) return;
    const overflowing = pageRefs.current.slice(0, pages.length).some((el) => {
      const t = el?.querySelector<HTMLElement>(".quran-page__text");
      return t ? t.scrollHeight > t.clientHeight + 1 : false;
    });
    if (overflowing && retries.current < 2) {
      retries.current++;
      setRelayout((n) => n + 1);
    } else if (!overflowing) {
      retries.current = 0;
    }
    const target = readAt.current ? pageOf(pages, readAt.current) : 0;
    jumped.current = target;
    setIndex(target);
    goTo(target, false);
  }, [pages, goTo]);

  // Which page is showing. A page you turn to becomes your place, remembered a moment after you stop.
  useEffect(() => {
    const book = bookRef.current;
    if (!book || !pages) return;
    let frame = 0;
    let timer = 0;
    let unsaved = false;
    const save = () => {
      if (unsaved && readAt.current) savePlace(surah, readAt.current);
      unsaved = false;
    };
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const i = Math.min(pages.length - 1, Math.max(0, Math.round(Math.abs(book.scrollLeft) / Math.max(1, book.clientWidth))));
        setIndex(i);
        if (i === jumped.current) return;
        jumped.current = -1;
        readAt.current = startOf(pages[i]);
        unsaved = true;
        window.clearTimeout(timer);
        timer = window.setTimeout(save, 300);
      });
    };
    book.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      book.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      save(); // closed straight after turning: keep it
    };
  }, [pages, surah]);

  const next = useCallback(() => pages && index < pages.length - 1 && goTo(index + 1), [pages, index, goTo]);
  const previous = useCallback(() => pages && index > 0 && goTo(index - 1), [pages, index, goTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft" || e.key === "PageDown" || e.key === " ") {
        // An Arabic book: the next page is to the left.
        e.preventDefault();
        next();
      } else if (e.key === "ArrowRight" || e.key === "PageUp") {
        e.preventDefault();
        previous();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, next, previous]);

  const resize = (by: number) => {
    const n = Math.min(SIZES.length - 1, Math.max(0, size + by));
    if (n === size) return;
    setSize(n);
    try {
      window.localStorage.setItem(SIZE_KEY, String(n));
    } catch {
      // fine
    }
  };

  /** Tapping the left edge turns forward, the right edge back (like an Arabic book); the middle does nothing. */
  const onPageTap = (e: MouseEvent<HTMLElement>) => {
    if (window.getSelection()?.toString()) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (x < 0.28) next();
    else if (x > 0.72) previous();
  };

  const page = pages?.[index];
  const firstVerse = page?.segments[0]?.ayah ?? 1;
  const textStyle = { fontSize: SIZES[size] } as CSSProperties;

  return (
    <Sheet closing={closing} onClose={onClose} labelledBy={titleId} style={ACCENT} wide tall>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="flex items-baseline gap-2 truncate">
            <span lang="ar" dir="rtl" className="font-arabic text-[20px] text-ink">
              {meta.nameAr}
            </span>
            <span className="truncate text-[13px] text-muted">{meta.nameEn}</span>
          </h2>
          <p className="text-[12px] tabular-nums text-faint">
            {pages ? `Page ${index + 1} of ${pages.length} · verse ${firstVerse}` : `${meta.verses} verses`}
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

      <div className="relative min-h-0 flex-1">
        {/* The pages, right to left: the first page on the right, the next one in from the left. */}
        <div ref={bookRef} dir="rtl" className="quran-book" aria-label={`${meta.nameEn}, pages`} aria-roledescription="book">
          {pages && text && data
            ? pages.map((p, i) => (
                <section
                  key={i}
                  ref={(el) => void (pageRefs.current[i] = el)}
                  className="quran-page"
                  aria-label={`Page ${i + 1} of ${pages.length}`}
                  aria-hidden={i !== index || undefined}
                  style={{ padding: `${PAD.top}px ${PAD.x}px ${PAD.bottom}px` }}
                  onClick={onPageTap}
                >
                  <div lang="ar" className="quran-text quran-page__text" style={{ ...textStyle, width: room?.w, height: room?.h }}>
                    {p.opening ? <Opening nameAr={text.nameAr} basmala={data.basmala} /> : null}
                    <p>
                      {p.segments.map((s) => (
                        <Fragment key={`${s.ayah}-${s.from}`}>
                          {words.current[s.ayah - 1].slice(s.from, s.to).join(" ") + (s.end ? " " : "")}
                          {s.end ? (
                            <span className="quran-mark" aria-label={`verse ${s.ayah}`}>
                              ﴿{arabicDigits(s.ayah)}﴾
                            </span>
                          ) : null}{" "}
                        </Fragment>
                      ))}
                    </p>
                  </div>
                  <p className="quran-page__number" aria-hidden>
                    {arabicDigits(i + 1)}
                  </p>
                </section>
              ))
            : null}
        </div>

        {!pages ? (
          <p className="absolute inset-x-0 top-10 px-6 text-center text-[14px] text-muted" role="status">
            {failed ? "The surah couldn't be loaded. It needs the internet the very first time; try again once you're online." : "Laying out the pages…"}
          </p>
        ) : null}

        {/* Hidden: the same box as a page's text, used to work out where each page ends. */}
        <div aria-hidden className="pointer-events-none invisible absolute left-0 top-0" style={{ width: room?.w }}>
          <div ref={measureRef} lang="ar" dir="rtl" className="quran-text quran-page__text" style={{ ...textStyle, height: "auto" }} />
          {text && data ? (
            <div ref={openingRef} className="hidden">
              <Opening nameAr={text.nameAr} basmala={data.basmala} />
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] sm:px-5">
        <button type="button" className="pill h-9 px-3 text-[13px]" onClick={next} disabled={!pages || index >= pages.length - 1} aria-label="Next page">
          <ArrowRightIcon className="size-4 rotate-180" />
          Next
        </button>
        <span className="text-[12.5px] tabular-nums text-muted" aria-live="polite">
          {pages ? `${index + 1} / ${pages.length}` : ""}
        </span>
        <button type="button" className="pill h-9 px-3 text-[13px]" onClick={previous} disabled={!pages || index === 0} aria-label="Previous page">
          Back
          <ArrowRightIcon className="size-4" />
        </button>
      </div>
    </Sheet>
  );
}
