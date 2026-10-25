// Everything about one match, for the match sheet: score and status, goals and cards, team stats,
// lineups, league positions, recent form, head-to-head, venue and ESPN's match report.
// It all comes from one free ESPN request (the match "summary"), turned into simple shapes here.
// How long it's remembered depends on the match: 20 seconds while live, 2 minutes in the 90 minutes
// before kick-off (lineups appear about an hour before), 15 minutes for other upcoming matches,
// 3 minutes just after the final whistle (scores and stats get corrected) and 6 hours after that.

import { cached } from "./cache";
import { countWords, parseDocument, toBlocks } from "./extract/dom";
import { cleanEspnStory } from "./extract/sites";
import { fetchJson } from "./http";
import { keyPoints } from "./keyPoints";
import { darkCrest } from "./crest";
import { isCalledOff, statusText, surname, type EspnStatus } from "./scores";
import { COMPETITIONS } from "./sources";
import type { FormGame, Lineup, LineupPlayer, MatchDetail, MatchDetailTeam, MatchEvent, MatchStat } from "./types";

// ---------- ESPN's shapes (only the parts Pulse reads) ----------

interface EspnTeam {
  id: string;
  displayName: string;
  shortDisplayName?: string;
  abbreviation?: string;
  logo?: string;
  logos?: { href?: string; rel?: string[] }[];
}

interface Summary {
  header?: {
    links?: { rel?: string[]; href?: string }[];
    competitions?: {
      date: string;
      status: EspnStatus;
      competitors: { homeAway: "home" | "away"; score?: string; winner?: boolean; team: EspnTeam }[];
    }[];
  };
  keyEvents?: {
    type?: { type?: string };
    text?: string;
    clock?: { value?: number; displayValue?: string };
    team?: { id?: string };
    participants?: { athlete?: { displayName?: string } }[];
  }[];
  boxscore?: { teams?: { team: { id: string }; statistics?: { name: string; displayValue?: string }[] }[] };
  rosters?: {
    team: { id: string };
    formation?: string;
    roster?: {
      starter?: boolean;
      jersey?: string;
      subbedIn?: boolean;
      subbedOut?: boolean;
      athlete: { displayName: string; lastName?: string; shortName?: string };
      position?: { abbreviation?: string };
      plays?: { clock?: { displayValue?: string }; didScore?: boolean; ownGoal?: boolean; yellowCard?: boolean; redCard?: boolean; substitution?: boolean }[];
    }[];
  }[];
  standings?: { groups?: { standings?: { entries?: { id?: string; stats?: { name: string; value?: number }[] }[] } }[] };
  lastFiveGames?: {
    team: { id: string };
    events?: { gameResult?: string; atVs?: string; score?: string; gameDate?: string; leagueName?: string; opponent?: { displayName?: string; abbreviation?: string } }[];
  }[];
  seasonseries?: {
    summary?: string;
    events?: { date: string; competitionName?: string; competitors: { homeAway: string; score?: string; team: { displayName?: string; abbreviation?: string } }[] }[];
  }[];
  gameInfo?: { venue?: { fullName?: string; address?: { city?: string } }; attendance?: number };
  article?: { headline?: string; story?: string; premium?: boolean; type?: string };
}

// ---------- events (goals, cards, substitutions) ----------

function eventsOf(s: Summary, homeId: string, awayId: string, state: MatchDetail["state"], status: string): MatchEvent[] {
  const out: MatchEvent[] = [];
  let home = 0;
  let away = 0;
  for (const e of s.keyEvents ?? []) {
    const type = e.type?.type ?? "";
    const minute = e.clock?.displayValue ?? "";
    const side = e.team?.id === homeId ? "home" : e.team?.id === awayId ? "away" : null;
    const who = e.participants?.map((p) => p.athlete?.displayName).filter((n): n is string => !!n) ?? [];
    const text = e.text ?? "";
    let kind: MatchEvent["kind"] | null = null;
    if (type === "own-goal") kind = "own-goal";
    else if (type === "penalty---scored") kind = "penalty";
    else if (type.startsWith("penalty---")) kind = "missed-penalty";
    else if (type === "goal" || type.startsWith("goal---")) kind = "goal";
    else if (type === "yellow-card") kind = "yellow";
    else if (type === "red-card") kind = /second yellow/i.test(text) ? "second-yellow" : "red";
    else if (type === "substitution") kind = "sub";
    else if (type === "halftime") kind = "ht";
    else if (type === "start-extra-time" || type === "start-1st-half-extra-time") kind = "et";
    if (!kind) continue;

    const ev: MatchEvent = { kind, minute: kind === "ht" ? "HT" : kind === "et" ? "ET" : minute, side: kind === "ht" || kind === "et" ? null : side };
    if (kind === "sub") {
      ev.playerIn = who[0];
      ev.playerOut = who[1];
    } else {
      ev.player = who[0];
    }
    if (kind === "goal" || kind === "own-goal" || kind === "penalty") {
      // The own-goal is listed under the team it counted for.
      if (side === "home") home++;
      else if (side === "away") away++;
      ev.score = `${home}-${away}`;
      ev.assist = kind === "goal" ? (who[1] ?? text.match(/Assisted by ([^.]+?)(?: with| following| after|\.)/)?.[1]) : undefined;
    }
    out.push(ev);
  }
  if (state === "post" && out.length > 0) out.push({ kind: "ft", minute: status || "FT", side: null });
  return out;
}

// ---------- stats ----------

const STATS: { label: string; key: string; pct?: boolean }[] = [
  { label: "Possession", key: "possessionPct", pct: true },
  { label: "Shots", key: "totalShots" },
  { label: "Shots on target", key: "shotsOnTarget" },
  { label: "Corners", key: "wonCorners" },
  { label: "Fouls", key: "foulsCommitted" },
  { label: "Yellow cards", key: "yellowCards" },
  { label: "Red cards", key: "redCards" },
  { label: "Offsides", key: "offsides" },
  { label: "Saves", key: "saves" },
];

function statsOf(s: Summary, homeId: string, awayId: string): MatchStat[] {
  const teams = s.boxscore?.teams ?? [];
  const get = (id: string) => new Map((teams.find((t) => t.team.id === id)?.statistics ?? []).map((x) => [x.name, x.displayValue]));
  const h = get(homeId);
  const a = get(awayId);
  const num = (v: string | undefined) => (v === undefined || v === "" ? NaN : Number(v));
  const out: MatchStat[] = [];
  for (const st of STATS) {
    const hv = num(h.get(st.key));
    const av = num(a.get(st.key));
    if (!Number.isFinite(hv) || !Number.isFinite(av)) continue;
    const show = (v: number) => (st.pct ? `${Number.isInteger(v) ? v : v.toFixed(1)}%` : String(v));
    out.push({ label: st.label, home: hv, away: av, homeText: show(hv), awayText: show(av) });
  }
  // Pass accuracy, worked out from accurate / total passes (ESPN's own figure is rounded to 0.1).
  const acc = (m: Map<string, string | undefined>) => {
    const ok = num(m.get("accuratePasses"));
    const total = num(m.get("totalPasses"));
    return Number.isFinite(ok) && total > 0 ? Math.round((ok / total) * 100) : NaN;
  };
  const hp = acc(h);
  const ap = acc(a);
  if (Number.isFinite(hp) && Number.isFinite(ap)) out.push({ label: "Pass accuracy", home: hp, away: ap, homeText: `${hp}%`, awayText: `${ap}%` });
  return out;
}

// ---------- lineups ----------

/** How far up the pitch a position plays (0 = goalkeeper), from ESPN's position codes like "CD-L" or "AM". */
function depthOf(pos: string): number | null {
  if (/^GK?$/.test(pos)) return 0;
  if (pos === "SW") return 0.8;
  if (/^(CD|CB)(-[LR])?$|^[LR]B$/.test(pos)) return 1;
  if (/^[LR]WB$/.test(pos)) return 1.6;
  if (/^(DM|CDM)(-[LR])?$/.test(pos)) return 2;
  if (/^CM(-[LR])?$|^[LR]M$/.test(pos)) return 3;
  if (/^(AM|CAM)(-[LR])?$|^[LR]W$/.test(pos)) return 4;
  if (/^CF-[LR]$|^[LR]F$|^SS$/.test(pos)) return 5;
  if (/^(CF|F|ST)$/.test(pos)) return 5.5;
  return null;
}

/** Goalkeeper, defence, midfield or attack, for the plain lists shown when the formation can't be drawn. */
function lineOf(pos: string): LineupPlayer["line"] {
  const depth = depthOf(pos);
  if (depth === 0) return "GK";
  if (depth !== null) return depth < 2 ? "DEF" : depth < 4 || /^(AM|CAM)/.test(pos) ? "MID" : "FWD";
  // ESPN sometimes only gives a letter: D, M or F.
  if (/^D/.test(pos)) return "DEF";
  if (/^M/.test(pos)) return "MID";
  if (/^(F|S|[LR]W)/.test(pos)) return "FWD";
  return undefined;
}

/** Left (-) to right (+), from the team's own point of view. */
function sideOf(pos: string): number {
  if (/-L$/.test(pos)) return -1;
  if (/-R$/.test(pos)) return 1;
  if (/^L(B|WB|M|W|F)$/.test(pos)) return -2;
  if (/^R(B|WB|M|W|F)$/.test(pos)) return 2;
  return 0;
}

/**
 * Starters in rows, goalkeeper first, using the formation ("3-4-2-1") and each player's position code.
 * (ESPN's own numbering of places doesn't follow the rows, so positions are used instead.)
 * Undefined if the shape can't be worked out; the sheet then shows a plain list.
 */
export function buildRows(starters: LineupPlayer[], formation: string | undefined): LineupPlayer[][] | undefined {
  if (!formation || starters.length !== 11) return undefined;
  const counts = formation.split("-").map(Number);
  if (counts.some((n) => !Number.isInteger(n) || n <= 0) || counts.reduce((a, b) => a + b, 0) !== 10) return undefined;
  const placed = starters.map((p) => ({ p, depth: depthOf(p.position ?? ""), side: sideOf(p.position ?? "") }));
  if (placed.some((x) => x.depth === null)) return undefined;
  const keepers = placed.filter((x) => x.depth === 0);
  if (keepers.length !== 1) return undefined;
  const outfield = placed.filter((x) => x.depth !== 0).sort((a, b) => a.depth! - b.depth! || a.side - b.side);
  const rows: LineupPlayer[][] = [[keepers[0].p]];
  let i = 0;
  for (const n of counts) {
    rows.push(outfield.slice(i, i + n).sort((a, b) => a.side - b.side).map((x) => x.p));
    i += n;
  }
  return rows;
}

function lineupOf(s: Summary, teamId: string): Lineup | undefined {
  const r = s.rosters?.find((x) => x.team.id === teamId);
  if (!r?.roster?.length) return undefined;
  const players = r.roster.map((x) => {
    const plays = x.plays ?? [];
    const subMinute = plays.find((p) => p.substitution)?.clock?.displayValue;
    const p: LineupPlayer & { starter: boolean } = {
      starter: !!x.starter,
      name: x.athlete.displayName,
      short: x.athlete.lastName || surname(x.athlete.shortName) || x.athlete.displayName,
      number: x.jersey,
      position: x.position?.abbreviation,
      line: x.starter ? lineOf(x.position?.abbreviation ?? "") : undefined,
      goals: plays.filter((y) => y.didScore && !y.ownGoal).length,
      ownGoals: plays.filter((y) => y.ownGoal).length,
      yellow: plays.some((y) => y.yellowCard),
      red: plays.some((y) => y.redCard),
      subIn: x.subbedIn ? subMinute : undefined,
      subOut: x.subbedOut ? subMinute : undefined,
    };
    return p;
  });
  const strip = ({ starter: _s, ...p }: LineupPlayer & { starter: boolean }): LineupPlayer => {
    void _s;
    return p;
  };
  const starters = players.filter((p) => p.starter).map(strip);
  const bench = players.filter((p) => !p.starter).map(strip);
  // Players who came on first, in the order they came on, then the unused ones.
  const minute = (m?: string) => (m ? parseInt(m, 10) || 0 : Infinity);
  bench.sort((a, b) => minute(a.subIn) - minute(b.subIn));
  return { formation: r.formation, rows: buildRows(starters, r.formation), starters, bench };
}

// ---------- table, form, head-to-head ----------

function tableOf(s: Summary, teamId: string): Pick<MatchDetailTeam, "rank" | "points" | "played"> {
  for (const g of s.standings?.groups ?? []) {
    const e = g.standings?.entries?.find((x) => x.id === teamId);
    if (!e) continue;
    const stat = (name: string) => e.stats?.find((x) => x.name === name)?.value;
    return { rank: stat("rank"), points: stat("points"), played: stat("gamesPlayed") };
  }
  return {};
}

function formOf(s: Summary, teamId: string): FormGame[] {
  const t = s.lastFiveGames?.find((x) => x.team.id === teamId);
  const out: FormGame[] = [];
  for (const e of t?.events ?? []) {
    const result = e.gameResult === "W" || e.gameResult === "D" || e.gameResult === "L" ? e.gameResult : null;
    if (!result) continue;
    out.push({
      result,
      opponent: e.opponent?.displayName ?? e.opponent?.abbreviation ?? "",
      homeAway: e.atVs === "@" ? "away" : "home",
      score: e.score ?? "",
      date: e.gameDate ?? "",
      competition: e.leagueName,
    });
  }
  // Oldest first, so the latest result is on the right.
  return out.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

function headToHeadOf(s: Summary): MatchDetail["headToHead"] {
  const series = s.seasonseries?.[0];
  const games = (series?.events ?? [])
    .map((e) => {
      const h = e.competitors.find((c) => c.homeAway === "home");
      const a = e.competitors.find((c) => c.homeAway === "away");
      if (!h || !a || h.score === undefined || a.score === undefined) return null;
      return {
        date: e.date,
        home: h.team.displayName ?? h.team.abbreviation ?? "",
        away: a.team.displayName ?? a.team.abbreviation ?? "",
        homeScore: h.score,
        awayScore: a.score,
        competition: e.competitionName,
      };
    })
    .filter((g): g is NonNullable<typeof g> => g !== null)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 5);
  return { summary: games.length ? series?.summary : undefined, games };
}

// ---------- putting it together ----------

function toDetail(s: Summary, comp: (typeof COMPETITIONS)[number], id: string): MatchDetail {
  const c = s.header?.competitions?.[0];
  if (!c) throw new Error("ESPN sent no match header");
  const home = c.competitors.find((x) => x.homeAway === "home");
  const away = c.competitors.find((x) => x.homeAway === "away");
  if (!home || !away) throw new Error("ESPN sent no teams");
  const state = c.status.type.state;
  const calledOff = isCalledOff(c.status);
  const status = statusText(c.status);

  const team = (t: typeof home): MatchDetailTeam => ({
    id: t.team.id,
    name: t.team.shortDisplayName || t.team.displayName,
    fullName: t.team.displayName,
    short: t.team.abbreviation || t.team.displayName.slice(0, 3).toUpperCase(),
    logo: t.team.logos?.find((l) => l.rel?.includes("dark"))?.href ?? darkCrest(t.team.logos?.[0]?.href ?? t.team.logo),
    score: state === "pre" || calledOff ? null : (t.score ?? null),
    winner: t.winner,
    form: formOf(s, t.team.id),
    ...tableOf(s, t.team.id),
  });

  let recap: MatchDetail["recap"];
  const a = s.article;
  if (state === "post" && a?.story && !a.premium) {
    const blocks = toBlocks(parseDocument(cleanEspnStory(a.story)).body);
    if (countWords(blocks) > 80) recap = { headline: a.headline ?? "Match report", keyPoints: keyPoints(blocks, a.headline ?? ""), blocks };
  }

  const started = state !== "pre";
  const venue = s.gameInfo?.venue;
  const attendance = s.gameInfo?.attendance;
  return {
    id,
    competition: comp.name,
    competitionId: comp.id,
    date: c.date,
    state,
    statusText: status,
    clock: state === "in" && !/HALFTIME/.test(c.status.type.name ?? "") ? c.status.displayClock : undefined,
    calledOff: calledOff || undefined,
    home: team(home),
    away: team(away),
    venue: venue?.fullName,
    city: venue?.address?.city,
    attendance: attendance && attendance > 0 ? attendance : undefined,
    events: started ? eventsOf(s, home.team.id, away.team.id, state, status) : [],
    stats: started ? statsOf(s, home.team.id, away.team.id) : [],
    lineups: { home: lineupOf(s, home.team.id), away: lineupOf(s, away.team.id) },
    headToHead: headToHeadOf(s),
    recap,
    link: s.header?.links?.find((l) => l.rel?.includes("summary"))?.href ?? `https://www.espn.com/soccer/match/_/gameId/${id}`,
    fetchedAt: new Date().toISOString(),
  };
}

const MIN = 60_000;

function ttlOf(d: MatchDetail): number {
  const kickoff = Date.parse(d.date);
  const now = Date.now();
  if (d.state === "in") return 20_000;
  if (d.state === "pre") return kickoff - now <= 90 * MIN ? 2 * MIN : 15 * MIN;
  // Finished: scores and stats are sometimes corrected just after the whistle.
  return now - kickoff < 3 * 60 * MIN ? 3 * MIN : 6 * 60 * MIN;
}

/** `comp` must be one of Pulse's competitions and `id` an ESPN match number (checked by the API route). */
export async function getMatchDetail(compId: string, id: string): Promise<MatchDetail> {
  const comp = COMPETITIONS.find((c) => c.id === compId);
  if (!comp || !/^\d{6,12}$/.test(id)) throw new Error("Unknown match");
  return cached(`match:${comp.id}:${id}`, ttlOf, async () =>
    toDetail(await fetchJson<Summary>(`https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.id}/summary?event=${id}`, { timeoutMs: 8_000 }), comp, id),
  );
}
