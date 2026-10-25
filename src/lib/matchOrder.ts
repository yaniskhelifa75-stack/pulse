// The order Pulse lists matches in ("the biggest matches first"). Safe to use in the browser.
// 1. Live matches first.
// 2. Then by how many of the world's top clubs are playing: both teams, then one, then neither
//    (top clubs = TOP_CLUBS in sources.ts plus each big league's current top 4).
// 3. Then by competition, in the order of COMPETITIONS in sources.ts: Premier League, LaLiga, Serie A,
//    Bundesliga, Ligue 1, Champions League.
// 4. Then by time: soonest first for upcoming matches, latest first for results.
// Lists that are split into days (Today, Tomorrow...) keep the days in time order and use this order within
// each day, so tonight's Clásico isn't pushed below next Saturday's games.

import { dayLabel } from "./format";
import { COMPETITIONS } from "./sources";
import type { Match } from "./types";

const DAY = 86_400_000;
const LEAGUE_ORDER = new Map(COMPETITIONS.map((c, i) => [c.id, i]));
const STATE_ORDER = { in: 0, pre: 1, post: 2 } as const;

/** How long the Big matches group looks ahead, and back. */
export const BIG_AHEAD_DAYS = 7;
export const BIG_BACK_DAYS = 3;

export function byPriority(a: Match, b: Match): number {
  if ((a.state === "in") !== (b.state === "in")) return a.state === "in" ? -1 : 1;
  const big = (b.big ?? 0) - (a.big ?? 0);
  if (big) return big;
  const league = (LEAGUE_ORDER.get(a.competitionId) ?? 99) - (LEAGUE_ORDER.get(b.competitionId) ?? 99);
  if (league) return league;
  if (a.state !== b.state) return STATE_ORDER[a.state] - STATE_ORDER[b.state];
  return a.state === "post" ? Date.parse(b.date) - Date.parse(a.date) : Date.parse(a.date) - Date.parse(b.date);
}

/** At least one of the world's top clubs is playing. */
export function isBig(m: Match): boolean {
  return (m.big ?? 0) > 0;
}

/** A top-club match in the Big matches window: kicking off in the next 7 days, or finished in the last 3. */
export function inBigWindow(m: Match, now: number): boolean {
  if (!isBig(m) || m.state === "in") return false;
  const t = Date.parse(m.date);
  return m.state === "pre" ? t - now <= BIG_AHEAD_DAYS * DAY : now - t <= BIG_BACK_DAYS * DAY;
}

/**
 * Matches of one kind (all upcoming, or all results) in display order: days in time order (soonest first for
 * upcoming, latest first for results), and the biggest matches first within each day.
 */
export function orderByDay(list: Match[], now: number): Match[] {
  const days = new Map<string, Match[]>();
  const time = (m: Match) => Date.parse(m.date);
  const sorted = [...list].sort((a, b) => (a.state === "post" ? time(b) - time(a) : time(a) - time(b)));
  for (const m of sorted) {
    const day = dayLabel(m.date, now);
    const items = days.get(day);
    if (items) items.push(m);
    else days.set(day, [m]);
  }
  return [...days.values()].flatMap((items) => items.sort(byPriority));
}

/** Splits matches (already in display order) into runs that share a day: "Today", "Tomorrow", "Sat 1 Nov"... */
export function groupByDay(list: Match[], now: number): { day: string; items: Match[] }[] {
  const out: { day: string; items: Match[] }[] = [];
  for (const m of list) {
    const day = dayLabel(m.date, now);
    const last = out[out.length - 1];
    if (last?.day === day) last.items.push(m);
    else out.push({ day, items: [m] });
  }
  return out;
}
