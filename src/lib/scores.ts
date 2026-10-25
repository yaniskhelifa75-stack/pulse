// Live scores and fixtures from ESPN's free public scoreboard (the same data the claudinho tool reads).
// Pulse shows the last 7 days and the next 14.
// - To keep requests down, each competition is asked for a whole month at a time
//   (scoreboard?dates=YYYYMM): usually 2 months x 6 competitions = 12 requests, kept for 10 minutes.
//   ESPN's calendar follows US Eastern time, so months are worked out in that time zone.
// - To keep live scores fresh, any competition/day with a match that is live, kicks off in the next
//   20 minutes or kicked off in the last 3 hours is also asked for on its own (scoreboard?dates=YYYYMMDD),
//   kept for 45 seconds, and laid over the month's data.
// - Each match is marked with how many of the world's top clubs are playing (`big`: 2, 1 or 0), so the page can
//   show the biggest matches first (see src/lib/matchOrder.ts and TOP_CLUBS in sources.ts).

import { cached } from "./cache";
import { darkCrest } from "./crest";
import { errorMessage, fetchJson } from "./http";
import { topClubIds } from "./league";
import { COMPETITIONS } from "./sources";
import type { Match, MatchIncident, MatchState, ScoresResponse } from "./types";

type Competition = (typeof COMPETITIONS)[number];

interface EspnCompetitor {
  homeAway: "home" | "away";
  score?: string;
  winner?: boolean;
  team: { id?: string; displayName: string; shortDisplayName?: string; abbreviation?: string; logo?: string };
}

interface EspnDetail {
  clock?: { displayValue?: string };
  team?: { id?: string };
  scoringPlay?: boolean;
  redCard?: boolean;
  ownGoal?: boolean;
  penaltyKick?: boolean;
  athletesInvolved?: { displayName?: string; shortName?: string }[];
}

export interface EspnStatus {
  displayClock?: string;
  type: { name?: string; state: MatchState; shortDetail?: string; detail?: string; description?: string };
}

interface EspnEvent {
  id: string;
  date: string;
  status: EspnStatus;
  competitions: { competitors: EspnCompetitor[]; venue?: { fullName?: string }; details?: EspnDetail[] }[];
  links?: { rel?: string[]; href?: string }[];
}

const DAY = 86_400_000;
const PAST_DAYS = 7;
const AHEAD_DAYS = 14;
const MONTH_TTL = 10 * 60_000;
const LIVE_DAY_TTL = 45_000;

/** Statuses for matches that won't be (or weren't) played to the end. */
const CALLED_OFF = /POSTPONED|CANCELED|CANCELLED|ABANDONED|SUSPENDED|FORFEIT/;

/**
 * A short status in plain words, never ESPN's US-time text ("10/25 - 4:00 PM EDT"). Empty before
 * kick-off and while the clock is running (the page shows the kick-off time or the clock instead).
 */
export function statusText(status: EspnStatus): string {
  const name = status.type.name ?? "";
  if (/HALFTIME/.test(name)) return "HT";
  if (/POSTPONED/.test(name)) return "Postponed";
  if (/CANCEL/.test(name)) return "Cancelled";
  if (/ABANDONED/.test(name)) return "Abandoned";
  if (/SUSPENDED/.test(name)) return "Suspended";
  if (/DELAYED/.test(name)) return "Delayed";
  if (/FORFEIT/.test(name)) return "Awarded";
  if (/FINAL_PEN|SHOOTOUT/.test(name) && status.type.state === "post") return "Pens";
  if (/AET|EXTRA_TIME/.test(name) && status.type.state === "post") return "AET";
  if (/PENALTY|SHOOTOUT/.test(name)) return "Penalties";
  if (status.type.state === "post") return "FT";
  return "";
}

export function isCalledOff(status: EspnStatus): boolean {
  return CALLED_OFF.test(status.type.name ?? "");
}

/** "M. Penders" -> "Penders", "Estêvão" stays as it is. */
export function surname(name: string | undefined): string {
  return (name ?? "").replace(/^(?:[A-Z]\.\s*)+/, "").trim();
}

function incidents(details: EspnDetail[] | undefined, homeId?: string): MatchIncident[] {
  const out: MatchIncident[] = [];
  for (const d of details ?? []) {
    if (!d.scoringPlay && !d.redCard) continue;
    const who = d.athletesInvolved?.[0];
    out.push({
      side: d.team?.id === homeId ? "home" : "away",
      kind: d.redCard ? "red" : d.ownGoal ? "own-goal" : d.penaltyKick ? "penalty" : "goal",
      minute: d.clock?.displayValue ?? "",
      player: surname(who?.shortName ?? who?.displayName) || "Unknown",
    });
  }
  return out;
}

function toMatch(e: EspnEvent, comp: Competition): Match | null {
  const c = e.competitions?.[0];
  const home = c?.competitors.find((t) => t.homeAway === "home");
  const away = c?.competitors.find((t) => t.homeAway === "away");
  if (!home || !away) return null;
  const state = e.status.type.state;
  const calledOff = isCalledOff(e.status);
  const team = (t: EspnCompetitor) => ({
    id: t.team.id,
    name: t.team.shortDisplayName || t.team.displayName,
    short: t.team.abbreviation || t.team.displayName.slice(0, 3).toUpperCase(),
    logo: darkCrest(t.team.logo),
    score: state === "pre" || calledOff ? null : (t.score ?? null),
    winner: t.winner,
  });
  const link = e.links?.find((l) => l.rel?.includes("summary"))?.href ?? e.links?.[0]?.href;
  return {
    id: e.id,
    competition: comp.name,
    competitionId: comp.id,
    date: e.date,
    state,
    detail: statusText(e.status),
    clock: state === "in" && !/HALFTIME/.test(e.status.type.name ?? "") ? e.status.displayClock : undefined,
    home: team(home),
    away: team(away),
    link,
    venue: c.venue?.fullName,
    calledOff: calledOff || undefined,
    incidents: state === "pre" ? undefined : incidents(c.details, home.team.id),
  };
}

// ---------- dates on ESPN's (US Eastern) calendar ----------

const eastern = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

/** "20261025" for the US Eastern calendar day that `t` falls on. */
function easternDay(t: number): string {
  return eastern.format(new Date(t)).replace(/-/g, "");
}

// ---------- loading ----------

function scoreboard(comp: Competition, dates: string): Promise<Match[]> {
  return fetchJson<{ events?: EspnEvent[] }>(
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.id}/scoreboard?dates=${dates}&limit=200`,
  ).then((data) => (data.events ?? []).map((e) => toMatch(e, comp)).filter((m): m is Match => m !== null));
}

function loadMonth(comp: Competition, month: string): Promise<Match[]> {
  return cached(`scores:${comp.id}:${month}`, MONTH_TTL, () => scoreboard(comp, month));
}

function loadLiveDay(comp: Competition, day: string): Promise<Match[]> {
  return cached(`scores:${comp.id}:${day}`, LIVE_DAY_TTL, () => scoreboard(comp, day));
}

/** Live, or kicking off within 20 minutes, or kicked off within the last 3 hours. */
function isHot(m: Match, now: number): boolean {
  if (m.calledOff) return false;
  if (m.state === "in") return true;
  const t = Date.parse(m.date);
  return t - now < 20 * 60_000 && now - t < 3 * 60 * 60_000;
}

export async function getScores(): Promise<ScoresResponse> {
  const now = Date.now();
  const from = now - PAST_DAYS * DAY;
  const to = now + AHEAD_DAYS * DAY;
  const months = new Set<string>();
  for (let t = from; t <= to + DAY; t += DAY) months.add(easternDay(Math.min(t, to)).slice(0, 6));

  const errors = new Set<string>();
  const byId = new Map<string, Match>();
  // The top clubs (fixed list plus each big league's current top 4) load alongside the scores.
  const top = topClubIds();

  const jobs = COMPETITIONS.flatMap((comp) => [...months].map((month) => ({ comp, month })));
  const results = await Promise.allSettled(jobs.map(({ comp, month }) => loadMonth(comp, month)));
  results.forEach((r, i) => {
    if (r.status === "fulfilled") r.value.forEach((m) => byId.set(m.id, m));
    else errors.add(`${jobs[i].comp.name}: ${errorMessage(r.reason)}`);
  });

  // Fresh data for the days with something happening now.
  const hot = new Map<string, { comp: Competition; day: string }>();
  for (const m of byId.values()) {
    if (!isHot(m, now)) continue;
    const comp = COMPETITIONS.find((c) => c.id === m.competitionId);
    const day = easternDay(Date.parse(m.date));
    if (comp) hot.set(`${comp.id}:${day}`, { comp, day });
  }
  const fresh = await Promise.allSettled([...hot.values()].map(({ comp, day }) => loadLiveDay(comp, day)));
  fresh.forEach((r) => {
    if (r.status === "fulfilled") r.value.forEach((m) => byId.set(m.id, m));
    // If the quick refresh fails, the month's (slightly older) data is still shown.
  });

  const topIds = await top;
  const isTop = (id: string | undefined) => (id && topIds.has(id) ? 1 : 0);
  const inWindow = [...byId.values()]
    .filter((m) => {
      const t = Date.parse(m.date);
      return m.state === "in" || (t >= from && t <= to);
    })
    // A copy, so the cached month data isn't changed.
    .map((m): Match => ({ ...m, big: (isTop(m.home.id) + isTop(m.away.id)) as 0 | 1 | 2 }));
  const order = { in: 0, pre: 1, post: 2 } as const;
  const matches = inWindow.sort((a, b) => {
    if (a.state !== b.state) return order[a.state] - order[b.state];
    // Live and upcoming: soonest first. Finished: most recent first.
    return a.state === "post" ? Date.parse(b.date) - Date.parse(a.date) : Date.parse(a.date) - Date.parse(b.date);
  });

  return { fetchedAt: new Date().toISOString(), source: "ESPN", matches, errors: [...errors] };
}
