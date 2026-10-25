"use client";

// The match sheet: tap any match card and everything about the match opens inside Pulse.
// - At the top: both crests, the score (or the kick-off time and a countdown), the live clock, HT or FT,
//   and the ground.
// - Summary: goals, cards and substitutions on a two-sided timeline, plus ESPN's match report with its
//   key points once it's over. Before kick-off: recent form, league positions and past meetings.
// - Lineups: both teams on one pitch (away team in the top half, home team in the bottom half, each formation
//   labelled), then both benches (with when each sub came on).
// - Stats: possession, shots, corners and more as bars from the centre.
// While the match is live it updates every 30 seconds (see useMatchDetail.ts). Esc closes it.
// Cmd/Ctrl-click (or long-press on a phone) on a match card still opens ESPN's own page.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type SyntheticEvent } from "react";
import { countdown, dayLabel, kickoff, ordinal } from "@/lib/format";
import { accentStyle } from "@/lib/sections";
import { COMPETITIONS } from "@/lib/sources";
import type { FormGame, Lineup, LineupPlayer, Match, MatchDetail, MatchDetailTeam, MatchEvent, MatchStat, MatchTeam } from "@/lib/types";
import { useMatchDetail } from "@/lib/useMatchDetail";
import { InBrief, StoryText } from "./ArticleBody";
import { AlertIcon, BallIcon, CardIcon, CloseIcon, ExternalIcon, PinIcon, SwapIcon } from "./Icons";
import { Kbd, Sheet, useCloseAfterAnimation, useScrollLock } from "./Sheet";

const COMP_SHORT: Record<string, string> = Object.fromEntries(COMPETITIONS.map((c) => [c.id, c.short]));

// ---------- opening and closing ----------

export type OpenMatch = (match: Match) => void;
const MatchSheetContext = createContext<OpenMatch>(() => {});
export const MatchSheetProvider = MatchSheetContext.Provider;

/** Match cards call this to open the sheet. */
export function useOpenMatch(): OpenMatch {
  return useContext(MatchSheetContext);
}

export interface MatchSheetState {
  match: Match;
  closing: boolean;
}

export function useMatchSheetState(reducedMotion: boolean) {
  const [state, setState] = useState<MatchSheetState | null>(null);
  const originRef = useRef<HTMLElement | null>(null);
  const restoreRef = useRef<string | null>(null);

  const open = useCallback<OpenMatch>((match) => {
    originRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    restoreRef.current = null;
    setState({ match, closing: false });
  }, []);

  const close = useCallback(() => {
    setState((s) => {
      if (!s || s.closing) return s;
      restoreRef.current = s.match.id;
      return { ...s, closing: true };
    });
  }, []);

  useCloseAfterAnimation(!!state?.closing, reducedMotion, () => setState(null));
  useScrollLock(!!state);

  // Once it's gone, put keyboard focus back on the match card you opened.
  useEffect(() => {
    if (state || restoreRef.current === null) return;
    const id = restoreRef.current;
    restoreRef.current = null;
    const origin = originRef.current;
    // Safari doesn't focus links when they're clicked, so the card may not be what had focus.
    if (origin?.isConnected && origin.closest<HTMLElement>("[data-match-id]")?.dataset.matchId === id) {
      origin.focus();
      return;
    }
    const card = document.querySelector<HTMLElement>(`[data-match-id="${CSS.escape(id)}"]`);
    (card ?? (origin?.isConnected ? origin : null))?.focus();
  }, [state]);

  return { state, open, close };
}

// ---------- small pieces ----------

/** Crests use ESPN's dark-background version; if a team hasn't got one, fall back to the normal crest. */
export function lightCrest(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (img.src.includes("/500-dark/")) img.src = img.src.replace("/500-dark/", "/500/");
}

function Crest({ team, size = "size-12" }: { team: MatchTeam; size?: string }) {
  return team.logo ? (
    // eslint-disable-next-line @next/next/no-img-element -- ESPN team crest
    <img src={team.logo} alt="" className={`${size} shrink-0 object-contain`} referrerPolicy="no-referrer" onError={lightCrest} />
  ) : (
    <span className={`${size} shrink-0 rounded-full bg-surface-3`} aria-hidden />
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">{children}</h3>;
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[14px] border border-dashed border-line-2 bg-surface-2/60 px-4 py-3.5 text-[14px] leading-relaxed text-muted">{children}</p>;
}

// ---------- header ----------

function MatchHeader({ m, d, now }: { m: Match; d?: MatchDetail; now: number }) {
  const state = d?.state ?? m.state;
  const home = d?.home ?? m.home;
  const away = d?.away ?? m.away;
  const status = d?.statusText ?? m.detail;
  const clock = d ? d.clock : m.clock;
  const calledOff = d?.calledOff ?? m.calledOff;
  const date = d?.date ?? m.date;
  const venue = d ? [d.venue, d.city].filter(Boolean).join(", ") : m.venue;
  const live = state === "in";

  let centre: React.ReactNode;
  if (state === "pre" || (calledOff && home.score === null)) {
    centre = (
      <>
        <span className="font-display text-[30px] font-semibold tabular-nums leading-none text-ink sm:text-[34px]">
          {new Date(date).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
        </span>
        <span className="mt-2 text-[12.5px] text-muted">{dayLabel(date, now)}</span>
      </>
    );
  } else {
    centre = (
      <>
        <span className="font-display text-[38px] font-semibold tabular-nums leading-none text-ink sm:text-[44px]">
          {home.score ?? "–"}
          <span className="mx-2 text-faint">–</span>
          {away.score ?? "–"}
        </span>
        <span className={`mt-2 inline-flex items-center gap-2 text-[13px] font-semibold ${live ? "text-live" : "text-muted"}`}>
          {live ? <span className="ping" aria-hidden /> : null}
          {live ? status || (clock && clock !== "0'" ? clock : "LIVE") : status || "FT"}
        </span>
      </>
    );
  }

  return (
    <div className="px-4 pb-5 pt-4 sm:px-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
        <div className="flex min-w-0 flex-col items-center gap-2 text-center">
          <Crest team={home} />
          <span className={`max-w-full text-balance text-[15px] font-semibold leading-tight ${state === "post" && home.winner === false ? "text-muted" : "text-ink"}`}>{home.name}</span>
        </div>
        <div className="flex min-w-[96px] flex-col items-center pt-2 text-center" aria-live="polite">
          {centre}
        </div>
        <div className="flex min-w-0 flex-col items-center gap-2 text-center">
          <Crest team={away} />
          <span className={`max-w-full text-balance text-[15px] font-semibold leading-tight ${state === "post" && away.winner === false ? "text-muted" : "text-ink"}`}>{away.name}</span>
        </div>
      </div>
      <div className="mt-4 flex flex-col items-center gap-1.5 text-center text-[13px] text-muted">
        {state === "pre" && !calledOff ? <span className="font-semibold text-football">{countdown(date, now)}</span> : null}
        {calledOff ? <span className="font-semibold text-down">{status}</span> : null}
        {state !== "pre" ? <span>{kickoff(date, now)}</span> : null}
        {venue ? (
          <span className="inline-flex items-center gap-1.5">
            <PinIcon className="size-3.5 text-faint" />
            {venue}
          </span>
        ) : null}
      </div>
    </div>
  );
}

// ---------- summary: timeline ----------

function EventIcon({ e }: { e: MatchEvent }) {
  if (e.kind === "goal" || e.kind === "penalty") return <BallIcon className="size-4 text-football" />;
  if (e.kind === "own-goal") return <BallIcon className="size-4 text-down" />;
  if (e.kind === "missed-penalty") return <BallIcon className="size-4 text-faint" />;
  if (e.kind === "yellow") return <CardIcon className="size-4 text-[#ffd84a]" />;
  if (e.kind === "red") return <CardIcon className="size-4 text-live" />;
  if (e.kind === "second-yellow")
    return (
      <span className="relative inline-block size-4">
        <CardIcon className="absolute -left-0.5 size-4 text-[#ffd84a]" />
        <CardIcon className="absolute left-1 size-4 text-live" />
      </span>
    );
  return <SwapIcon className="size-4 text-football" />;
}

function eventText(e: MatchEvent): { main: string; sub?: string } {
  switch (e.kind) {
    case "goal":
      return { main: e.player ?? "Goal", sub: e.assist ? `Assist: ${e.assist}` : undefined };
    case "penalty":
      return { main: e.player ?? "Penalty", sub: "Penalty" };
    case "own-goal":
      return { main: e.player ?? "Own goal", sub: "Own goal" };
    case "missed-penalty":
      return { main: e.player ?? "Penalty", sub: "Missed penalty" };
    case "yellow":
      return { main: e.player ?? "Yellow card" };
    case "red":
      return { main: e.player ?? "Red card", sub: "Red card" };
    case "second-yellow":
      return { main: e.player ?? "Red card", sub: "Second yellow" };
    case "sub":
      return { main: e.playerIn ?? "Substitution", sub: e.playerOut ? `Off: ${e.playerOut}` : undefined };
    default:
      return { main: "" };
  }
}

function eventLabel(e: MatchEvent, team: string): string {
  const t = eventText(e);
  const what = { goal: "Goal", penalty: "Penalty goal", "own-goal": "Own goal", "missed-penalty": "Missed penalty", yellow: "Yellow card", red: "Red card", "second-yellow": "Second yellow card", sub: "Substitution" }[e.kind as string] ?? "";
  return `${e.minute} ${what}, ${team}: ${t.main}${t.sub && e.kind !== "own-goal" && e.kind !== "penalty" ? `, ${t.sub}` : ""}${e.score ? `. ${e.score}` : ""}`;
}

function Timeline({ d }: { d: MatchDetail }) {
  if (d.events.length === 0) return <Notice>{d.state === "in" ? "Nothing to report yet. This updates every 30 seconds." : "No goals or cards were recorded for this match."}</Notice>;
  let score = "0-0";
  return (
    <ol className="timeline">
      {d.events.map((e, i) => {
        if (e.score) score = e.score;
        if (e.side === null) {
          const label = e.kind === "ht" ? "Half-time" : e.kind === "et" ? "Extra time" : e.minute === "FT" ? "Full time" : e.minute;
          return (
            <li key={i} className="timeline__marker">
              <span>
                {label}
                {e.kind !== "et" ? <span className="ml-2 tabular-nums text-ink">{score.replace("-", " – ")}</span> : null}
              </span>
            </li>
          );
        }
        const t = eventText(e);
        const team = e.side === "home" ? d.home.name : d.away.name;
        const goal = e.kind === "goal" || e.kind === "penalty" || e.kind === "own-goal";
        const body = (
          <span className={`timeline__event ${e.side === "home" ? "timeline__event--home" : ""}`}>
            <EventIcon e={e} />
            <span className="min-w-0">
              <span className={`block truncate ${goal ? "font-semibold text-ink" : "text-ink/90"}`}>
                {t.main}
                {goal && e.score ? <span className="ml-1.5 font-normal tabular-nums text-muted">{e.score.replace("-", "–")}</span> : null}
              </span>
              {t.sub ? <span className="block truncate text-[12px] text-muted">{t.sub}</span> : null}
            </span>
          </span>
        );
        return (
          <li key={i} className="timeline__row" aria-label={eventLabel(e, team)}>
            <span aria-hidden className="min-w-0">{e.side === "home" ? body : null}</span>
            <span aria-hidden className="timeline__minute">{e.minute}</span>
            <span aria-hidden className="min-w-0">{e.side === "away" ? body : null}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- summary before kick-off: form, table, head-to-head ----------

function FormChips({ form }: { form: FormGame[] }) {
  if (form.length === 0) return <span className="text-[13px] text-faint">No recent games</span>;
  return (
    <span className="flex gap-1.5">
      {form.map((g, i) => {
        const where = g.homeAway === "home" ? "v" : "at";
        const word = g.result === "W" ? "Won" : g.result === "D" ? "Drew" : "Lost";
        const label = `${word} ${g.score} ${where} ${g.opponent}${g.competition ? ` (${g.competition})` : ""}`;
        return (
          <span key={i} className={`form-chip form-chip--${g.result}`} title={label} aria-label={label}>
            {g.result}
          </span>
        );
      })}
    </span>
  );
}

function TeamFacts({ team }: { team: MatchDetailTeam }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Crest team={team} size="size-7" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14.5px] font-semibold text-ink">{team.name}</p>
        {team.rank ? (
          <p className="text-[12.5px] text-muted">
            {ordinal(team.rank)} in the table · {team.points} pts{team.played ? ` from ${team.played}` : ""}
          </p>
        ) : null}
      </div>
      <FormChips form={team.form} />
    </div>
  );
}

function PreMatch({ d, now }: { d: MatchDetail; now: number }) {
  const h2h = d.headToHead;
  const lineupsOut = !!(d.lineups.home || d.lineups.away);
  return (
    <div className="space-y-7">
      {d.calledOff ? <Notice>This match has been {d.statusText.toLowerCase()}.</Notice> : null}
      <section>
        <SectionTitle>Form and table</SectionTitle>
        <div className="divide-y divide-line rounded-[14px] border border-line bg-surface-2/50 px-3.5">
          <TeamFacts team={d.home} />
          <TeamFacts team={d.away} />
        </div>
        <p className="mt-2 text-[12px] text-faint">Last five games in all competitions, latest on the right.</p>
      </section>
      {h2h.games.length > 0 ? (
        <section>
          <SectionTitle>Last meetings</SectionTitle>
          {h2h.summary ? <p className="mb-2 text-[13.5px] text-muted">{h2h.summary}</p> : null}
          <ul className="divide-y divide-line rounded-[14px] border border-line bg-surface-2/50 px-3.5 text-[14px]">
            {h2h.games.map((g) => (
              <li key={g.date} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-2.5">
                <span className="truncate text-right text-ink">{g.home}</span>
                <span className="font-display font-semibold tabular-nums text-ink">
                  {g.homeScore} – {g.awayScore}
                </span>
                <span className="truncate text-ink">{g.away}</span>
                <span className="col-span-3 -mt-1.5 text-center text-[12px] text-faint">
                  {new Date(g.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                  {g.competition ? ` · ${g.competition}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {!lineupsOut && !d.calledOff ? (
        <Notice>
          Lineups usually appear about an hour before kick-off
          {Date.parse(d.date) - now > 70 * 60_000
            ? ` (around ${new Date(Date.parse(d.date) - 60 * 60_000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })})`
            : ""}
          . This page checks for them by itself.
        </Notice>
      ) : null}
    </div>
  );
}

// ---------- lineups ----------

function PlayerBadges({ p }: { p: LineupPlayer }) {
  const items: React.ReactNode[] = [];
  for (let i = 0; i < p.goals; i++) items.push(<BallIcon key={`g${i}`} className="size-3 text-football" />);
  for (let i = 0; i < p.ownGoals; i++) items.push(<BallIcon key={`o${i}`} className="size-3 text-down" />);
  if (p.red) items.push(<CardIcon key="r" className="size-3 text-live" />);
  else if (p.yellow) items.push(<CardIcon key="y" className="size-3 text-[#ffd84a]" />);
  if (p.subOut) items.push(<SwapIcon key="s" className="size-3 text-muted" />);
  return items.length ? <span className="player__badges">{items}</span> : null;
}

function playerLabel(p: LineupPlayer): string {
  const bits = [p.number ? `${p.number} ${p.name}` : p.name];
  if (p.goals) bits.push(p.goals === 1 ? "scored" : `scored ${p.goals}`);
  if (p.ownGoals) bits.push("own goal");
  if (p.red) bits.push("sent off");
  else if (p.yellow) bits.push("booked");
  if (p.subOut) bits.push(`off ${p.subOut}`);
  if (p.subIn) bits.push(`on ${p.subIn}`);
  return bits.join(", ");
}

function PitchRow({ row }: { row: LineupPlayer[] }) {
  return (
    <ul className="pitch__row">
      {row.map((p) => (
        <li key={`${p.number}-${p.name}`} className="player" aria-label={playerLabel(p)} title={p.name}>
          <span className="player__num" aria-hidden>
            {p.number ?? ""}
            <PlayerBadges p={p} />
          </span>
          <span className="player__name" aria-hidden>
            {p.short}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "Chelsea · 3-4-2-1" with the crest, at the top and bottom edges of the pitch. */
function PitchLabel({ team, lineup }: { team: MatchDetailTeam; lineup?: Lineup }) {
  return (
    <div className="pitch__label">
      <Crest team={team} size="size-5" />
      <span className="truncate font-semibold text-ink">{team.name}</span>
      {lineup?.formation ? <span className="shrink-0 tabular-nums text-muted">{lineup.formation}</span> : null}
    </div>
  );
}

/**
 * Both teams on one pitch: the away team in the top half (goalkeeper at the top), the home team in the bottom
 * half (goalkeeper at the bottom), each attacking towards the halfway line. A team whose shape can't be drawn
 * gets a short note in its half and is listed under the pitch instead.
 */
function Pitch({ d }: { d: MatchDetail }) {
  const home = d.lineups.home;
  const away = d.lineups.away;
  const note = (team: MatchDetailTeam, lineup?: Lineup) => (
    <p className="pitch__note">{lineup ? `${team.name}'s formation can't be drawn: their lineup is listed below.` : `${team.name}'s lineup isn't out yet.`}</p>
  );
  return (
    <div className="pitch" role="group" aria-label={`Lineups on the pitch: ${d.away.name} at the top, ${d.home.name} at the bottom`}>
      <div className="pitch__lines" aria-hidden>
        <span className="pitch__box pitch__box--top" />
        <span className="pitch__box pitch__box--bottom" />
      </div>
      <section className="pitch__half pitch__half--away" aria-label={`${d.away.name}${away?.formation ? `, ${away.formation}` : ""}`}>
        <PitchLabel team={d.away} lineup={away} />
        <div className="pitch__rows">
          {/* Attacking downwards: goalkeeper first, and each line mirrored (their left is on our right). */}
          {away?.rows ? away.rows.map((row, i) => <PitchRow key={i} row={[...row].reverse()} />) : note(d.away, away)}
        </div>
      </section>
      <section className="pitch__half pitch__half--home" aria-label={`${d.home.name}${home?.formation ? `, ${home.formation}` : ""}`}>
        <div className="pitch__rows">
          {/* Attacking upwards: forwards first, goalkeeper last. */}
          {home?.rows ? [...home.rows].reverse().map((row, i) => <PitchRow key={i} row={row} />) : note(d.home, home)}
        </div>
        <PitchLabel team={d.home} lineup={home} />
      </section>
    </div>
  );
}

const LINES: { line: NonNullable<LineupPlayer["line"]>; label: string }[] = [
  { line: "GK", label: "Goalkeeper" },
  { line: "DEF", label: "Defenders" },
  { line: "MID", label: "Midfielders" },
  { line: "FWD", label: "Forwards" },
];

/** A team's starting eleven as lists (goalkeeper, defenders, midfielders, forwards), when the pitch can't show it. */
function GroupedEleven({ team, lineup }: { team: MatchDetailTeam; lineup: Lineup }) {
  const groups = LINES.map((g) => ({ ...g, players: lineup.starters.filter((p) => p.line === g.line) })).filter((g) => g.players.length > 0);
  const other = lineup.starters.filter((p) => !p.line);
  if (other.length) groups.push({ line: "FWD", label: groups.length ? "Others" : "Starting eleven", players: other });
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-[13.5px] font-semibold text-ink">
        <Crest team={team} size="size-5" />
        <span className="truncate">{team.name}</span>
        {lineup.formation ? <span className="font-normal tabular-nums text-muted">{lineup.formation}</span> : null}
      </h3>
      <div className="space-y-3">
        {groups.map((g) => (
          <div key={g.label}>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-faint">{g.label}</p>
            <ul className="divide-y divide-line">
              {g.players.map((p) => (
                <PlayerRow key={`${p.number}-${p.name}`} p={p} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Bench({ team, lineup }: { team: MatchDetailTeam; lineup?: Lineup }) {
  return (
    <section>
      <h3 className="mb-1 flex items-center gap-2 text-[13.5px] font-semibold text-ink">
        <Crest team={team} size="size-5" />
        <span className="truncate">{team.name}</span>
      </h3>
      {!lineup ? (
        <p className="py-2 text-[13.5px] text-faint">Not out yet.</p>
      ) : lineup.bench.length === 0 ? (
        <p className="py-2 text-[13.5px] text-faint">None listed.</p>
      ) : (
        <ul className="divide-y divide-line">
          {lineup.bench.map((p) => (
            <PlayerRow key={`${p.number}-${p.name}`} p={p} bench />
          ))}
        </ul>
      )}
    </section>
  );
}

function PlayerRow({ p, bench }: { p: LineupPlayer; bench?: boolean }) {
  return (
    <li className="flex items-center gap-3 py-2" aria-label={playerLabel(p)}>
      <span className="w-6 shrink-0 text-right font-mono text-[12.5px] tabular-nums text-faint" aria-hidden>
        {p.number}
      </span>
      <span className={`min-w-0 flex-1 truncate text-[14px] ${bench && !p.subIn ? "text-muted" : "text-ink"}`} aria-hidden>
        {p.name}
        {p.position && p.position !== "SUB" ? <span className="ml-2 text-[12px] text-faint">{p.position}</span> : null}
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-[12.5px] text-muted" aria-hidden>
        <PlayerBadges p={{ ...p, subOut: undefined }} />
        {p.subIn ? (
          <span className="inline-flex items-center gap-1 text-football">
            <SwapIcon className="size-3.5" />
            {p.subIn}
          </span>
        ) : null}
        {p.subOut && !bench ? (
          <span className="inline-flex items-center gap-1">
            <SwapIcon className="size-3.5" />
            {p.subOut}
          </span>
        ) : null}
      </span>
    </li>
  );
}

/** Both lineups at once: one pitch with both teams, then both benches (side by side on a computer, stacked on a phone). */
function LineupView({ d, now }: { d: MatchDetail; now: number }) {
  const { home, away } = d.lineups;
  if (!home && !away) {
    return (
      <Notice>
        {d.state === "pre"
          ? `Lineups usually appear about an hour before kick-off${Date.parse(d.date) - now > 70 * 60_000 ? ` (around ${new Date(Date.parse(d.date) - 60 * 60_000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })})` : ""}. This page checks for them by itself.`
          : "ESPN hasn't published the lineups for this match."}
      </Notice>
    );
  }
  // Teams whose shape can't be drawn on the pitch are listed by line instead.
  const listed = ([
    ["away", d.away, away],
    ["home", d.home, home],
  ] as const).filter(([, , l]) => l && !l.rows);
  const drawable = !!(home?.rows || away?.rows);
  return (
    <div className="space-y-7">
      {drawable ? <Pitch d={d} /> : null}
      {listed.length ? (
        <div>
          {drawable ? null : <SectionTitle>Starting elevens</SectionTitle>}
          <div className="grid gap-6 sm:grid-cols-2">
            {listed.map(([side, team, lineup]) => (
              <GroupedEleven key={side} team={team} lineup={lineup!} />
            ))}
          </div>
        </div>
      ) : null}
      <div>
        <SectionTitle>Substitutes</SectionTitle>
        <div className="grid gap-6 sm:grid-cols-2">
          <Bench team={d.home} lineup={home} />
          <Bench team={d.away} lineup={away} />
        </div>
      </div>
    </div>
  );
}

// ---------- stats ----------

function StatRow({ s }: { s: MatchStat }) {
  const total = s.home + s.away;
  const h = total > 0 ? s.home / total : 0;
  const a = total > 0 ? s.away / total : 0;
  return (
    <li className="stat" aria-label={`${s.label}: ${s.homeText} to ${s.awayText}`}>
      <div className="stat__labels" aria-hidden>
        <span className={s.home > s.away ? "font-semibold text-ink" : ""}>{s.homeText}</span>
        <span className="text-muted">{s.label}</span>
        <span className={s.away > s.home ? "font-semibold text-ink" : ""}>{s.awayText}</span>
      </div>
      <div className="stat__bars" aria-hidden>
        <span className="stat__track stat__track--home">
          <span className={`stat__bar ${s.home >= s.away && s.home > 0 ? "stat__bar--lead" : ""}`} style={{ transform: `scaleX(${h})` } as CSSProperties} />
        </span>
        <span className="stat__track">
          <span className={`stat__bar ${s.away >= s.home && s.away > 0 ? "stat__bar--lead" : ""}`} style={{ transform: `scaleX(${a})` } as CSSProperties} />
        </span>
      </div>
    </li>
  );
}

function StatsView({ d }: { d: MatchDetail }) {
  if (d.stats.length === 0) return <Notice>No match stats yet.</Notice>;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-[13px] font-semibold text-ink">
        <span className="inline-flex min-w-0 items-center gap-2">
          <Crest team={d.home} size="size-5" />
          <span className="truncate">{d.home.name}</span>
        </span>
        <span className="inline-flex min-w-0 items-center gap-2">
          <span className="truncate">{d.away.name}</span>
          <Crest team={d.away} size="size-5" />
        </span>
      </div>
      <ul className="space-y-4">
        {d.stats.map((s) => (
          <StatRow key={s.label} s={s} />
        ))}
      </ul>
    </div>
  );
}

// ---------- the sheet ----------

type Tab = "summary" | "lineups" | "stats";

function Loading() {
  return (
    <div aria-hidden className="space-y-3 px-4 py-6 sm:px-6">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="shimmer h-10 rounded-xl" />
      ))}
    </div>
  );
}

export function MatchSheet({ state, now, onClose }: { state: MatchSheetState; now: number; onClose: () => void }) {
  const m = state.match;
  const { detail: d, error, retry } = useMatchDetail(m.competitionId, m.id, { state: m.state, date: m.date });
  const [tab, setTab] = useState<Tab>("summary");
  const started = (d?.state ?? m.state) !== "pre";
  const tabs: Tab[] = started ? ["summary", "lineups", "stats"] : ["summary", "lineups"];
  const shown = tabs.includes(tab) ? tab : "summary";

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

  const title = `${m.home.name} v ${m.away.name}`;
  const comp = COMP_SHORT[m.competitionId] ?? m.competition;

  return (
    <Sheet closing={state.closing} onClose={onClose} labelledBy="match-title" style={accentStyle("football")} wide>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 sm:px-6">
        <span className="chip">
          <span className="neon-dot size-1.5" aria-hidden />
          {comp}
        </span>
        <h2 id="match-title" className="min-w-0 flex-1 truncate text-[13px] text-muted">
          <span className="sr-only">{m.competition}: </span>
          {title}
        </h2>
        <button type="button" className="icon-btn size-9" onClick={onClose} aria-label="Close match (Esc)" title="Close (Esc)">
          <CloseIcon />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
        <MatchHeader m={m} d={d} now={now} />

        <div className="sticky top-0 z-10 border-y border-line bg-surface/95 px-4 py-2.5 backdrop-blur sm:px-6">
          <div className="seg" role="group" aria-label="Match sections">
            {tabs.map((t) => (
              <button key={t} type="button" aria-pressed={shown === t} onClick={() => setTab(t)}>
                {t === "summary" ? "Summary" : t === "lineups" ? "Lineups" : "Stats"}
              </button>
            ))}
          </div>
        </div>

        {!d ? (
          error ? (
            <div className="px-4 py-6 sm:px-6">
              <div className="article-note" role="status">
                <span className="article-note__icon" aria-hidden>
                  <AlertIcon className="size-5" />
                </span>
                <div className="space-y-1">
                  <p className="font-semibold text-ink">Couldn&apos;t load this match</p>
                  <p>{error}</p>
                  <button type="button" onClick={retry} className="pill mt-2">
                    Try again
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <Loading />
          )
        ) : (
          <div key={shown} className="fade-in px-4 py-6 sm:px-6">
            {shown === "summary" ? (
              started ? (
                <div className="space-y-8">
                  <section>
                    <SectionTitle>{d.state === "in" ? "So far" : "Key moments"}</SectionTitle>
                    <Timeline d={d} />
                  </section>
                  {d.recap ? (
                    <section className="space-y-5">
                      <div>
                        <SectionTitle>Match report</SectionTitle>
                        <p className="font-display text-[19px] font-semibold leading-snug text-ink">{d.recap.headline}</p>
                      </div>
                      <InBrief points={d.recap.keyPoints} caption="Key sentences picked from ESPN's match report automatically" />
                      <StoryText blocks={d.recap.blocks} label="Read the full report" />
                    </section>
                  ) : null}
                </div>
              ) : (
                <PreMatch d={d} now={now} />
              )
            ) : shown === "lineups" ? (
              <LineupView d={d} now={now} />
            ) : (
              <StatsView d={d} />
            )}
          </div>
        )}

        <p className="mx-4 border-t border-line py-4 text-[13px] text-muted sm:mx-6">
          Data: ESPN ·{" "}
          <a href={d?.link ?? m.link ?? "https://www.espn.com/soccer/"} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ink/90 underline-offset-2 hover:text-[var(--accent)] hover:underline">
            Full match page on ESPN
            <ExternalIcon className="size-3" />
          </a>
        </p>
      </div>

      <div className="hidden items-center gap-5 border-t border-line px-6 py-3 text-[12px] text-muted sm:flex">
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd> close
        </span>
        {(d?.state ?? m.state) === "in" ? <span>Updates every 30 seconds</span> : null}
      </div>
    </Sheet>
  );
}
