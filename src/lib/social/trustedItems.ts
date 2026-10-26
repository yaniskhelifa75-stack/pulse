// Loads one trusted source (from the lists in src/lib/sources.ts) as Pulse items, whatever it's read through:
// a Telegram channel, a Bluesky account, RSS feeds or a Guardian tag. Used by the Transfers tracker and by
// "From people you trust" on Banking & Markets and World & Politics.

import { GuardianKeyError, guardianTagList } from "../guardian";
import { errorMessage } from "../http";
import { normalizeUrl } from "../safeUrl";
import type { TrustedSource } from "../sources";
import type { FeedSourceStatus, NewsItem, SectionId } from "../types";
import { authorPosts, postToItem } from "./bluesky";
import { feedItems } from "./feeds";
import { keep } from "./keep";
import { telegramPosts, type TelegramPost } from "./telegram";
import { TTL } from "./ttl";

function firstParagraph(text: string, max = 220): string {
  const para = text.split(/\n\s*\n/)[0]?.replace(/\s*\n\s*/g, " ").trim() ?? "";
  return para.length > max ? `${para.slice(0, max - 1).trimEnd()}…` : para;
}

/** A Telegram post as a Pulse item: its first paragraph is the headline, the whole post is the body, plus its picture. */
export function telegramItem(p: TelegramPost, source: string, section: SectionId, xHandle: string): NewsItem {
  return {
    id: p.permalink,
    title: firstParagraph(p.text),
    link: p.permalink,
    source,
    section,
    publishedAt: p.date,
    image: p.image,
    kind: "post",
    body: p.text,
    handle: `@${xHandle}`,
    links: [{ label: "Open on Telegram", url: p.permalink }, ...(p.xLink ? [{ label: "Open on X", url: p.xLink }] : [])],
  };
}

/** One source's items, newest first, and whether they're an older copy because it didn't answer just now. */
export async function sourceItems(src: TrustedSource, section: SectionId): Promise<{ items: NewsItem[]; stale: boolean }> {
  const feed = src.feed;
  switch (feed.kind) {
    case "telegram": {
      const { posts, stale } = await telegramPosts(feed.channel, feed.xHandle);
      return { items: posts.map((p) => telegramItem(p, src.name, section, feed.xHandle)), stale };
    }
    case "bluesky": {
      const { posts, stale } = await authorPosts(feed.handle);
      const items = posts.map((p) => postToItem(p, { section, source: src.name, title: feed.title })).filter((it): it is NewsItem => it !== null);
      return { items, stale };
    }
    case "rss": {
      // Feeds that include the whole story (Net Interest, Bellingcat) are kept for the reader.
      const results = await Promise.allSettled(feed.urls.map((url) => feedItems(url, { source: src.name, section, max: 15, keepText: true })));
      const ok = results.filter((r): r is PromiseFulfilledResult<{ items: NewsItem[]; stale: boolean }> => r.status === "fulfilled");
      if (ok.length === 0) throw (results[0] as PromiseRejectedResult).reason;
      const seen = new Set<string>();
      const items = ok
        .flatMap((r) => r.value.items)
        .filter((it) => {
          const key = normalizeUrl(it.link);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      return { items: newestFirst(items), stale: ok.some((r) => r.value.stale) };
    }
    case "guardian-tag": {
      // Its own cache name (not "news:..."), so the Refresh button doesn't spend The Guardian's daily calls.
      const { value, stale } = await keep(`guardian:tag:${feed.tag}`, TTL.guardian, () => guardianTagList(feed.tag, src.name, section));
      return { items: value, stale };
    }
  }
}

export function newestFirst(items: NewsItem[]): NewsItem[] {
  return [...items].sort((a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0));
}

/** A source's line in the "Sources" list: how many items, the newest one's date, or what went wrong. */
export function sourceStatus(
  src: { id: string; name: string; homepage: string; why?: string; leaning?: string },
  result: PromiseSettledResult<{ items: NewsItem[]; stale: boolean }>,
  shown?: NewsItem[],
): FeedSourceStatus {
  const base = { id: src.id, name: src.name, homepage: src.homepage, why: src.why, ...(src.leaning ? { leaning: src.leaning } : {}) };
  if (result.status === "rejected") {
    const err = result.reason;
    const hint = err instanceof GuardianKeyError ? err.hint : undefined;
    return { ...base, ok: false, count: 0, error: errorMessage(err), ...(hint ? { hint } : {}) };
  }
  const items = shown ?? result.value.items;
  return {
    ...base,
    ok: true,
    count: items.length,
    fetched: result.value.items.length,
    newest: newestFirst(items)[0]?.publishedAt ?? newestFirst(result.value.items)[0]?.publishedAt ?? null,
    ...(result.value.stale ? { stale: true } : {}),
  };
}
