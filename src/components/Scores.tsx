"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { kickoff } from "@/lib/format";
import { COMPETITIONS } from "@/lib/sources";
import type { Match, MatchTeam, ScoresResponse } from "@/lib/types";
import { ChevronDownIcon } from "./Icons";

const COMP_SHORT: Record<string, string> = Object.fromEntries(COMPETITIONS.map((c) => [c.id, c.short]));

function TeamLine({ team, state }: { team: MatchTeam; state: Match["state"] }) {
  const lost = state === "post" && team.winner === false;
  return (
    <div className="flex items-center gap-2.5">
      {team.logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- ESPN team crest
        <img src={team.logo} alt="" loading="lazy" className="size-6 shrink-0 object-contain" referrerPolicy="no-referrer" />
      ) : (
        <span className="size-6 shrink-0 rounded-full bg-surface-3" aria-hidden />
      )}
      <span className={`min-w-0 flex-1 truncate text-[14px] ${lost ? "text-muted" : "text-ink"} ${team.winner ? "font-semibold" : ""}`}>
        {team.name}
      </span>
      <span className={`w-6 text-right font-display text-[17px] font-semibold tabular-nums ${lost ? "text-muted" : "text-ink"}`}>
        {team.score ?? ""}
      </span>
    </div>
  );
}

export function MatchCard({ match, now, index = 0 }: { match: Match; now: number; index?: number }) {
  const live = match.state === "in";
  const status = live ? (
    <span className="inline-flex items-center gap-2 font-semibold text-live">
      <span className="ping" aria-hidden />
      {match.clock && match.clock !== "0'" ? match.clock : "LIVE"}
      <span className="sr-only">live</span>
    </span>
  ) : match.state === "post" ? (
    <span className="text-muted">
      {match.detail || "FT"} · {kickoff(match.date, now).replace(/ \d.*$/, "")}
    </span>
  ) : (
    <span className="text-muted">{kickoff(match.date, now)}</span>
  );

  const body = (
    <>
      <div className="mb-3 flex items-center justify-between gap-2 text-[11.5px]">
        <span className="font-semibold uppercase tracking-[0.12em] text-football">{COMP_SHORT[match.competitionId] ?? match.competition}</span>
        <span className="truncate">{status}</span>
      </div>
      <div className="space-y-2">
        <TeamLine team={match.home} state={match.state} />
        <TeamLine team={match.away} state={match.state} />
      </div>
    </>
  );

  const style = {
    ["--accent" as string]: live ? "var(--color-live)" : "var(--color-football)",
    ["--i" as string]: Math.min(index, 10),
  } as CSSProperties;
  const cls = `card rise block p-4 ${live ? "card--live border-live/40" : ""}`;

  return match.link ? (
    <a
      href={match.link}
      target="_blank"
      rel="noopener noreferrer"
      className={cls}
      style={style}
      aria-label={`${match.home.name} ${match.home.score ?? ""} ${match.away.name} ${match.away.score ?? ""}, ${match.competition}${live ? ", live" : ""}, open on ESPN`}
    >
      {body}
    </a>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

/** Pick what to show in the compact strip: live first, then the next fixtures, then the latest results. */
function stripMatches(matches: Match[]): Match[] {
  const live = matches.filter((m) => m.state === "in");
  const upcoming = matches.filter((m) => m.state === "pre").slice(0, 8);
  const results = matches.filter((m) => m.state === "post").slice(0, 6);
  return [...live, ...upcoming, ...results];
}

export function ScoresStrip({ data, now, error }: { data: ScoresResponse | null; now: number; error?: string }) {
  if (error && !data) return <p className="text-[14px] text-muted">Scores unavailable right now ({error}).</p>;
  if (!data) {
    return (
      <div className="flex gap-3 overflow-hidden" aria-hidden>
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="shimmer h-[118px] w-[228px] shrink-0 rounded-[18px]" />
        ))}
      </div>
    );
  }
  const list = stripMatches(data.matches);
  if (list.length === 0) return <p className="text-[14px] text-muted">No Premier League, LaLiga or Champions League matches in the next few days.</p>;
  return (
    <div className="scroll-thin -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 pt-1 sm:mx-0 sm:scroll-px-0 sm:px-0">
      {list.map((m, i) => (
        <div key={m.id} className="w-[228px] shrink-0 snap-start">
          <MatchCard match={m} now={now} index={i} />
        </div>
      ))}
    </div>
  );
}

/** Full scores view for the Football tab: filter by competition, grouped Live / Upcoming / Results. */
const GROUP_PREVIEW = 6;

export function ScoresPanel({ data, now, error }: { data: ScoresResponse | null; now: number; error?: string }) {
  const [comp, setComp] = useState<string>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const filtered = useMemo(() => (data?.matches ?? []).filter((m) => comp === "all" || m.competitionId === comp), [data, comp]);

  if (!data) return <ScoresStrip data={null} now={now} error={error} />;

  const groups: { title: string; items: Match[] }[] = [
    { title: "Live now", items: filtered.filter((m) => m.state === "in") },
    { title: "Upcoming", items: filtered.filter((m) => m.state === "pre") },
    { title: "Recent results", items: filtered.filter((m) => m.state === "post") },
  ].filter((g) => g.items.length > 0);

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by competition">
        {[{ id: "all", name: "All competitions" }, ...COMPETITIONS].map((c) => (
          <button key={c.id} type="button" onClick={() => setComp(c.id)} aria-pressed={comp === c.id} className="pill">
            {c.name}
          </button>
        ))}
      </div>
      {groups.length === 0 ? (
        <p className="text-[14px] text-muted">No matches for this competition in the last 3 days or the next 6.</p>
      ) : (
        groups.map((g) => {
          const open = expanded[g.title] || g.title === "Live now";
          const shown = open ? g.items : g.items.slice(0, GROUP_PREVIEW);
          return (
            <section key={`${comp}-${g.title}`} className="mb-8 last:mb-0">
              <h3 className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
                {g.title === "Live now" ? <span className="ping" aria-hidden /> : null}
                {g.title} <span className="font-normal normal-case tracking-normal text-faint">({g.items.length})</span>
              </h3>
              <div className="grid grid-cols-1 gap-3 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {shown.map((m, i) => (
                  <MatchCard key={m.id} match={m} now={now} index={i} />
                ))}
              </div>
              {g.items.length > GROUP_PREVIEW && g.title !== "Live now" ? (
                <button type="button" onClick={() => setExpanded((e) => ({ ...e, [g.title]: !open }))} aria-expanded={open} className="pill group mt-4">
                  {open ? "Show fewer" : `Show all ${g.items.length}`}
                  <ChevronDownIcon className={`size-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
                </button>
              ) : null}
            </section>
          );
        })
      )}
      {data.errors.length > 0 ? <p className="mt-4 text-[12.5px] text-faint">Some days couldn&apos;t be loaded: {data.errors.join("; ")}</p> : null}
    </div>
  );
}
