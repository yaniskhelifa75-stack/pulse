"use client";

// The Leagues section on the Football tab: a chip for each competition, then its table (position, crest, team,
// played, won, drawn, lost, goal difference, points) and three leader lists (top scorers, top assists, most shots
// on target). The Champions League shows its 36-team league phase. Coloured marks beside the positions follow
// ESPN's own notes (Champions League places, relegation zone...). Data from /api/league (ESPN, free).
// The chosen competition is remembered in this browser.

import { useCallback, useEffect, useId, useState, type CSSProperties } from "react";
import { COMPETITIONS } from "@/lib/sources";
import type { LeaderKind, LeaderRow, LeagueResponse, TableRow, TableZone } from "@/lib/types";
import { AlertIcon, ChevronDownIcon, ExternalIcon } from "./Icons";
import { lightCrest } from "./MatchSheet";

const STORAGE_KEY = "pulse.league.v1";
const TABLE_PREVIEW = 10;

const LEADERS: { kind: LeaderKind; title: string; unit: [string, string] }[] = [
  { kind: "goals", title: "Top scorers", unit: ["goal", "goals"] },
  { kind: "assists", title: "Top assists", unit: ["assist", "assists"] },
  { kind: "shotsOnTarget", title: "Most shots on target", unit: ["shot on target", "shots on target"] },
];

/** The colour of each zone's mark: Champions League places green, relegation red, play-offs amber. */
const ZONE_COLOUR: Record<TableZone, string> = {
  ucl: "var(--color-football)",
  last16: "var(--color-football)",
  playoff: "var(--color-banking)",
  out: "var(--color-down)",
  releg: "var(--color-down)",
};

function Crest({ src, size = "size-5" }: { src?: string; size?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- ESPN team crest
    <img src={src} alt="" loading="lazy" className={`${size} shrink-0 object-contain`} referrerPolicy="no-referrer" onError={lightCrest} />
  ) : (
    <span className={`${size} shrink-0 rounded-full bg-surface-3`} aria-hidden />
  );
}

// ---------- loading one competition (kept per competition, so switching back is instant) ----------

function useLeague(comp: string, refreshKey: unknown) {
  const [byComp, setByComp] = useState<Record<string, LeagueResponse>>({});
  const [error, setError] = useState<{ comp: string; message: string } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    const ctrl = new AbortController();
    fetch(`/api/league?comp=${encodeURIComponent(comp)}`, { cache: "no-store", signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${r.status}`);
        return (await r.json()) as LeagueResponse;
      })
      .then((data) => {
        if (!live) return;
        setByComp((m) => ({ ...m, [comp]: data }));
        setError(null);
      })
      .catch((err: Error) => {
        if (live && err.name !== "AbortError") setError({ comp, message: err.message });
      });
    return () => {
      live = false;
      ctrl.abort();
    };
  }, [comp, refreshKey, tick]);

  const retry = useCallback(() => setTick((t) => t + 1), []);
  return { data: byComp[comp], error: error?.comp === comp ? error.message : undefined, retry };
}

// ---------- the table ----------

function Table({ data, captionId }: { data: LeagueResponse; captionId: string }) {
  const [full, setFull] = useState(false);
  const rows = full ? data.table : data.table.slice(0, TABLE_PREVIEW);
  const num = "px-1.5 py-2 text-right tabular-nums sm:px-2";
  return (
    <div>
      <table className="league-table w-full text-[13.5px]" aria-describedby={data.zones.length ? `${captionId}-key` : undefined}>
        <caption id={captionId} className="sr-only">
          {data.name} {data.tableTitle ? `${data.tableTitle.toLowerCase()} ` : ""}table{data.season ? `, ${data.season}` : ""}
        </caption>
        <thead>
          <tr className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-faint">
            <th scope="col" className="w-9 py-2 pl-3 text-left">
              <abbr title="Position" className="no-underline">
                #
              </abbr>
            </th>
            <th scope="col" className="py-2 pl-1 text-left">
              Team
            </th>
            {[
              // Fixed widths, so the team column takes the rest of the room.
              ["P", "Played", "w-9 sm:w-11"],
              ["W", "Won", "w-11 max-sm:hidden"],
              ["D", "Drawn", "w-11 max-sm:hidden"],
              ["L", "Lost", "w-11 max-sm:hidden"],
              ["GD", "Goal difference", "w-11 sm:w-12"],
              ["Pts", "Points", "w-12 pr-3 sm:w-14 sm:pr-3"],
            ].map(([short, long, cls]) => (
              <th key={short} scope="col" className={`${num} ${cls}`}>
                <abbr title={long} className="no-underline">
                  {short}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r: TableRow) => (
            <tr key={r.teamId} className="league-row" data-zone-mark={r.zone} style={r.zone ? ({ ["--zone" as string]: ZONE_COLOUR[r.zone] } as CSSProperties) : undefined}>
              <td className="league-row__pos py-2 pl-3 tabular-nums text-muted">
                {r.rank}
                {r.note ? <span className="sr-only"> ({r.note})</span> : null}
              </td>
              <th scope="row" className="max-w-0 py-2 pl-1 text-left font-normal">
                <span className="flex min-w-0 items-center gap-2.5">
                  <Crest src={r.logo} />
                  <span className="truncate text-ink">{r.team}</span>
                </span>
              </th>
              <td className={`${num} text-muted`}>{r.played}</td>
              <td className={`${num} text-muted max-sm:hidden`}>{r.won}</td>
              <td className={`${num} text-muted max-sm:hidden`}>{r.drawn}</td>
              <td className={`${num} text-muted max-sm:hidden`}>{r.lost}</td>
              <td className={`${num} text-muted`}>{r.gd > 0 ? `+${r.gd}` : r.gd < 0 ? `−${Math.abs(r.gd)}` : "0"}</td>
              <td className={`${num} pr-3 font-display text-[14.5px] font-semibold text-ink sm:pr-3`}>{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        {data.zones.length ? (
          <ul id={`${captionId}-key`} className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-muted" aria-label="Key">
            {data.zones.map((z) => (
              <li key={z.zone} className="inline-flex items-center gap-1.5">
                <span className="league-key" style={{ ["--zone" as string]: ZONE_COLOUR[z.zone] } as CSSProperties} aria-hidden />
                {z.label}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        {data.table.length > TABLE_PREVIEW ? (
          <button type="button" onClick={() => setFull((f) => !f)} aria-expanded={full} className="pill group">
            {full ? "Show top 10" : "Show full table"}
            <ChevronDownIcon className={`size-4 transition-transform duration-300 ${full ? "rotate-180" : ""}`} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

// ---------- leaders ----------

function LeaderList({ title, rows, unit }: { title: string; rows: LeaderRow[]; unit: [string, string] }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-[16px] border border-line bg-surface-2/50 px-4 pb-2 pt-3.5">
      <h3 id={id} className="mb-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-muted">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="py-2 text-[13px] text-faint">Not available right now.</p>
      ) : (
        <ol className="divide-y divide-line">
          {rows.map((p, i) => (
            <li key={`${p.name}-${i}`} className="flex items-center gap-3 py-1.5" aria-label={`${p.rank}. ${p.name}, ${p.team}: ${p.value} ${p.value === 1 ? unit[0] : unit[1]}`}>
              <span className="w-4 shrink-0 text-right text-[12px] tabular-nums text-faint" aria-hidden>
                {p.rank}
              </span>
              <Crest src={p.logo} />
              <span className="min-w-0 flex-1" aria-hidden>
                <span className="block truncate text-[13.5px] text-ink">{p.name}</span>
                <span className="block truncate text-[12px] text-muted">{p.team}</span>
              </span>
              <span className={`shrink-0 font-display text-[17px] font-semibold tabular-nums ${i === 0 ? "text-football" : "text-ink"}`} aria-hidden>
                {p.value}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// ---------- the section ----------

function Loading() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]" aria-hidden>
      <div className="space-y-2">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="shimmer h-9 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
        {[0, 1, 2].map((i) => (
          <div key={i} className="shimmer h-44 rounded-[16px]" />
        ))}
      </div>
    </div>
  );
}

export function Leagues({ refreshKey }: { refreshKey?: number | null }) {
  const headingId = useId();
  const captionId = useId();
  const [comp, setComp] = useState<string>(COMPETITIONS[0].id);
  const { data, error, retry } = useLeague(comp, refreshKey);

  // The last competition you looked at, remembered in this browser.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && COMPETITIONS.some((c) => c.id === saved)) setComp(saved);
    } catch {
      // storage blocked: start with the Premier League
    }
  }, []);

  const choose = (id: string) => {
    setComp(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // fine, it just won't be remembered
    }
  };

  return (
    <section data-zone="leagues" className="mb-12 rounded-[22px] border border-line bg-surface/70 p-4 sm:p-6" aria-labelledby={headingId}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="font-display text-[20px] font-semibold tracking-tight">
          Leagues
        </h2>
        {data ? (
          <span className="text-[12.5px] text-muted">
            {data.tableTitle ? `${data.tableTitle} · ` : ""}
            {data.season ? `${data.season} season` : ""}
          </span>
        ) : null}
      </div>
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Choose a competition">
        {COMPETITIONS.map((c) => (
          <button key={c.id} type="button" onClick={() => choose(c.id)} aria-pressed={comp === c.id} className="pill">
            {c.name}
          </button>
        ))}
      </div>

      {!data ? (
        error ? (
          <div className="article-note" role="status">
            <span className="article-note__icon" aria-hidden>
              <AlertIcon className="size-5" />
            </span>
            <div className="space-y-1">
              <p className="font-semibold text-ink">Couldn&apos;t load this table</p>
              <p>{error}</p>
              <button type="button" onClick={retry} className="pill mt-2">
                Try again
              </button>
            </div>
          </div>
        ) : (
          <Loading />
        )
      ) : (
        <div key={comp} className="fade-in grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8">
          <div className="min-w-0">
            {data.table.length ? <Table key={comp} data={data} captionId={captionId} /> : <p className="text-[14px] text-muted">The table isn&apos;t available right now.</p>}
          </div>
          <div className="grid content-start gap-4 sm:grid-cols-3 lg:grid-cols-1">
            {LEADERS.map((l) => (
              <LeaderList key={l.kind} title={l.title} rows={data.leaders[l.kind]} unit={l.unit} />
            ))}
          </div>
        </div>
      )}

      <p className="mt-5 border-t border-line pt-4 text-[12.5px] text-faint">
        Data: ESPN{data?.errors.length ? ` · some parts didn't load (${data.errors.join("; ")})` : ""} ·{" "}
        <a
          href={data?.link ?? `https://www.espn.com/soccer/table/_/league/${comp}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-muted underline-offset-2 hover:text-[var(--accent)] hover:underline"
        >
          Full table on ESPN
          <ExternalIcon className="size-3" />
        </a>
      </p>
    </section>
  );
}
