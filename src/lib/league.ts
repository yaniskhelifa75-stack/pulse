// League tables and leaders (top scorers, top assists, most shots on target) for each of Pulse's competitions,
// all from ESPN's free public data:
// - The table: site.api.espn.com/apis/v2/sports/soccer/{comp}/standings, kept for 30 minutes.
//   For the Champions League this is its 36-team league phase.
// - Goals and assists leaders: site.api.espn.com/apis/site/v2/sports/soccer/{comp}/statistics, kept for 6 hours.
// - Shots on target: sports.core.api.espn.com/v2/sports/soccer/leagues/{comp}/seasons/{year}/types/1/leaders,
//   kept for 6 hours. That list only links to each player, so the top 5 names are looked up one by one (and
//   remembered for a week). The season year is read from ESPN's own statistics answer, so it moves on by itself
//   when a new season starts.
// It also works out the "top clubs" used to put the biggest matches first: the list in sources.ts plus whoever
// is in the top 4 of the Premier League, LaLiga, Serie A, Bundesliga and Ligue 1 right now.

import { cached } from "./cache";
import { darkCrest } from "./crest";
import { errorMessage, fetchJson } from "./http";
import { COMPETITIONS, TOP_CLUBS } from "./sources";
import type { LeaderKind, LeaderRow, LeagueResponse, TableRow, TableZone } from "./types";

type Competition = (typeof COMPETITIONS)[number];

const MIN = 60_000;
const TABLE_TTL = 30 * MIN;
const LEADERS_TTL = 6 * 60 * MIN;
/** When part of the leaders failed to load, try again sooner than 6 hours. */
const RETRY_TTL = 5 * MIN;
const NAME_TTL = 7 * 24 * 60 * MIN;
const SHOWN = 5;

// ---------- ESPN's shapes (only the parts Pulse reads) ----------

interface EspnTeamRef {
  id?: string;
  displayName?: string;
  shortDisplayName?: string | null;
  logos?: { href?: string; rel?: string[] }[];
}

interface EspnStandings {
  children?: {
    name?: string;
    standings?: {
      season?: number;
      seasonDisplayName?: string;
      links?: { href?: string }[];
      entries?: { team: EspnTeamRef & { id: string; displayName: string }; note?: { description?: string }; stats?: { name: string; value?: number | null }[] }[];
    };
  }[];
}

interface EspnStatistics {
  season?: { year?: number };
  stats?: { name: string; leaders?: { value?: number; athlete?: { id?: string; displayName?: string; team?: EspnTeamRef } }[] }[];
}

interface EspnCoreLeaders {
  categories?: { name: string; leaders?: { value?: number; athlete?: { $ref?: string }; team?: { $ref?: string } }[] }[];
}

// ---------- the table ----------

/** Which coloured mark a row gets, from ESPN's note ("Champions League", "Relegation", "Eliminated"...). */
function zoneOf(note: string | undefined): TableZone | undefined {
  if (!note) return undefined;
  if (/round of 16/i.test(note)) return "last16";
  if (/knockout/i.test(note) && /play-?off/i.test(note)) return "playoff";
  if (/eliminated/i.test(note)) return "out";
  if (/^champions league/i.test(note)) return "ucl";
  if (/relegat/i.test(note)) return "releg";
  return undefined;
}

const ZONE_LABEL: Record<TableZone, string> = {
  ucl: "Champions League places",
  releg: "Relegation zone",
  last16: "Straight into the round of 16",
  playoff: "Knockout play-offs",
  out: "Knocked out",
};

export interface Table {
  rows: TableRow[];
  title?: string;
  season?: number;
  seasonLabel?: string;
  link?: string;
}

/** "2026-27 English Premier League" -> "2026-27". */
function seasonLabel(name: string | undefined, year: number | undefined): string | undefined {
  const m = name?.match(/\b(\d{4})-(\d{2,4})\b/);
  if (m) return `${m[1]}-${m[2].slice(-2)}`;
  return year ? `${year}-${String(year + 1).slice(-2)}` : undefined;
}

function loadTable(comp: Competition): Promise<Table> {
  return cached(`league:table:${comp.id}`, TABLE_TTL, async () => {
    const data = await fetchJson<EspnStandings>(`https://site.api.espn.com/apis/v2/sports/soccer/${comp.id}/standings`);
    const group = data.children?.[0];
    const st = group?.standings;
    if (!st?.entries?.length) throw new Error("ESPN sent no table");
    const rows = st.entries
      .map((e): TableRow => {
        const stat = (name: string) => {
          const v = e.stats?.find((x) => x.name === name)?.value;
          return typeof v === "number" && Number.isFinite(v) ? v : 0;
        };
        const note = e.note?.description;
        return {
          rank: stat("rank"),
          teamId: e.team.id,
          team: e.team.shortDisplayName || e.team.displayName,
          fullName: e.team.displayName,
          logo: darkCrest(e.team.logos?.[0]?.href),
          played: stat("gamesPlayed"),
          won: stat("wins"),
          drawn: stat("ties"),
          lost: stat("losses"),
          gd: stat("pointDifferential"),
          points: stat("points"),
          zone: zoneOf(note),
          note,
        };
      })
      .sort((a, b) => a.rank - b.rank);
    const link = st.links?.map((l) => l.href).find((h) => h?.startsWith("https://www.espn.com/"));
    return {
      rows,
      // Leagues have one table; the Champions League's is called "League Phase".
      title: comp.topFour ? undefined : group?.name ? group.name.charAt(0) + group.name.slice(1).toLowerCase() : undefined,
      season: st.season,
      seasonLabel: seasonLabel(st.seasonDisplayName ?? group?.name, st.season),
      link,
    };
  });
}

// ---------- leaders ----------

/** Only ESPN's own data address is followed, always over https. */
function coreUrl(ref: string | undefined): string | null {
  if (!ref) return null;
  try {
    const u = new URL(ref);
    if (u.hostname !== "sports.core.api.espn.com") return null;
    u.protocol = "https:";
    return u.toString();
  } catch {
    return null;
  }
}

function playerName(ref: string | undefined): Promise<string | null> {
  const url = coreUrl(ref);
  const id = ref?.match(/\/athletes\/(\d+)/)?.[1];
  if (!url || !id) return Promise.resolve(null);
  return cached(`league:player:${id}`, NAME_TTL, async () => {
    const a = await fetchJson<{ displayName?: string; fullName?: string }>(url, { timeoutMs: 6_000 });
    const name = a.displayName || a.fullName;
    if (!name) throw new Error("no name");
    return name;
  }).catch(() => null);
}

/** Shared ranks for ties (1, 2, 2, 4...), counted down the list ESPN sorted. */
function withRanks<T extends { value: number }>(list: T[]): (T & { rank: number })[] {
  return list.map((x) => ({ ...x, rank: list.findIndex((y) => y.value === x.value) + 1 }));
}

interface Leaders {
  lists: Record<LeaderKind, LeaderRow[]>;
  errors: string[];
}

function loadLeaders(comp: Competition, teams: Map<string, TableRow>): Promise<Leaders> {
  const teamOf = (id: string | undefined, fallback?: EspnTeamRef) => {
    const row = id ? teams.get(id) : undefined;
    return {
      teamId: id,
      team: row?.team ?? fallback?.shortDisplayName ?? fallback?.displayName ?? "",
      logo: row?.logo ?? fallback?.logos?.find((l) => l.rel?.includes("dark"))?.href ?? darkCrest(fallback?.logos?.[0]?.href),
    };
  };

  return cached(
    `league:leaders:${comp.id}`,
    (v: Leaders) => (v.errors.length ? RETRY_TTL : LEADERS_TTL),
    async () => {
      const errors: string[] = [];
      const lists: Record<LeaderKind, LeaderRow[]> = { goals: [], assists: [], shotsOnTarget: [] };
      const names = new Map<string, string>();

      // Goals and assists: names and teams come with the list.
      let year: number | undefined;
      try {
        const s = await fetchJson<EspnStatistics>(`https://site.api.espn.com/apis/site/v2/sports/soccer/${comp.id}/statistics`);
        year = s.season?.year;
        for (const [kind, name] of [["goals", "goalsLeaders"], ["assists", "assistsLeaders"]] as const) {
          const list = s.stats?.find((x) => x.name === name)?.leaders ?? [];
          for (const l of list) if (l.athlete?.id && l.athlete.displayName) names.set(l.athlete.id, l.athlete.displayName);
          const rows = list
            .filter((l) => l.athlete?.displayName && typeof l.value === "number")
            .slice(0, SHOWN)
            .map((l) => ({ name: l.athlete!.displayName!, value: l.value!, ...teamOf(l.athlete!.team?.id, l.athlete!.team) }));
          lists[kind] = withRanks(rows);
        }
      } catch (err) {
        errors.push(`top scorers and assists: ${errorMessage(err)}`);
      }

      // Shots on target: ESPN's season year, or (if that answer failed) the season that started last summer.
      if (!year) {
        const d = new Date();
        year = d.getUTCMonth() >= 5 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
      }
      try {
        const core = await fetchJson<EspnCoreLeaders>(`https://sports.core.api.espn.com/v2/sports/soccer/leagues/${comp.id}/seasons/${year}/types/1/leaders`);
        const top = (core.categories?.find((c) => c.name === "shotsOnTarget")?.leaders ?? []).filter((l) => typeof l.value === "number").slice(0, SHOWN);
        const rows = await Promise.all(
          top.map(async (l) => {
            const id = l.athlete?.$ref?.match(/\/athletes\/(\d+)/)?.[1];
            const name = (id && names.get(id)) || (await playerName(l.athlete?.$ref));
            const teamId = l.team?.$ref?.match(/\/teams\/(\d+)/)?.[1];
            return name ? { name, value: l.value!, ...teamOf(teamId) } : null;
          }),
        );
        lists.shotsOnTarget = withRanks(rows.filter((r): r is NonNullable<typeof r> => r !== null));
        if (rows.some((r) => r === null)) errors.push("shots on target: some player names didn't load");
      } catch (err) {
        errors.push(`shots on target: ${errorMessage(err)}`);
      }
      return { lists, errors };
    },
  );
}

// ---------- putting it together ----------

/** `compId` must be one of Pulse's competitions (checked by the API route). */
export async function getLeague(compId: string): Promise<LeagueResponse> {
  const comp = COMPETITIONS.find((c) => c.id === compId);
  if (!comp) throw new Error("Unknown competition");
  const errors: string[] = [];
  let table: Table | null = null;
  try {
    table = await loadTable(comp);
  } catch (err) {
    errors.push(`table: ${errorMessage(err)}`);
  }
  const teams = new Map((table?.rows ?? []).map((r) => [r.teamId, r]));
  const leaders = await loadLeaders(comp, teams);
  errors.push(...leaders.errors);

  const seen = new Set((table?.rows ?? []).map((r) => r.zone).filter((z): z is TableZone => !!z));
  const order: TableZone[] = ["ucl", "last16", "playoff", "out", "releg"];
  return {
    comp: comp.id,
    name: comp.name,
    season: table?.seasonLabel,
    fetchedAt: new Date().toISOString(),
    table: table?.rows ?? [],
    tableTitle: table?.title,
    zones: order.filter((z) => seen.has(z)).map((zone) => ({ zone, label: ZONE_LABEL[zone] })),
    leaders: leaders.lists,
    link: table?.link ?? `https://www.espn.com/soccer/table/_/league/${comp.id}`,
    errors,
  };
}

/**
 * ESPN team numbers of the world's top clubs right now: the fixed list in sources.ts plus the current top 4 of
 * each league marked `topFour` (once the season has started). If a table can't be loaded, the fixed list still works.
 */
export async function topClubIds(): Promise<Set<string>> {
  const ids = new Set(TOP_CLUBS.map((c) => c.id));
  const tables = await Promise.allSettled(COMPETITIONS.filter((c) => c.topFour).map((c) => loadTable(c)));
  for (const t of tables) {
    if (t.status !== "fulfilled") continue;
    for (const r of t.value.rows.slice(0, 4)) if (r.played > 0) ids.add(r.teamId);
  }
  return ids;
}

/**
 * Every team in the five leagues' tables as [full name, short name], e.g. ["Manchester United", "Man Utd"], for
 * spotting clubs in transfer news. Uses the same 30-minute copy of the tables as the Leagues section.
 */
export async function leagueTeamNames(): Promise<[string, string][]> {
  const results = await Promise.allSettled(COMPETITIONS.filter((c) => c.topFour).map(loadTable));
  return results.flatMap((r) => (r.status === "fulfilled" ? r.value.rows.map((row): [string, string] => [row.fullName ?? row.team, row.team]) : []));
}
