"use client";

// Market indexes (FTSE 100, S&P 500, Nasdaq) from Yahoo Finance.
// TickerMarquee: a strip that scrolls gently on the overview (pauses on hover; still for "Reduce motion").
// Ticker: bigger cards with mini charts for the Banking & Markets tab.

import type { CSSProperties } from "react";
import { clockTime, formatNumber, formatSigned } from "@/lib/format";
import type { MarketQuote, MarketsResponse } from "@/lib/types";

function Sparkline({ values, up, w, h, className = "" }: { values: number[]; up: boolean; w: number; h: number; className?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className={`shrink-0 overflow-visible ${up ? "text-up" : "text-down"} ${className}`} aria-hidden>
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 4px currentColor)" }} />
    </svg>
  );
}

function direction(q: MarketQuote) {
  const up = (q.change ?? 0) >= 0;
  const color = q.change === null ? "text-muted" : up ? "text-up" : "text-down";
  const arrow = q.change === null ? "" : up ? "▲" : "▼";
  return { up, color, arrow };
}

function asOf(data: MarketsResponse): string {
  const latest = data.quotes.map((q) => q.marketTime).filter(Boolean).sort().at(-1);
  return latest ? `Yahoo Finance · as of ${clockTime(latest)}, may be delayed` : "Yahoo Finance · may be delayed";
}

function title(q: MarketQuote): string | undefined {
  return q.marketTime ? `Last price at ${new Date(q.marketTime).toLocaleString()} (Yahoo Finance, may be delayed)` : undefined;
}

function MarqueeQuote({ q, hidden }: { q: MarketQuote; hidden: boolean }) {
  const { up, color, arrow } = direction(q);
  return (
    <a
      href={q.link}
      target="_blank"
      rel="noopener noreferrer"
      title={title(q)}
      tabIndex={hidden ? -1 : undefined}
      className="mr-3 flex shrink-0 items-center gap-3 rounded-full border border-line-2 bg-surface/80 py-2 pl-4 pr-3 transition-colors hover:border-[color-mix(in_srgb,var(--color-banking)_60%,transparent)]"
    >
      <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{q.name}</span>
      <span className="font-display text-[15px] font-semibold tabular-nums text-ink">{formatNumber(q.price)}</span>
      <span className={`whitespace-nowrap text-[13px] font-semibold tabular-nums ${color}`}>
        {arrow} {formatSigned(q.changePercent, 2, "%")}
      </span>
      <Sparkline values={q.spark} up={up} w={44} h={18} />
    </a>
  );
}

export function TickerMarquee({ data, error }: { data: MarketsResponse | null; error?: string }) {
  if (!data) {
    if (error) return <p className="text-[13px] text-muted">Markets unavailable right now.</p>;
    return (
      <div className="flex gap-3 overflow-hidden" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="shimmer h-[42px] w-[250px] shrink-0 rounded-full" />
        ))}
      </div>
    );
  }
  // Six copies: the strip slides by half its width, then starts again, so the loop has no visible seam.
  // Only the first copy is read out by screen readers and reachable with Tab.
  const COPIES = 6;
  return (
    <div>
      <div className="marquee" role="region" aria-label="Market indexes">
        <div className="marquee__track py-1">
          {Array.from({ length: COPIES }, (_, c) => (
            <div key={c} className={`flex shrink-0 ${c > 0 ? "marquee__dup" : ""}`} aria-hidden={c > 0 ? true : undefined}>
              {data.quotes.map((q) => (
                <MarqueeQuote key={q.symbol} q={q} hidden={c > 0} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-2 text-right text-[11.5px] text-faint">{asOf(data)}</p>
    </div>
  );
}

export function Ticker({ data, error }: { data: MarketsResponse | null; error?: string }) {
  if (!data) {
    if (error) return <p className="text-[13px] text-muted">Markets unavailable right now.</p>;
    return (
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-3" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div key={i} className="shimmer h-[104px] rounded-[18px]" />
        ))}
      </div>
    );
  }
  return (
    <div>
      <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-3">
        {data.quotes.map((q, i) => {
          const { up, color, arrow } = direction(q);
          return (
            <a
              key={q.symbol}
              href={q.link}
              target="_blank"
              rel="noopener noreferrer"
              title={title(q)}
              className="card rise flex items-center justify-between gap-3 p-4"
              style={{ ["--accent" as string]: up ? "var(--color-up)" : "var(--color-down)", ["--i" as string]: i } as CSSProperties}
            >
              <div className="min-w-0">
                <div className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">{q.name}</div>
                <div className="mt-1 font-display text-[24px] font-semibold leading-tight tabular-nums text-ink">{formatNumber(q.price)}</div>
                <div className={`mt-0.5 whitespace-nowrap text-[13.5px] font-semibold tabular-nums ${color}`}>
                  {arrow} {formatSigned(q.change, 2)} ({formatSigned(q.changePercent, 2, "%")})
                </div>
              </div>
              <Sparkline values={q.spark} up={up} w={84} h={34} />
            </a>
          );
        })}
      </div>
      <p className="mt-2 text-right text-[11.5px] text-faint">{asOf(data)}</p>
    </div>
  );
}
