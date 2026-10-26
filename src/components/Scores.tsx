"use client";

// Match cards, the scores strip on the overview, and the full scores list on the Football tab
// (Live now / Big matches / Upcoming / Recent results, by day, the biggest matches first: see
// src/lib/matchOrder.ts). Tapping a card opens the match sheet inside Pulse; Cmd/Ctrl-click or a long-press
// on a phone still opens ESPN's page.

import { useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { clockTime, kickoff } from "@/lib/format";
import { byPriority, groupByDay, inBigWindow, orderByDay } from "@/lib/matchOrder";
import { COMPETITIONS } from "@/lib/sources";
import type { Match, MatchIncident, MatchTeam, ScoresResponse } from "@/lib/types";
import { BallIcon, CardIcon, ChevronDownIcon } from "./Icons";
import { lightCrest, useOpenMatch } from "./MatchSheet";

const COMP_SHORT: Record<string, string> = Object.fromEntries(COMPETITIONS.map((c) => [c.id, c.short]));

function TeamLine({ team, state }: { team: MatchTeam; state: Match["state"] }) {
  const lost = state === "post" && team.winner === false;
  return (
    <div className="flex items-center gap-2.5">
      {team.logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- ESPN team crest
        <img src={team.logo} alt="" loading="lazy" className="size-6 shrink-0 object-contain" referrerPolicy="no-referrer" onError={lightCrest} />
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

function incidentText(i: MatchIncident): string {
  return `${i.player} ${i.minute}${i.kind === "own-goal" ? " (og)" : i.kind === "penalty" ? " (pen)" : ""}`;
}

/** "Penders 77' (og), Tel 87'" and any red cards, under a finished or live match. */
function Incidents({ list }: { list: MatchIncident[] }) {
  const goals = list.filter((i) => i.kind !== "red");
  const reds = list.filter((i) => i.kind === "red");
  if (list.length === 0) return null;
  return (
    <div className="mt-3 space-y-1 border-t border-line pt-2.5 text-[12px] text-muted">
      {goals.length ? (
        <p className="flex items-center gap-1.5">
          <BallIcon className="size-3.5 shrink-0 text-football" />
          <span className="truncate">{goals.map(incidentText).join(", ")}</span>
        </p>
      ) : null}
      {reds.length ? (
        <p className="flex items-center gap-1.5">
          <CardIcon className="size-3.5 shrink-0 text-live" />
          <span className="truncate">{reds.map(incidentText).join(", ")}</span>
        </p>
      ) : null}
    </div>
  );
}

function cardLabel(m: Match, now: number): string {
  const score = m.home.score !== null ? `${m.home.name} ${m.home.score}, ${m.away.name} ${m.away.score}` : `${m.home.name} v ${m.away.name}`;
  const when = m.state === "in" ? `live${m.clock ? `, ${m.clock}` : ""}` : m.state === "post" ? m.detail || "full time" : kickoff(m.date, now);
  return `${score}, ${m.competition}, ${when}. Open match details`;
}

/** `underDay`: the card sits under a day heading ("Today"), so it only needs the time. */
export function MatchCard({ match, now, index = 0, underDay = false }: { match: Match; now: number; index?: number; underDay?: boolean }) {
  const openMatch = useOpenMatch();
  const live = match.state === "in";
  const status = match.calledOff ? (
    <span className="font-semibold text-down">{match.detail}</span>
  ) : live ? (
    <span className="inline-flex items-center gap-2 font-semibold text-live">
      <span className="ping" aria-hidden />
      {match.detail || (match.clock && match.clock !== "0'" ? match.clock : "LIVE")}
    </span>
  ) : match.state === "post" ? (
    <span className="text-muted">
      {match.detail || "FT"}
      {underDay ? "" : ` · ${kickoff(match.date, now).replace(/ \d.*$/, "")}`}
    </span>
  ) : (
    <span className="text-muted">{underDay ? clockTime(match.date) : kickoff(match.date, now)}</span>
  );

  const style = {
    ["--accent" as string]: live ? "var(--color-live)" : "var(--color-football)",
    ["--i" as string]: Math.min(index, 10),
  } as CSSProperties;
  const cls = `card rise block w-full p-4 text-left ${live ? "card--live border-live/40" : ""}`;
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
      {match.incidents?.length ? <Incidents list={match.incidents} /> : null}
    </>
  );

  // A plain click or tap opens the match sheet; with Cmd/Ctrl/Shift (or middle-click) it's a normal link to ESPN.
  const onClick = (e: MouseEvent<HTMLElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    openMatch(match);
  };

  return match.link ? (
    <a href={match.link} target="_blank" rel="noopener noreferrer" onClick={onClick} className={cls} style={style} data-match-id={match.id} aria-haspopup="dialog" aria-label={cardLabel(match, now)}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls} style={style} data-match-id={match.id} aria-haspopup="dialog" aria-label={cardLabel(match, now)}>
      {body}
    </button>
  );
}

/** Big matches shown before "Show all" (and in the overview's strip): up to 6 coming up and 4 results. */
const BIG_PREVIEW = { pre: 6, post: 4 };
/** Cards in the overview's strip, besides live matches. */
const STRIP_SIZE = 15;

/**
 * What the compact strip shows: live matches first, then the big matches (top clubs: the next 7 days, then the
 * last 3 days' results), then the rest, upcoming then results, to fill 15 cards (keeping 2 places for results).
 * Within each part, days in time order and the biggest matches first.
 */
function stripMatches(matches: Match[], now: number): Match[] {
  const live = matches.filter((m) => m.state === "in").sort(byPriority);
  const big = matches.filter((m) => inBigWindow(m, now));
  const bigUp = orderByDay(big.filter((m) => m.state === "pre"), now).slice(0, BIG_PREVIEW.pre);
  const bigDone = orderByDay(big.filter((m) => m.state === "post"), now).slice(0, BIG_PREVIEW.post);
  const others = matches.filter((m) => m.state !== "in" && !inBigWindow(m, now));
  const restUp = orderByDay(others.filter((m) => m.state === "pre"), now);
  const restDone = orderByDay(others.filter((m) => m.state === "post"), now);
  const room = Math.max(0, STRIP_SIZE - bigUp.length - bigDone.length);
  const upShown = restUp.slice(0, Math.max(0, room - Math.min(2, restDone.length)));
  return [...live, ...bigUp, ...bigDone, ...upShown, ...restDone.slice(0, room - upShown.length)];
}

const ALL_COMPETITIONS = "Premier League, LaLiga, Serie A, Bundesliga, Ligue 1 or Champions League";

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
  const list = stripMatches(data.matches, now);
  if (list.length === 0) return <p className="text-[14px] text-muted">No {ALL_COMPETITIONS} matches in the last 7 days or the next 14.</p>;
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

// ---------- the Football tab: Live now / Big matches / Upcoming / Recent results ----------

const GROUP_PREVIEW = 8;

export type GroupId = "live" | "big" | "upcoming" | "results";

interface Group {
  id: GroupId;
  title: string;
  hint?: string;
  /** Parts shown one after the other, each split into days ("Coming up" and "Results" for Big matches). */
  parts: { label?: string; items: Match[]; preview: number }[];
}

function DayCards({ items, now, live }: { items: Match[]; now: number; live: boolean }) {
  return (
    <div className="space-y-5">
      {(live ? [{ day: "", items }] : groupByDay(items, now)).map((day, d) => (
        <div key={`${day.day}-${d}`}>
          {!live ? <h4 className="mb-2.5 text-[13px] font-semibold text-ink/90">{day.day}</h4> : null}
          <div className="grid grid-cols-1 gap-3 min-[460px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {day.items.map((m, i) => (
              <MatchCard key={m.id} match={m} now={now} index={i} underDay={!live} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * The Football tab's matches. It can be shown in two parts that share one competition filter: `only` picks the
 * groups (Live now and Big matches at the top, Upcoming and Recent results lower down, with the Transfers tracker
 * in between), and `comp` / `onComp` let the page hold the filter. The chips only show where `filter` is on.
 */
export function ScoresPanel({
  data,
  now,
  error,
  only,
  comp: compProp,
  onComp,
  filter = true,
  emptyText,
}: {
  data: ScoresResponse | null;
  now: number;
  error?: string;
  only?: GroupId[];
  comp?: string;
  onComp?: (comp: string) => void;
  filter?: boolean;
  /** Said when none of `only`'s groups has a match (instead of "No matches in the last 7 days or the next 14"). */
  emptyText?: string;
}) {
  const [ownComp, setOwnComp] = useState<string>("all");
  const comp = compProp ?? ownComp;
  const setComp = onComp ?? setOwnComp;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const filtered = useMemo(() => (data?.matches ?? []).filter((m) => comp === "all" || m.competitionId === comp), [data, comp]);

  const groups = useMemo((): Group[] => {
    const big = filtered.filter((m) => inBigWindow(m, now));
    const rest = filtered.filter((m) => m.state !== "in" && !inBigWindow(m, now));
    const list: Group[] = [
      { id: "live", title: "Live now", parts: [{ items: filtered.filter((m) => m.state === "in").sort(byPriority), preview: Infinity }] },
      {
        id: "big",
        title: "Big matches",
        hint: "the world's top clubs",
        parts: [
          { label: "Coming up · next 7 days", items: orderByDay(big.filter((m) => m.state === "pre"), now), preview: BIG_PREVIEW.pre },
          { label: "Results · last 3 days", items: orderByDay(big.filter((m) => m.state === "post"), now), preview: BIG_PREVIEW.post },
        ],
      },
      { id: "upcoming", title: "Upcoming", hint: "next 14 days", parts: [{ items: orderByDay(rest.filter((m) => m.state === "pre"), now), preview: GROUP_PREVIEW }] },
      { id: "results", title: "Recent results", hint: "last 7 days", parts: [{ items: orderByDay(rest.filter((m) => m.state === "post"), now), preview: GROUP_PREVIEW }] },
    ];
    return list
      .filter((g) => !only || only.includes(g.id))
      .map((g) => ({ ...g, parts: g.parts.filter((p) => p.items.length > 0) }))
      .filter((g) => g.parts.length > 0);
  }, [filtered, now, only]);

  if (!data) return filter ? <ScoresStrip data={null} now={now} error={error} /> : null;
  const compName = COMPETITIONS.find((c) => c.id === comp)?.name;

  return (
    <div>
      {filter ? (
        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Filter by competition">
          {[{ id: "all", name: "All competitions" }, ...COMPETITIONS].map((c) => (
            <button key={c.id} type="button" onClick={() => setComp(c.id)} aria-pressed={comp === c.id} className="pill">
              {c.name}
            </button>
          ))}
        </div>
      ) : null}
      {groups.length === 0 ? (
        <p className="text-[14px] text-muted">{emptyText ?? `No ${compName ?? ALL_COMPETITIONS} matches in the last 7 days or the next 14.`}</p>
      ) : (
        groups.map((g) => {
          const total = g.parts.reduce((n, p) => n + p.items.length, 0);
          const canExpand = g.parts.some((p) => p.items.length > p.preview);
          const open = !!expanded[g.id];
          return (
            <section key={`${comp}-${g.id}`} className="mb-9 last:mb-0" aria-labelledby={`scores-${g.id}`}>
              <h3 id={`scores-${g.id}`} className="mb-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
                {g.id === "live" ? <span className="ping" aria-hidden /> : null}
                {g.id === "big" ? <span className="neon-dot size-1.5" aria-hidden /> : null}
                <span className={g.id === "big" ? "text-football" : undefined}>{g.title}</span>
                <span className="font-normal normal-case tracking-normal text-faint">({total})</span>
                {g.hint ? <span className="font-normal normal-case tracking-normal text-faint">· {g.hint}</span> : null}
              </h3>
              <div className="space-y-6">
                {g.parts.map((p) => (
                  <div key={p.label ?? g.id}>
                    {p.label ? <p className="mb-3 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-faint">{p.label}</p> : null}
                    <DayCards items={open ? p.items : p.items.slice(0, p.preview)} now={now} live={g.id === "live"} />
                  </div>
                ))}
              </div>
              {canExpand ? (
                <button type="button" onClick={() => setExpanded((e) => ({ ...e, [g.id]: !open }))} aria-expanded={open} className="pill group mt-4">
                  {open ? "Show fewer" : `Show all ${total}`}
                  <ChevronDownIcon className={`size-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
                </button>
              ) : null}
            </section>
          );
        })
      )}
      {data.errors.length > 0 && filter ? <p className="mt-4 text-[12.5px] text-faint">Some matches couldn&apos;t be loaded: {data.errors.join("; ")}</p> : null}
    </div>
  );
}
