// The Transfers tracker (Football tab) and the overview's "Latest transfer news": transfer stories from Fabrizio
// Romano (Telegram), David Ornstein (Bluesky and The Athletic), The Guardian's transfer window coverage and BBC
// Sport's gossip column, each with its deal stage (see src/lib/stages.ts) and the clubs it names. Plus Fabrizio's
// podcast and what's trending on Bluesky's Premier League feed.
// - Fabrizio's and Ornstein's posts are only kept when they're about a deal (they also post line-ups and quotes).
// - BBC gossip is always "Rumour". The Guardian's stories are kept even without a stage (they're all transfer news).
// - Ornstein's Bluesky post and his Athletic story about the same scoop are shown once (the post, which has his words).

import { leagueTeamNames } from "../league";
import { normalizeUrl } from "../safeUrl";
import { TRANSFER_EXTRAS, TRANSFER_SOURCES } from "../sources";
import { CLUBS, clubFinder, dealStage, withEspnTeams } from "../stages";
import type { NewsItem, TransfersResponse, TrendTopic } from "../types";
import { BlueskyAuthError, feedPosts, trendingItems, trendingTopics } from "./bluesky";
import { feedItems } from "./feeds";
import { newestFirst, sourceItems, sourceStatus } from "./trustedItems";

const MAX_ITEMS = 80;
// Up to two months back: outside the transfer windows the Guardian and Ornstein go quiet for weeks.
const MAX_AGE = 60 * 86_400_000;

// The club finder, rebuilt with ESPN's latest team names at most every 30 minutes.
let finder: { fn: (text: string) => string[]; at: number } | null = null;

async function clubsIn(): Promise<(text: string) => string[]> {
  if (finder && Date.now() - finder.at < 30 * 60_000) return finder.fn;
  let teams: [string, string][] = [];
  try {
    teams = await leagueTeamNames();
  } catch {
    // ESPN didn't answer: the built-in list of big clubs still works
  }
  finder = { fn: clubFinder(withEspnTeams(CLUBS, teams)), at: Date.now() };
  return finder.fn;
}

/** The text the stage and clubs are read from: a post's whole text, or a story's headline and summary. */
function textOf(it: NewsItem): string {
  return it.kind === "post" && it.body ? it.body : `${it.title}\n\n${it.summary ?? ""}`;
}

export async function getTransfers(): Promise<TransfersResponse> {
  const { podcast, trending } = TRANSFER_EXTRAS;
  const [results, findClubs, episodes, trend] = await Promise.all([
    Promise.allSettled(TRANSFER_SOURCES.map((s) => sourceItems(s, "football"))),
    clubsIn(),
    Promise.allSettled([feedItems(podcast.url, { source: podcast.name, section: "football", max: 4, podcast: true })]).then((r) => r[0]),
    Promise.allSettled([feedPosts(trending.feed, 60)]).then((r) => r[0]),
  ]);

  const now = Date.now();
  const kept: NewsItem[][] = results.map((r, i) => {
    if (r.status !== "fulfilled") return [];
    const src = TRANSFER_SOURCES[i];
    return r.value.items
      .filter((it) => !it.publishedAt || now - Date.parse(it.publishedAt) < MAX_AGE)
      .map((it): NewsItem | null => {
        const text = textOf(it);
        const stage = src.id === "bbc-gossip" ? "rumour" : dealStage(text);
        // Fabrizio and Ornstein also post line-ups, quotes and injuries: only their transfer posts are kept.
        if (!stage && src.id !== "guardian-transfers") return null;
        return { ...it, ...(stage ? { stage } : {}), clubs: findClubs(text) };
      })
      .filter((it): it is NewsItem => it !== null);
  });

  // Ornstein's Bluesky post and his Athletic story about the same scoop: keep the post.
  const postedLinks = new Set(kept.flat().filter((it) => it.kind === "post").map((it) => normalizeUrl(it.link)));
  const items = newestFirst(
    kept.flat().filter((it) => it.kind === "post" || !postedLinks.has(normalizeUrl(it.link))),
  ).slice(0, MAX_ITEMS);

  // Trending on Bluesky; if the feed ever needs signing in, Bluesky's own trending sports topics instead.
  let trendingPosts: NewsItem[] = [];
  let topics: TrendTopic[] = [];
  if (trend.status === "fulfilled") trendingPosts = trendingItems(trend.value.posts, "football", 5, now);
  else if (trend.reason instanceof BlueskyAuthError) topics = await trendingTopics(trending.fallbackCategories, 6).catch(() => []);

  const shownBy = (id: string) => items.filter((it) => it.source === TRANSFER_SOURCES.find((s) => s.id === id)?.name);
  return {
    fetchedAt: new Date().toISOString(),
    items,
    podcast: episodes.status === "fulfilled" ? episodes.value.items : [],
    trending: trendingPosts,
    topics,
    sources: [
      ...TRANSFER_SOURCES.map((s, i) => sourceStatus(s, results[i], results[i].status === "fulfilled" ? shownBy(s.id) : undefined)),
      sourceStatus({ id: "here-we-go-podcast", name: podcast.name, homepage: podcast.homepage, why: podcast.why }, episodes),
      sourceStatus(
        { id: "bluesky-pl", name: `Bluesky: ${trending.name}`, homepage: trending.url, why: trending.why },
        trend.status === "fulfilled" ? { status: "fulfilled", value: { items: trendingPosts, stale: trend.value.stale } } : trend,
      ),
    ],
  };
}
