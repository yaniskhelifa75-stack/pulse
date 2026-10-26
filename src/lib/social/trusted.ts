// "From people you trust" and "Trending on Bluesky" for Banking & Markets and World & Politics (see TRUSTED_SECTIONS
// in src/lib/sources.ts). World & Politics also gets Bluesky's own trending news and politics topics.

import { TRUSTED_SECTIONS } from "../sources";
import { mixedTop } from "../stories";
import type { NewsItem, TrendTopic, TrustedResponse } from "../types";
import { feedPosts, trendingItems, trendingTopics } from "./bluesky";
import { newestFirst, sourceItems, sourceStatus } from "./trustedItems";

/** At most this many from one source, so Reuters (dozens of posts a day) doesn't push out a weekly essay. */
const PER_SOURCE = 8;
const MAX_ITEMS = 18;
const MAX_AGE = 14 * 86_400_000;
const FIRST_SHOWN = 6;

export async function getTrusted(section: "banking" | "world"): Promise<TrustedResponse> {
  const conf = TRUSTED_SECTIONS[section];
  const [results, trend, topics] = await Promise.all([
    Promise.allSettled(conf.sources.map((s) => sourceItems(s, section))),
    Promise.allSettled([feedPosts(conf.trending.feed, 60)]).then((r) => r[0]),
    conf.topicCategories.length ? trendingTopics(conf.topicCategories, 8).catch((): TrendTopic[] => []) : Promise.resolve([] as TrendTopic[]),
  ]);

  const now = Date.now();
  const perSource = results.map((r) =>
    r.status === "fulfilled" ? newestFirst(r.value.items.filter((it) => !it.publishedAt || now - Date.parse(it.publishedAt) < MAX_AGE)).slice(0, PER_SOURCE) : [],
  );
  // The first six (what you see before "Show all") mix the sources, at most two from each; then the rest, newest first.
  const all = newestFirst(perSource.flat()).slice(0, MAX_ITEMS);
  const first = mixedTop(all, FIRST_SHOWN, 2);
  const trusted = [...first, ...all.filter((it) => !first.includes(it))];
  const trending: NewsItem[] = trend.status === "fulfilled" ? trendingItems(trend.value.posts, section, 6, now) : [];

  return {
    fetchedAt: new Date().toISOString(),
    section,
    trusted,
    trending,
    topics,
    trendingFeed: { name: conf.trending.name, url: conf.trending.url },
    sources: [
      ...conf.sources.map((s, i) => sourceStatus(s, results[i], perSource[i])),
      sourceStatus(
        { id: `bluesky-${section}`, name: `Bluesky: ${conf.trending.name}`, homepage: conf.trending.url, why: conf.trending.why },
        trend.status === "fulfilled" ? { status: "fulfilled", value: { items: trending, stale: trend.value.stale } } : trend,
      ),
    ],
  };
}
