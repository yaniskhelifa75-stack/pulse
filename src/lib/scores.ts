// Live scores and fixtures from ESPN's free public scoreboard (the same data the claudinho tool reads).
// We ask for each day from 3 days ago to 6 days ahead, for each competition
// (ESPN's date-range option currently returns an error, so it's one request per day).

import { cached } from "./cache";
import { errorMessage, fetchJson } from "./http";
import { COMPETITIONS } from "./sources";
import type { Match, ScoresResponse } from "./types";

interface EspnCompetitor {
  homeAway: "home" | "away";
  score?: string;
  winner?: boolean;
  team: { displayName: string; shortDisplayName?: string; abbreviation?: string; logo?: string };
}

interface EspnEvent {
  id: string;
  date: string;
  status: { displayClock?: string; type: { state: "pre" | "in" | "post"; shortDetail?: string; detail?: string; description?: string } };
  competitions: { competitors: EspnCompetitor[]; venue?: { fullName?: string } }[];
  links?: { rel?: string[]; href?: string }[];
}

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

function toMatch(e: EspnEvent, comp: (typeof COMPETITIONS)[number]): Match | null {
  const c = e.competitions?.[0];
  const home = c?.competitors.find((t) => t.homeAway === "home");
  const away = c?.competitors.find((t) => t.homeAway === "away");
  if (!home || !away) return null;
  const state = e.status.type.state;
  const team = (t: EspnCompetitor) => ({
    name: t.team.shortDisplayName || t.team.displayName,
    short: t.team.abbreviation || t.team.displayName.slice(0, 3).toUpperCase(),
    logo: t.team.logo,
    score: state === "pre" ? null : (t.score ?? null),
    winner: t.winner,
  });
  const link = e.links?.find((l) => l.rel?.includes("summary"))?.href ?? e.links?.[0]?.href;
  return {
    id: e.id,
    competition: comp.name,
    competitionId: comp.id,
    date: e.date,
    state,
    detail: e.status.type.shortDetail || e.status.type.description || "",
    clock: state === "in" ? e.status.displayClock : undefined,
    home: team(home),
    away: team(away),
    link,
    venue: c.venue?.fullName,
  };
}

async function loadDay(comp: (typeof COMPETITIONS)[number], date: string, isNearToday: boolean): Promise<Match[]> {
  // Today/yesterday change during matches, so keep them for 1 minute. Other days rarely change.
  const ttl = isNearToday ? 60_000 : 15 * 60_000;
  return cached(`scores:${comp.id}:${date}`, ttl, async () => {
    const data = await fetchJson<{ events?: EspnEvent[] }>(
      `https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.id}/scoreboard?dates=${date}`,
    );
    return (data.events ?? []).map((e) => toMatch(e, comp)).filter((m): m is Match => m !== null);
  });
}

export async function getScores(): Promise<ScoresResponse> {
  const now = new Date();
  const days: { date: string; near: boolean }[] = [];
  for (let offset = -3; offset <= 6; offset++) {
    const d = new Date(now.getTime() + offset * 86_400_000);
    days.push({ date: ymd(d), near: offset === -1 || offset === 0 });
  }

  const jobs = COMPETITIONS.flatMap((comp) => days.map((day) => ({ comp, day })));
  const results = await Promise.allSettled(jobs.map(({ comp, day }) => loadDay(comp, day.date, day.near)));

  const errors = new Set<string>();
  const byId = new Map<string, Match>();
  results.forEach((r, i) => {
    if (r.status === "fulfilled") r.value.forEach((m) => byId.set(m.id, m));
    else errors.add(`${jobs[i].comp.name}: ${errorMessage(r.reason)}`);
  });

  const order = { in: 0, pre: 1, post: 2 } as const;
  const matches = [...byId.values()].sort((a, b) => {
    if (a.state !== b.state) return order[a.state] - order[b.state];
    // Live and upcoming: soonest first. Finished: most recent first.
    return a.state === "post" ? Date.parse(b.date) - Date.parse(a.date) : Date.parse(a.date) - Date.parse(b.date);
  });

  return { fetchedAt: new Date().toISOString(), source: "ESPN", matches, errors: [...errors] };
}
