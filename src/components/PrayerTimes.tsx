"use client";

// The prayer times panel: today's prayers (and sunrise) in London, with the next prayer highlighted and a
// live hours:minutes:seconds countdown that moves on to the following prayer by itself. It sits beside the
// date on the overview and in each section's side panel. Its "Alerts" button opens the alarms sheet (components/Alarms.tsx),
// where each prayer can ring as a phone notification.

import { useEffect, useId, useState, type CSSProperties } from "react";
import type { PrayerTime } from "@/lib/types";
import { openAlarms } from "./Alarms";
import { BellIcon } from "./Icons";
import { usePrayerTimes } from "@/lib/usePrayerTimes";

const ACCENT = { ["--accent" as string]: "var(--color-prayer)" } as CSSProperties;

/** The panel's own clock, ticking every second (the page's clock only ticks every 30). 0 until mounted. */
function useSecondClock(): number {
  const [clock, setClock] = useState(0);
  useEffect(() => {
    setClock(Date.now());
    const tick = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  return clock;
}

/** Time left until `at`: "02:25:13", plus words for screen readers. */
function countdown(at: string, now: number): { clock: string; words: string } {
  const total = Math.max(0, Math.floor((Date.parse(at) - now) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return { clock: `${two(h)}:${two(m)}:${two(s)}`, words: `${h} hours ${m} minutes ${s} seconds` };
}

/** The next prayer (tomorrow's Fajr after Isha), and the one whose time it is now. Sunrise ends Fajr's time. */
function whereAreWe(times: PrayerTime[], tomorrowFajr: PrayerTime | undefined, now: number) {
  const prayers = times.filter((t) => t.key !== "sunrise");
  const next = prayers.find((t) => Date.parse(t.at) > now) ?? tomorrowFajr ?? null;
  let current: PrayerTime | null = null;
  for (const t of prayers) if (Date.parse(t.at) <= now) current = t;
  const sunrise = times.find((t) => t.key === "sunrise");
  if (current?.key === "fajr" && sunrise && Date.parse(sunrise.at) <= now) current = null;
  return { next, current };
}

export function PrayerTimes({ className = "" }: { className?: string }) {
  const headingId = useId();
  const now = useSecondClock();
  const { data, failed } = usePrayerTimes(now);
  const { next, current } = data && now ? whereAreWe(data.times, data.tomorrowFajr, now) : { next: null, current: null };
  const nextIsTomorrow = !!next && !!data && !data.times.includes(next);
  const left = next && now ? countdown(next.at, now) : null;

  return (
    <section style={ACCENT} aria-labelledby={headingId} className={`rounded-[18px] border border-line bg-surface/80 p-5 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={headingId} className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
          Prayer times
        </h2>
        <span className="flex items-center gap-2.5">
          <span className="text-[12px] text-faint">London</span>
          <button type="button" onClick={openAlarms} className="prayer-alerts-btn" title="Prayer alerts on your phone">
            <BellIcon className="size-3.5" />
            Alerts
          </button>
        </span>
      </div>

      {!data ? (
        failed ? (
          <p className="mt-3 text-[13.5px] text-muted">Prayer times couldn&apos;t be loaded just now. Trying again…</p>
        ) : (
          <div className="mt-4 space-y-3" aria-busy="true">
            <span className="sr-only">Loading prayer times</span>
            <div className="shimmer h-7 w-2/3 rounded-lg" />
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="shimmer h-[52px] rounded-xl" />
              ))}
            </div>
          </div>
        )
      ) : (
        <>
          {next && left ? (
            <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <p>
                <span className="block text-[12.5px] text-muted">Next prayer</span>
                <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                  <span className="font-display text-[24px] font-semibold leading-tight text-[var(--accent)]">
                    {next.name}
                    {nextIsTomorrow ? " tomorrow" : ""}
                  </span>
                  <span className="text-[15px] tabular-nums text-ink">{next.time}</span>
                </span>
              </p>
              {/* role="timer" is not announced every second; the words are there when someone moves to it. */}
              <p role="timer" aria-label={`${left.words} until ${next.name}`} className="text-right">
                <span aria-hidden className="block font-display text-[26px] font-semibold leading-none tabular-nums text-ink">
                  {left.clock}
                </span>
                <span aria-hidden className="mt-1 block text-[10.5px] uppercase tracking-[0.14em] text-faint">
                  hrs · min · sec
                </span>
              </p>
            </div>
          ) : null}

          <ul className="mt-4 grid grid-cols-3 gap-2">
            {data.times.map((t) => {
              const isNext = !nextIsTomorrow && next?.key === t.key;
              const isNow = current?.key === t.key;
              const past = !isNow && !isNext && Date.parse(t.at) <= now;
              return (
                <li
                  key={t.key}
                  className="prayer-slot rounded-xl px-2.5 py-2"
                  data-next={isNext || undefined}
                  data-past={past || undefined}
                  data-sunrise={t.key === "sunrise" || undefined}
                  aria-current={isNow ? "time" : undefined}
                >
                  <span className="block text-[11.5px] text-muted">
                    {t.name}
                    {isNow ? <span className="sr-only"> (now)</span> : null}
                    {isNext ? <span className="sr-only"> (next)</span> : null}
                  </span>
                  <span className="prayer-slot__time block font-display text-[15.5px] font-semibold tabular-nums">{t.time}</span>
                </li>
              );
            })}
          </ul>

          <p className="mt-3 text-[11.5px] leading-snug text-faint">
            {data.hijri ? <span className="block">{data.hijri}</span> : null}
            {data.sourceLabel}
            {data.warning ? " (the London Unified timetable isn't answering)" : ""}
          </p>
        </>
      )}
    </section>
  );
}
