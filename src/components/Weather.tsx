"use client";

// London's weather under the date on the main page: a picture, the temperature, what it's like ("Light rain"),
// feels-like, today's high and low, and one line on what's coming ("Rain likely from 15:00 (70%)"; from 8pm,
// tomorrow's forecast). Data from /api/weather (Open-Meteo, refreshed with the page). Says nothing if it can't load.
// WeatherBackdrop draws the weather behind the whole top of the page: clouds drift when it's cloudy, rain falls when it
// rains, the sun glows, stars twinkle at night, snow falls, fog hangs, a storm flashes. Styles: globals.css (.wx-*).

import type { CSSProperties } from "react";
import { isWet, weatherOf, type WeatherKind } from "@/lib/weatherCodes";
import type { WeatherResponse } from "@/lib/types";

const londonDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const londonClock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** One line on what's coming: rain later today, drying up, or (in the evening) tomorrow. */
export function weatherOutlook(w: WeatherResponse, now: number): string {
  const today = londonDay.format(now);
  const ahead = w.hours.filter((h) => {
    const t = Date.parse(h.at);
    return t > now && londonDay.format(t) === today;
  });
  const hour = Number(londonClock.format(now).slice(0, 2));
  if ((hour >= 20 || ahead.length === 0) && w.tomorrow) {
    const t = w.tomorrow;
    return `Tomorrow: ${weatherOf(t.code).label.toLowerCase()}, ${t.high}° / ${t.low}°${t.rain >= 20 ? `, ${t.rain}% chance of rain` : ""}`;
  }
  if (isWet(w.now.code)) {
    const dry = ahead.find((h) => h.rain < 30 && !isWet(h.code));
    return dry ? `Drying up around ${londonClock.format(Date.parse(dry.at))}` : "Wet for the rest of the day";
  }
  const wet = ahead.find((h) => h.rain >= 50);
  if (wet) return `Rain likely from ${londonClock.format(Date.parse(wet.at))} (${wet.rain}%)`;
  const most = Math.max(0, ...ahead.map((h) => h.rain));
  if (most >= 20) return `Small chance of rain later (${most}%)`;
  return "Dry for the rest of the day";
}

const TINT: Record<WeatherKind, string> = {
  clear: "var(--color-prayer)",
  partly: "var(--color-prayer)",
  cloudy: "var(--color-muted)",
  fog: "var(--color-muted)",
  drizzle: "var(--color-tv)",
  rain: "var(--color-tv)",
  snow: "var(--color-ink)",
  thunder: "var(--color-banking)",
};

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const CLOUD = "M7 19h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 10.5 4.25 4.25 0 0 0 7 19z";
const RAIN_CLOUD = "M7 15h10a3.6 3.6 0 0 0 .5-7.16A5.5 5.5 0 0 0 6.6 7.4 3.8 3.8 0 0 0 7 15z";

export function WeatherIcon({ kind, night, className = "size-8" }: { kind: WeatherKind; night: boolean; className?: string }) {
  const style = { color: kind === "clear" && night ? "var(--color-ink)" : TINT[kind] } as CSSProperties;
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} aria-hidden {...stroke}>
      {kind === "clear" ? (
        night ? (
          <path d="M19.5 14.6A7.5 7.5 0 0 1 9.4 4.5a7.5 7.5 0 1 0 10.1 10.1z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
          </>
        )
      ) : kind === "partly" ? (
        <>
          {night ? <path d="M13.2 3.6a4.6 4.6 0 0 0 5.9 5.9 4.6 4.6 0 0 1-2.3 3" /> : <path d="M9.5 3v1.5M3.6 6.1l1.1 1.1M15.4 6.1l-1.1 1.1M5.6 11.2a4 4 0 0 1 7.6-2.6" />}
          <path d="M8 20.5h8.5a3.25 3.25 0 0 0 .3-6.48 4.75 4.75 0 0 0-9.2-.62A3.6 3.6 0 0 0 8 20.5z" />
        </>
      ) : kind === "cloudy" ? (
        <path d={CLOUD} />
      ) : kind === "fog" ? (
        <>
          <path d={RAIN_CLOUD} />
          <path d="M5 18.5h14M7 21.5h10" />
        </>
      ) : kind === "thunder" ? (
        <>
          <path d={RAIN_CLOUD} />
          <path d="m12.5 15.5-2 3.5h3l-2 3.5" />
        </>
      ) : kind === "snow" ? (
        <>
          <path d={RAIN_CLOUD} />
          <path d="M8 18.5h.01M12 18.5h.01M16 18.5h.01M10 21.5h.01M14 21.5h.01" strokeWidth={2.4} />
        </>
      ) : (
        <>
          <path d={RAIN_CLOUD} />
          {kind === "drizzle" ? (
            <path d="M8 18v1M12 18v1M16 18v1M10 21v1M14 21v1" />
          ) : (
            <path d="M8 17.5l-1 3M12 17.5l-1 3M16 17.5l-1 3" />
          )}
        </>
      )}
    </svg>
  );
}

/** Fixed "random" numbers (0-1), so the scene is drawn the same on the server and in the browser. */
function scatter(count: number, seed: number): number[][] {
  let x = seed;
  const next = () => {
    x = (x * 9301 + 49297) % 233280;
    return x / 233280;
  };
  return Array.from({ length: count }, () => [next(), next(), next(), next(), next()]);
}

const RAIN = scatter(70, 7);
const DRIZZLE = scatter(40, 11);
const SNOW = scatter(46, 5);
const STARS = scatter(26, 3);

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** Clouds for each kind of weather: how far down they float (% of the area), how long a crossing takes, how see-through. */
const CLOUDS: Partial<Record<WeatherKind, { top: number; d: number; a: number }[]>> = {
  partly: [
    { top: 2, d: 110, a: 0.14 },
    { top: 30, d: 150, a: 0.09 },
  ],
  cloudy: [
    { top: -2, d: 90, a: 0.16 },
    { top: 14, d: 130, a: 0.12 },
    { top: 32, d: 105, a: 0.1 },
    { top: 6, d: 160, a: 0.09 },
    { top: 46, d: 140, a: 0.07 },
  ],
  fog: [
    { top: 0, d: 150, a: 0.1 },
    { top: 24, d: 180, a: 0.07 },
  ],
  drizzle: [
    { top: -4, d: 100, a: 0.17 },
    { top: 10, d: 140, a: 0.13 },
    { top: 26, d: 120, a: 0.09 },
    { top: 4, d: 170, a: 0.08 },
  ],
  rain: [
    { top: -6, d: 85, a: 0.2 },
    { top: 8, d: 125, a: 0.15 },
    { top: 24, d: 105, a: 0.1 },
    { top: 0, d: 150, a: 0.12 },
  ],
  thunder: [
    { top: -6, d: 75, a: 0.24 },
    { top: 8, d: 110, a: 0.18 },
    { top: 22, d: 95, a: 0.12 },
    { top: 0, d: 140, a: 0.14 },
  ],
  snow: [
    { top: -2, d: 120, a: 0.14 },
    { top: 18, d: 160, a: 0.1 },
  ],
};

function Cloud({ top, d, a, i }: { top: number; d: number; a: number; i: number }) {
  // Spread out along their path (negative delay = already part-way across), and resting at different places when still.
  const style: Vars = { top: `${top}%`, "--d": `${d}s`, "--delay": `${-((i * 0.37 + 0.15) % 1) * d}s`, "--a": a, "--rest": `${20 + ((i * 83) % 300)}%` };
  return (
    <span className="wx-cloud" style={style}>
      <svg viewBox="0 0 120 56" aria-hidden>
        <g fill="currentColor">
          <circle cx="38" cy="34" r="19" />
          <circle cx="63" cy="24" r="24" />
          <circle cx="88" cy="35" r="17" />
          <rect x="20" y="33" width="86" height="21" rx="10.5" />
        </g>
      </svg>
    </span>
  );
}

/**
 * The weather drawn behind the whole top of the main page (it fills the nearest positioned parent, a bit beyond its
 * edges, and fades out). Purely decorative.
 */
export function WeatherBackdrop({ data }: { data: WeatherResponse | null }) {
  if (!data) return null;
  const { kind } = weatherOf(data.now.code);
  const night = !data.now.isDay;
  const drops = kind === "rain" || kind === "thunder" ? RAIN : kind === "drizzle" ? DRIZZLE : [];
  return (
    <div className="weather-backdrop" data-wx={kind} data-night={night || undefined} aria-hidden>
      <span className="wx-tint" />
      {kind === "clear" || kind === "partly" ? <span className="wx-sun" /> : null}
      {night && (kind === "clear" || kind === "partly")
        ? STARS.map(([x, y, d, delay], i) => (
            <span key={i} className="wx-star" style={{ left: `${3 + x * 94}%`, top: `${4 + y * 55}%`, "--d": `${2 + d * 3}s`, "--delay": `${-delay * 4}s` } as Vars} />
          ))
        : null}
      {(CLOUDS[kind] ?? []).map((c, i) => (
        <Cloud key={i} i={i} {...c} />
      ))}
      {kind === "fog"
        ? [14, 34, 56, 74].map((top, i) => <span key={i} className="wx-fog" style={{ top: `${top}%`, "--d": `${10 + i * 3}s`, "--delay": `${-i * 2}s` } as Vars} />)
        : null}
      {drops.map(([x, d, delay, top], i) => (
        <span
          key={i}
          className="wx-drop"
          style={
            {
              "--x": `${1 + x * 98}%`,
              "--top": `${-12 + top * 82}%`,
              "--d": kind === "drizzle" ? `${1.1 + d * 0.7}s` : `${0.6 + d * 0.45}s`,
              "--delay": `${-delay * 1.8}s`,
              "--h": kind === "drizzle" ? `${7 + d * 5}px` : `${12 + d * 10}px`,
              "--a": kind === "drizzle" ? 0.45 + d * 0.2 : 0.45 + d * 0.4,
            } as Vars
          }
        />
      ))}
      {kind === "snow"
        ? SNOW.map(([x, d, delay, top], i) => (
            <span
              key={i}
              className="wx-flake"
              style={{ "--x": `${1 + x * 98}%`, "--top": `${-8 + top * 75}%`, "--d": `${4.5 + d * 3.5}s`, "--delay": `${-delay * 8}s`, "--a": 0.45 + d * 0.45 } as Vars}
            />
          ))
        : null}
      {kind === "thunder" ? <span className="wx-flash" /> : null}
    </div>
  );
}

export function WeatherNow({ data, error, now, className = "" }: { data: WeatherResponse | null; error: string | null; now: number; className?: string }) {
  if (!data) {
    if (error) return null;
    return <div aria-hidden className={`shimmer h-[76px] w-72 max-w-full rounded-[18px] ${className}`} />;
  }
  const { label, kind } = weatherOf(data.now.code);
  const night = !data.now.isDay;
  return (
    <div role="group" aria-label="Weather in London" className={`weather-card flex items-center gap-3 ${className}`}>
      <WeatherIcon kind={kind} night={night} className="size-10 shrink-0" />
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="font-display text-[28px] font-semibold leading-none tabular-nums text-ink">{data.now.temp}°</span>
          <span className="text-[15px] font-medium text-ink">{label}</span>
          <span className="text-[13.5px] tabular-nums text-muted">
            Feels {data.now.feels}° · H {data.today.high}° L {data.today.low}°
          </span>
        </p>
        <p className="mt-1 text-[13px] text-muted">
          {now ? weatherOutlook(data, now) : null}
          {now ? <span className="text-faint"> · </span> : null}
          <span className="whitespace-nowrap text-faint">
            London ·{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-ink hover:underline">
              Open-Meteo
            </a>
          </span>
        </p>
      </div>
    </div>
  );
}
