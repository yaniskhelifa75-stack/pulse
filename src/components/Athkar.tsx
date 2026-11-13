"use client";

// The Athkar tab (morning and evening remembrance, and daily duas, in Arabic) and its small card on the overview.
// The text is Hisn al-Muslim's, exactly as the book gives it (see scripts/build-athkar.mjs and src/lib/athkar.ts).
// - Two sections, أذكار الصباح and أذكار المساء, closed by default like the dua groups: tap a section's header
//   and all its athkar appear. The one for right now (morning from Fajr until Asr, evening from Asr until the next
//   Fajr, from London's prayer times) is marked "Now", and the overview card's button opens it directly.
// - Tap a card each time you say it: it counts down (٣, ٢, ١, then a check). Each section keeps its own progress
//   in this browser for that day. Every control is a real button with a spoken label.
// - The text is laid out for reading (layoutDhikr): Quran passages one verse per line, the book's instruction on its
//   own small line, the book's (( )) marks left out of the display. No word is changed.

import { Fragment, useId, useState, type CSSProperties } from "react";
import {
  ATHKAR,
  LIST_LABEL,
  arabicDigits,
  finishedCount,
  itemsOf,
  knownName,
  layoutDhikr,
  progressDay,
  timesLabel,
  useAthkarNow,
  useAthkarProgress,
  type AthkarList,
  type AthkarTime,
  type Dhikr,
} from "@/lib/athkar";
import { ArrowRightIcon, CheckIcon, ChevronDownIcon, ExternalIcon, ResetIcon } from "./Icons";
import { PrayerTimes } from "./PrayerTimes";
import { Guard } from "./Guard";
import { QuranSection } from "./Quran";
import { RIZQ_DUAS } from "@/lib/rizq";
import { Tasbih } from "./Tasbih";

const ACCENT = { ["--accent" as string]: "var(--color-prayer)" } as CSSProperties;
const LISTS: AthkarList[] = ["morning", "evening"];

// Set by the overview card's button, so the tab opens on the right section.
let openOnArrival: AthkarList | null = null;

/** "Until Asr at 15:22", in plain words. */
function whenText(time: AthkarTime | null, manual = false): string {
  if (!time) return "";
  if (manual) return "Chosen by hand";
  if (time.basis === "clock") {
    return time.list === "morning" ? "Until 15:00 (prayer times not loaded yet)" : "After 15:00 (prayer times not loaded yet)";
  }
  return time.until ? `Until ${time.until.name} at ${time.until.time}` : "";
}

/** "١٢ / ٢٤", read out as "12 of 24 done". */
function Tally({ done, total, className = "" }: { done: number; total: number; className?: string }) {
  return (
    <p lang="ar" dir="rtl" className={`athkar-tally ${className}`} aria-label={`${done} of ${total} done`}>
      <span aria-hidden>
        {arabicDigits(done)} / {arabicDigits(total)}
      </span>
    </p>
  );
}

/** A thin bar that fills from the right, as the Arabic count reads. Only `transform` moves. */
function Bar({ done, total, className = "" }: { done: number; total: number; className?: string }) {
  return (
    <div aria-hidden className={`athkar-bar ${className}`}>
      <span className="athkar-bar__fill" style={{ transform: `scaleX(${total ? done / total : 0})` }} />
    </div>
  );
}

function Attribution({ className = "" }: { className?: string }) {
  return (
    <p lang="ar" dir="rtl" className={`athkar-source w-fit max-w-full ${className}`}>
      {ATHKAR.source.attribution}
      {" · "}
      <a href={ATHKAR.source.url} target="_blank" rel="noopener noreferrer" dir="ltr" className="inline-flex items-center gap-1 text-ink underline underline-offset-4 hover:text-[var(--accent)]">
        hisnmuslim.com
        <ExternalIcon className="size-3" />
      </a>
    </p>
  );
}

// ---------- the text, laid out for reading ----------

/** Marks inside a line: Quran words in ﴿ ﴾ in gold (verse ends shown as ۝), the book's small (…) notes muted. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(﴿[^﴾]*﴾|\([^()]*\))/g).filter(Boolean);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("﴿") ? (
          <span key={i} className="athkar-q">
            {p.replace(/\s*\*\s*/g, " ۝ ")}
          </span>
        ) : p.startsWith("(") && p.endsWith(")") ? (
          <span key={i} className="athkar-paren">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

/** One dhikr or dua: its pieces as separate paragraphs, Quran one verse per line, then the book's instruction. */
function DhikrText({ text, id }: { text: string; id?: string }) {
  const { blocks, note } = layoutDhikr(text);
  return (
    <div id={id} className="athkar-body">
      {blocks.map((b, i) =>
        b.kind === "quran" ? (
          <p key={i} className="athkar-quran">
            {b.verses.map((v, j) => (
              <span key={j} className="athkar-verse">
                {j === 0 ? <span className="athkar-q" aria-hidden>﴿ </span> : null}
                {v}
                {j === b.verses.length - 1 ? <span className="athkar-q" aria-hidden> ﴾</span> : null}
              </span>
            ))}
          </p>
        ) : (
          <p key={i} className="athkar-text">
            <Inline text={b.text} />
          </p>
        ),
      )}
      {note ? <p className="athkar-note">{note}</p> : null}
    </div>
  );
}

// ---------- one card you tap to count ----------

function DhikrCard({ item, taps, index, onTap }: { item: Dhikr; taps: number; index: number; onTap: () => void }) {
  const textId = useId();
  const left = Math.max(0, item.repeat - taps);
  const finished = left === 0;
  const name = knownName(item);
  const label = finished
    ? `Done: said ${item.repeat === 1 ? "once" : `${item.repeat} times`}`
    : `Count one. ${left} of ${item.repeat} left`;
  return (
    <li>
      <article lang="ar" dir="rtl" className="athkar-card" data-done={finished || undefined}>
        <div className="athkar-card__head">
          <span className="athkar-card__num" aria-hidden>
            {arabicDigits(index + 1)}
          </span>
          {name ? <span className="athkar-card__name">{name}</span> : null}
          <span className="chip athkar-times ms-auto">{timesLabel(item.repeat)}</span>
          <button
            type="button"
            lang="en"
            dir="ltr"
            className="athkar-count stretched"
            onClick={finished ? undefined : onTap}
            aria-disabled={finished || undefined}
            aria-label={label}
            aria-describedby={textId}
          >
            {finished ? <CheckIcon className="size-6" /> : <span lang="ar">{arabicDigits(left)}</span>}
          </button>
        </div>
        <DhikrText text={item.text} id={textId} />
      </article>
    </li>
  );
}

// ---------- a section (morning or evening) you open to see all its athkar ----------

function AthkarSection({
  list,
  time,
  now,
  open,
  onToggle,
}: {
  list: AthkarList;
  time: AthkarTime | null;
  now: number;
  open: boolean;
  onToggle: () => void;
}) {
  const headId = useId();
  const bodyId = useId();
  const day = time ? progressDay(list, now, time) : null;
  const { taps, tap, reset } = useAthkarProgress(list, day);
  const [said, setSaid] = useState("");
  const items = itemsOf(list);
  const done = taps ? finishedCount(items, taps) : 0;
  const total = items.length;
  const isNow = time?.list === list;

  const onTap = (item: Dhikr) => {
    const before = taps?.[item.id] ?? 0;
    tap(item);
    const left = item.repeat - before - 1;
    const finishedNow = left <= 0 ? done + 1 : done;
    setSaid(left > 0 ? `${left} left` : finishedNow === total ? `All ${total} done` : `Done. ${finishedNow} of ${total} finished`);
  };

  return (
    <section className="athkar-group" data-open={open || undefined} aria-labelledby={headId}>
      <h2 className="m-0">
        <button id={headId} type="button" className="athkar-group__head" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
            <span lang="ar" dir="rtl" className="font-arabic text-[24px] leading-snug text-ink sm:text-[26px]">
              {LIST_LABEL[list].ar}
            </span>
            <span className="text-[13px] text-muted">{LIST_LABEL[list].en}</span>
            {isNow ? <span className="chip athkar-now">Now</span> : null}
          </span>
          {taps ? <Tally done={done} total={total} className="athkar-group__tally" /> : null}
          <ChevronDownIcon className="athkar-group__chevron size-5 shrink-0 text-muted" />
        </button>
      </h2>

      {open ? (
        <div id={bodyId} role="region" aria-labelledby={headId} className="athkar-group__body">
          {isNow && time ? <p className="mb-3 text-[13px] text-muted">{whenText(time)}</p> : null}
          {/* Right to left, like the Arabic count: the bar filling from the right, Reset on the left. */}
          <div dir="rtl" className="flex items-center gap-4">
            <Bar done={done} total={total} className="min-w-0 flex-1" />
            <button
              type="button"
              dir="ltr"
              onClick={() => {
                reset();
                setSaid("Counts cleared");
              }}
              className="pill shrink-0"
              disabled={!taps || Object.keys(taps).length === 0}
            >
              <ResetIcon className="size-4" />
              Reset
            </button>
          </div>
          {total > 0 && done === total ? (
            <p className="mt-3 flex items-center gap-2 text-[14px] font-medium text-[var(--accent)]">
              <CheckIcon className="size-4" />
              All {total} done{list === "morning" ? " for this morning" : " for this evening"}.
            </p>
          ) : null}
          <p className="sr-only" aria-live="polite">
            {said}
          </p>

          {!taps ? (
            <div className="mt-5 space-y-4" aria-busy="true">
              <span className="sr-only">Loading</span>
              {[0, 1, 2].map((i) => (
                <div key={i} className="shimmer h-40 rounded-[18px]" />
              ))}
            </div>
          ) : (
            <ol className="mt-5 space-y-4" aria-label={`${LIST_LABEL[list].en} athkar`}>
              {items.map((it, i) => (
                <DhikrCard key={it.id} item={it} taps={taps[it.id] ?? 0} index={i} onTap={() => onTap(it)} />
              ))}
            </ol>
          )}
        </div>
      ) : null}
    </section>
  );
}

// ---------- the Athkar tab ----------

export function AthkarView({ now }: { now: number }) {
  const { time } = useAthkarNow(now);
  const [open, setOpen] = useState<Record<AthkarList, boolean>>(() => {
    const first = openOnArrival;
    openOnArrival = null;
    return { morning: first === "morning", evening: first === "evening" };
  });

  return (
    <div style={ACCENT}>
      <header data-zone="intro" className="rise mb-10">
        <h1 className="neon-text flex items-center gap-3.5 font-display text-[36px] font-semibold leading-none tracking-tight sm:text-[52px]">
          <span className="neon-dot size-3" aria-hidden />
          Athkar
          <span lang="ar" dir="rtl" className="font-arabic text-[30px] font-normal text-[var(--accent)] sm:text-[40px]">
            أذكار
          </span>
        </h1>
        <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
          Morning and evening remembrance, Surat al-Baqarah and Al Imran, and duas for the day, in Arabic. Tap a section to open it, then tap a card
          each time you say it.
        </p>
        <Attribution className="mt-3" />
      </header>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_230px]">
        <div className="min-w-0">
          <div data-zone="tasbih" className="rise mb-6" style={{ ["--i" as string]: 1 } as CSSProperties}>
            <Guard name="Tasbih">
              <Tasbih />
            </Guard>
          </div>

          <div data-zone="athkar" className="rise space-y-3" style={{ ["--i" as string]: 2 } as CSSProperties}>
            {LISTS.map((l) => (
              <AthkarSection key={l} list={l} time={time} now={now} open={open[l]} onToggle={() => setOpen((o) => ({ ...o, [l]: !o[l] }))} />
            ))}
          </div>

          <Guard name="Quran">
            <QuranSection />
          </Guard>

          <Duas />
        </div>

        <aside data-zone="sources" className="space-y-4 lg:sticky lg:top-40 lg:self-start">
          <Guard name="Prayer times">
            <PrayerTimes />
          </Guard>
        </aside>
      </div>
    </div>
  );
}

// ---------- duas, in groups you open and close ----------

function Duas() {
  return (
    <section data-zone="duas" className="mt-14" aria-labelledby="duas-heading">
      <div className="mb-5">
        <h2 id="duas-heading" className="flex flex-wrap items-baseline gap-x-3 font-display text-[22px] font-semibold tracking-tight sm:text-[26px]">
          <span className="neon-dot size-2.5 self-center" aria-hidden />
          Duas
          <span lang="ar" className="font-arabic text-[24px] font-normal text-[var(--accent)]">
            أدعية
          </span>
        </h2>
        <p className="mt-2 text-[14px] text-muted">Duas for everyday moments. Tap a title to open it.</p>
      </div>
      <div className="space-y-3">
        <RizqDuas />
        {ATHKAR.duas.map((group) => (
          <details key={group.chapter} className="dua-group">
            <summary className="dua-group__title">
              <span lang="ar" dir="rtl" className="min-w-0 flex-1 font-arabic text-[21px] leading-snug">
                {group.title}
              </span>
              <span className="shrink-0 text-[12.5px] text-faint">
                {group.items.length} {group.items.length === 1 ? "dua" : "duas"}
              </span>
              <ChevronDownIcon className="dua-group__chevron size-4 shrink-0 text-muted" />
            </summary>
            <ol className="space-y-3 px-4 pb-4 sm:px-5 sm:pb-5">
              {group.items.map((it) => (
                <li key={it.id} lang="ar" dir="rtl" className="dua-item">
                  {it.repeat > 1 ? <span className="chip athkar-times mb-3">{timesLabel(it.repeat)}</span> : null}
                  <DhikrText text={it.text} />
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
      <Attribution className="mt-6" />
    </section>
  );
}

/** Duas for rizq (provision): first in the list, each with where it's from (src/lib/rizq.ts). */
function RizqDuas() {
  return (
    <details className="dua-group">
      <summary className="dua-group__title">
        <span lang="ar" dir="rtl" className="min-w-0 flex-1 font-arabic text-[21px] leading-snug">
          أدعية الرزق
        </span>
        <span className="shrink-0 text-[12.5px] text-faint">Rizq · {RIZQ_DUAS.length} duas</span>
        <ChevronDownIcon className="dua-group__chevron size-4 shrink-0 text-muted" />
      </summary>
      <ol className="space-y-3 px-4 pb-4 sm:px-5 sm:pb-5">
        {RIZQ_DUAS.map((d) => (
          <li key={d.key} className="dua-item">
            <div lang="ar" dir="rtl">
              <DhikrText text={d.quran ? `﴿${d.text}﴾` : d.text} />
            </div>
            <p className="mt-2 text-[12px] text-faint">{d.source}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

// ---------- the small card on the overview ----------

export function AthkarCard({ now, onOpen }: { now: number; onOpen: () => void }) {
  const { time, list, day, manual } = useAthkarNow(now);
  const { taps } = useAthkarProgress(list, day);
  const items = list ? itemsOf(list) : [];
  const done = taps ? finishedCount(items, taps) : 0;
  const total = items.length;

  if (!list || !taps) {
    return (
      <div className="athkar-panel" aria-busy="true">
        <span className="sr-only">Loading Athkar</span>
        <div className="shimmer h-5 w-40 rounded-lg" />
        <div className="shimmer mt-3 h-9 w-56 rounded-lg" />
        <div className="shimmer mt-4 h-1.5 w-full rounded-full" />
      </div>
    );
  }

  const label = done === 0 ? "Start" : done === total ? "Open" : "Continue";
  return (
    <div className="athkar-panel">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.16em] text-muted">{LIST_LABEL[list].en} athkar</p>
          <p lang="ar" dir="rtl" className="mt-1 w-fit font-arabic text-[28px] leading-tight text-[var(--accent)]">
            {LIST_LABEL[list].ar}
          </p>
          <p className="mt-1 text-[13px] text-muted">{whenText(time, manual)}</p>
        </div>
        <div className="flex items-center gap-4">
          <Tally done={done} total={total} />
          <button
            type="button"
            onClick={() => {
              openOnArrival = list;
              onOpen();
            }}
            className="cta group h-11 px-4 text-[14.5px]"
          >
            {label}
            <span className="sr-only"> the {LIST_LABEL[list].en.toLowerCase()} athkar</span>
            <ArrowRightIcon className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
      <Bar done={done} total={total} className="mt-4" />
      {done === total ? (
        <p className="mt-3 flex items-center gap-2 text-[13.5px] font-medium text-[var(--accent)]">
          <CheckIcon className="size-4" />
          All {total} done.
        </p>
      ) : null}
    </div>
  );
}
