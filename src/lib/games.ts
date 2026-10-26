// The Gaming tab's extras (its stories come with the other news, see the "gaming" section in src/lib/sources.ts):
// - What players post (the top of each game on the tab, with the fan sites): the most-liked English Bluesky posts of
//   the last week about GTA 6 and about Rainbow Six Siege, from a few searches each ("GTA 6", "GTA6", "GTA VI"...),
//   without "I'm live on Twitch" posts or posts that only mention the game in passing. Reddit would be the obvious
//   place, but it doesn't let apps read it without its approval.
// - New releases from RAWG (https://rawg.io, free key in RAWG_API_KEY, credited on the page): games out in the last
//   three weeks and the next three months, most added by RAWG's players first, plus GTA 6's date for a countdown.

import { fetchJson } from "./http";
import { postToItem, searchTopPosts, type BskyPost } from "./social/bluesky";
import { keep } from "./social/keep";
import { TTL } from "./social/ttl";
import { sourceStatus } from "./social/trustedItems";
import { GAMES } from "./sources";
import type { FeedSourceStatus, GameId, GameRelease, GamesResponse, NewsItem } from "./types";

const PEOPLE = 12;
const DAY = 86_400_000;
const PROMO = /twitch\.tv|kick\.com|\b(live now|is live|going live|i'?m live|stream(ing)?|giveaway)\b|#ad\b/i;

class RawgKeyError extends Error {
  hint = "Add the free RAWG_API_KEY (https://rawg.io/apidocs) to show new releases.";
}

function peopleFrom(posts: BskyPost[], game: GameId): NewsItem[] {
  const seenAuthors = new Set<string>();
  const out: NewsItem[] = [];
  for (const p of [...posts].sort((a, b) => (b.likeCount ?? 0) - (a.likeCount ?? 0))) {
    const text = p.record.text ?? "";
    if ((p.likeCount ?? 0) < GAMES[game].minLikes || text.trim().length < 15 || PROMO.test(text)) continue;
    // About the game, not a passing mention at the end of a post about something else (Bluesky also matches words in
    // quoted posts and link cards): the game is named near the start.
    if (!GAMES[game].match.test(text.slice(0, 120))) continue;
    if (seenAuthors.has(p.author.did)) continue; // one post per person
    const item = postToItem(p, { section: "gaming", title: "post", withStats: true });
    if (!item) continue;
    seenAuthors.add(p.author.did);
    out.push({ ...item, game, voice: "community" });
    if (out.length >= PEOPLE) break;
  }
  return out;
}

interface RawgGame {
  id: number;
  slug: string;
  name: string;
  released: string | null;
  tba?: boolean;
  background_image: string | null;
  metacritic: number | null;
  parent_platforms?: { platform: { name: string } }[];
}

function dateOnly(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

async function rawg<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const key = process.env.RAWG_API_KEY?.trim();
  if (!key) throw new RawgKeyError("RAWG_API_KEY isn't set");
  return fetchJson<T>(`https://api.rawg.io/api/${path}?${new URLSearchParams({ key, ...params })}`, { timeoutMs: 10_000 });
}

function release(g: RawgGame): GameRelease | null {
  if (!g.released) return null;
  return {
    id: `rawg-${g.id}`,
    name: g.name,
    released: g.released,
    image: g.background_image ?? undefined,
    platforms: (g.parent_platforms ?? []).map((p) => p.platform.name),
    url: `https://rawg.io/games/${g.slug}`,
    metacritic: g.metacritic ?? undefined,
  };
}

async function releases(): Promise<{ outNow: GameRelease[]; comingSoon: GameRelease[]; gta6?: string }> {
  const now = Date.now();
  const list = (dates: string) =>
    rawg<{ results?: RawgGame[] }>("games", { dates, ordering: "-added", page_size: "12", exclude_additions: "true" }).then((d) =>
      (d.results ?? []).map(release).filter((g): g is GameRelease => g !== null),
    );
  const [outNow, comingSoon, gta6] = await Promise.all([
    list(`${dateOnly(now - 21 * DAY)},${dateOnly(now)}`),
    list(`${dateOnly(now + DAY)},${dateOnly(now + 90 * DAY)}`),
    GAMES.gta6.rawgSlug ? rawg<RawgGame>(`games/${GAMES.gta6.rawgSlug}`).catch(() => null) : Promise.resolve(null),
  ]);
  return {
    outNow,
    comingSoon: comingSoon.sort((a, b) => a.released.localeCompare(b.released)),
    gta6: gta6 && !gta6.tba && gta6.released ? gta6.released : undefined,
  };
}

/** All of a game's searches, as one list without repeats; it fails only if every search does. */
async function searchGame(game: GameId, since: string): Promise<{ posts: BskyPost[]; stale: boolean }> {
  const results = await Promise.allSettled(GAMES[game].bluesky.map((q) => searchTopPosts(q, since)));
  const ok = results.filter((r): r is PromiseFulfilledResult<{ posts: BskyPost[]; stale: boolean }> => r.status === "fulfilled");
  if (ok.length === 0) throw (results[0] as PromiseRejectedResult).reason;
  const byUri = new Map<string, BskyPost>();
  for (const r of ok) for (const p of r.value.posts) byUri.set(p.uri, p);
  return { posts: [...byUri.values()], stale: ok.some((r) => r.value.stale) };
}

export async function getGames(): Promise<GamesResponse> {
  // A week back, rounded to the hour so the cached searches line up between refreshes.
  const since = new Date(Math.floor((Date.now() - 7 * DAY) / 3_600_000) * 3_600_000).toISOString();
  const ids = Object.keys(GAMES) as GameId[];
  const [searches, rel] = await Promise.all([
    Promise.allSettled(ids.map((g) => searchGame(g, since))),
    Promise.allSettled([keep("rawg:releases", TTL.rawg, releases)]).then((r) => r[0]),
  ]);

  const people = Object.fromEntries(
    ids.map((g, i) => [g, searches[i].status === "fulfilled" ? peopleFrom(searches[i].value.posts, g) : []]),
  ) as Record<GameId, NewsItem[]>;

  const configured = !!process.env.RAWG_API_KEY?.trim();
  const sources: FeedSourceStatus[] = [
    ...ids.map((g, i) =>
      sourceStatus(
        {
          id: `bluesky-${g}`,
          name: `Bluesky: ${GAMES[g].name}`,
          homepage: `https://bsky.app/search?q=${encodeURIComponent(GAMES[g].bluesky[0])}`,
          why: `What players post on Bluesky (searches: ${GAMES[g].bluesky.map((q) => `"${q}"`).join(", ")}), most-liked first. Not checked by Pulse.`,
        },
        searches[i].status === "fulfilled" ? { status: "fulfilled", value: { items: people[g], stale: searches[i].value.stale } } : searches[i],
      ),
    ),
  ];
  if (rel.status === "fulfilled") {
    sources.push(
      sourceStatus(
        { id: "rawg", name: "RAWG", homepage: "https://rawg.io/", why: "The biggest free video game database: release dates for PC, PlayStation, Xbox and Nintendo." },
        { status: "fulfilled", value: { items: [], stale: rel.value.stale } },
      ),
    );
  }

  return {
    fetchedAt: new Date().toISOString(),
    people,
    releases:
      rel.status === "fulfilled"
        ? { configured, ...rel.value.value }
        : {
            configured,
            outNow: [],
            comingSoon: [],
            hint: rel.reason instanceof RawgKeyError ? rel.reason.hint : "RAWG didn't answer just now. Pulse will try again at the next refresh.",
          },
    sources,
  };
}
