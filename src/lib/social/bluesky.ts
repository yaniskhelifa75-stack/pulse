// Reads Bluesky through its public AppView (https://public.api.bsky.app/xrpc/...), which needs no account or key.
// Its robots.txt allows reading the public API. Three calls are used:
// - app.bsky.feed.getAuthorFeed?actor=<handle>&filter=posts_no_replies: an account's own posts. Reposts (items with
//   a "reason") and pinned posts are left out.
// - app.bsky.feed.getFeed?feed=<at://...>: a custom feed (the "trending" lists).
// - app.bsky.unspecced.getTrends: Bluesky's own list of trending topics.
// A post's link on the web is https://bsky.app/profile/<handle>/post/<rkey>.

import type { NewsItem, SectionId, TrendTopic } from "../types";
import { siteName } from "../stories";
import { decodeEntities } from "../text";
import { fetchText } from "../http";
import { keep } from "./keep";
import { TTL } from "./ttl";

const API = "https://public.api.bsky.app/xrpc";
/** Search isn't open on the public address above; this one allows it without signing in (its robots.txt welcomes apps). */
const SEARCH_API = "https://api.bsky.app/xrpc";

interface BskyAuthor {
  did: string;
  handle: string;
  displayName?: string;
}
interface BskyFacet {
  index: { byteStart: number; byteEnd: number };
  features: { $type?: string; uri?: string }[];
}
interface BskyExternal {
  uri?: string;
  title?: string;
  description?: string;
  thumb?: string;
}
interface BskyEmbed {
  $type?: string;
  external?: BskyExternal;
  images?: { thumb?: string }[];
  media?: { external?: BskyExternal; images?: { thumb?: string }[] };
}
export interface BskyPost {
  uri: string;
  author: BskyAuthor;
  record: { text?: string; createdAt?: string; langs?: string[]; facets?: BskyFacet[] };
  embed?: BskyEmbed;
  likeCount?: number;
  repostCount?: number;
  replyCount?: number;
  indexedAt?: string;
}
interface FeedItem {
  post: BskyPost;
  reason?: unknown;
}

/** The feed or method needs a signed-in account (the public AppView answered 401 or 403). */
export class BlueskyAuthError extends Error {}

async function xrpc<T>(method: string, params: Record<string, string>, base = API): Promise<T> {
  try {
    const text = await fetchText(`${base}/${method}?${new URLSearchParams(params)}`, { timeoutMs: 10_000, headers: { Accept: "application/json" } });
    return JSON.parse(text) as T;
  } catch (err) {
    if (err instanceof Error && /HTTP 40[13]/.test(err.message)) throw new BlueskyAuthError("Bluesky asks to sign in for this");
    throw err;
  }
}

/** An account's own recent posts (no replies, reposts or pinned posts), newest first. */
export async function authorPosts(handle: string, limit = 30): Promise<{ posts: BskyPost[]; stale: boolean }> {
  const { value, stale } = await keep(`bsky:author:${handle}`, TTL.bluesky, async () => {
    const d = await xrpc<{ feed?: FeedItem[] }>("app.bsky.feed.getAuthorFeed", { actor: handle, filter: "posts_no_replies", limit: String(limit) });
    return (d.feed ?? []).filter((f) => !f.reason && f.post?.author?.handle === handle).map((f) => f.post);
  });
  return { posts: value, stale };
}

/** A custom feed's posts (no reposts). Throws BlueskyAuthError if the feed can't be read without signing in. */
export async function feedPosts(feedUri: string, limit = 60): Promise<{ posts: BskyPost[]; stale: boolean }> {
  const { value, stale } = await keep(`bsky:feed:${feedUri}`, TTL.blueskyTrending, async () => {
    const d = await xrpc<{ feed?: FeedItem[] }>("app.bsky.feed.getFeed", { feed: feedUri, limit: String(limit) });
    return (d.feed ?? []).filter((f) => !f.reason && f.post).map((f) => f.post);
  });
  return { posts: value, stale };
}

/** The most-liked English posts matching `query` since `since` (ISO date). */
export async function searchTopPosts(query: string, since: string, limit = 60): Promise<{ posts: BskyPost[]; stale: boolean }> {
  const { value, stale } = await keep(`bsky:search:${query}`, TTL.blueskySearch, async () => {
    const d = await xrpc<{ posts?: BskyPost[] }>("app.bsky.feed.searchPosts", { q: query, sort: "top", lang: "en", since, limit: String(limit) }, SEARCH_API);
    return d.posts ?? [];
  });
  return { posts: value, stale };
}

interface RawTrend {
  displayName?: string;
  description?: string;
  link?: string;
  postCount?: number;
  status?: string;
  category?: string;
}

/** Bluesky's trending topics in these categories (all of them when `categories` is empty). */
export async function trendingTopics(categories: string[], max = 8): Promise<TrendTopic[]> {
  const { value } = await keep("bsky:trends", TTL.blueskyTrending, async () => {
    const d = await xrpc<{ trends?: RawTrend[] }>("app.bsky.unspecced.getTrends", { limit: "25" });
    return d.trends ?? [];
  });
  return value
    .filter((t) => t.displayName && t.link?.startsWith("/") && (categories.length === 0 || categories.includes(t.category ?? "")))
    .slice(0, max)
    .map((t) => ({
      name: t.displayName!,
      description: t.description,
      url: `https://bsky.app${t.link}`,
      posts: t.postCount,
      status: t.status,
      category: t.category,
    }));
}

// ---------- turning a post into a Pulse item ----------

export function postUrl(p: BskyPost): string {
  const rkey = p.uri.split("/").pop() ?? "";
  return `https://bsky.app/profile/${p.author.handle}/post/${rkey}`;
}

function httpUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** The link card under a post (a link preview), if it has one. */
function linkCard(p: BskyPost): BskyExternal | undefined {
  const ext = p.embed?.external ?? p.embed?.media?.external;
  return httpUrl(ext?.uri) ? ext : undefined;
}

/**
 * The post's words without the shortened web addresses Bluesky shows for links ("reut.rs/4sls9Dq",
 * "www.bloomberg.com/opinion/news..."): the full link is in the link card anyway.
 */
export function postText(p: BskyPost): string {
  const text = p.record.text ?? "";
  const bytes = Buffer.from(text, "utf8");
  const cuts = (p.record.facets ?? [])
    .filter((f) => f.features.some((x) => x.$type?.endsWith("#link")))
    .map((f) => f.index)
    .filter(({ byteStart, byteEnd }) => {
      if (!(byteStart >= 0 && byteEnd <= bytes.length && byteEnd > byteStart)) return false;
      const shown = bytes.subarray(byteStart, byteEnd).toString("utf8");
      return /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(shown.trim()); // only links written as web addresses
    })
    .sort((a, b) => b.byteStart - a.byteStart);
  let out = bytes;
  for (const c of cuts) out = Buffer.concat([out.subarray(0, c.byteStart), out.subarray(c.byteEnd)]);
  return decodeEntities(out.toString("utf8"))
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** When it was posted. Some apps write odd dates, so it's never later than when Bluesky first saw it. */
function postedAt(p: BskyPost): string | null {
  const created = Date.parse(p.record.createdAt ?? "");
  const indexed = Date.parse(p.indexedAt ?? "");
  const t = Number.isFinite(created) && Number.isFinite(indexed) ? Math.min(created, indexed) : Number.isFinite(created) ? created : indexed;
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function firstLine(text: string, max = 200): string {
  const line = text.split("\n").find((l) => l.trim()) ?? "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** Plain text, at most `max` characters. Link cards sometimes carry the site's HTML ("<p>Everton&#8217;s..."). */
function clip(s: string | undefined, max = 220): string | undefined {
  const t = s ? decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim() : undefined;
  if (!t) return undefined;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** Words that almost every English sentence has, to leave out posts in other languages. */
const ENGLISH = /\b(the|a|an|of|to|in|and|is|are|for|on|with|as|at|by|from|that|this|it|was|has|have|will|be|after|says|new)\b/i;

export function looksEnglish(p: BskyPost): boolean {
  const langs = p.record.langs;
  if (langs?.length) return langs.some((l) => l.toLowerCase().startsWith("en"));
  const text = p.record.text ?? "";
  return text.split(/\s+/).length < 5 || ENGLISH.test(text);
}

/**
 * A post as a Pulse item. With a link card, the item's link is the linked article (so the reader can show it,
 * or say it's for subscribers) and the post is its text; without one, the link is the post itself.
 * `title`: "post" uses the post's first line as the headline, "card" uses the link card's title (Matt Levine's
 * posts are a line from Money Stuff, and the card has the newsletter's title).
 */
export function postToItem(p: BskyPost, opts: { section: SectionId; source?: string; title: "post" | "card"; withStats?: boolean }): NewsItem | null {
  const text = postText(p);
  const card = linkCard(p);
  const cardUrl = httpUrl(card?.uri);
  const cardTitle = clip(card?.title, 200);
  const title = (opts.title === "card" && cardTitle) || firstLine(text) || cardTitle;
  if (!title) return null;
  const web = postUrl(p);
  const summary = opts.title === "card" ? clip(text) : clip(card?.description) ?? (cardTitle !== title ? cardTitle : undefined);
  const likes = p.likeCount ?? 0;
  const reposts = p.repostCount ?? 0;
  return {
    id: web,
    title,
    link: cardUrl ?? web,
    source: opts.source || p.author.displayName?.trim() || p.author.handle,
    section: opts.section,
    publishedAt: postedAt(p),
    summary: summary && summary !== title ? summary : undefined,
    image: httpUrl(card?.thumb ?? p.embed?.images?.[0]?.thumb ?? p.embed?.media?.images?.[0]?.thumb),
    kind: "post",
    body: text || undefined,
    handle: `@${p.author.handle}`,
    links: cardUrl ? [{ label: `Read on ${siteName(cardUrl)}`, url: cardUrl }, { label: "Open on Bluesky", url: web }] : [{ label: "Open on Bluesky", url: web }],
    ...(opts.withStats ? { tag: `${likes.toLocaleString("en-GB")} ${likes === 1 ? "like" : "likes"} · ${reposts.toLocaleString("en-GB")} ${reposts === 1 ? "repost" : "reposts"}` } : {}),
  };
}

/** The most-liked recent English posts from a feed, as items (for "Trending on Bluesky"). */
export function trendingItems(posts: BskyPost[], section: SectionId, max = 6, now = Date.now()): NewsItem[] {
  return posts
    .filter((p) => looksEnglish(p) && (p.record.text ?? "").trim().length > 0)
    .filter((p) => {
      const t = Date.parse(postedAt(p) ?? "");
      return Number.isFinite(t) && now - t < 2 * 86_400_000; // the last 2 days (leaves out pinned posts)
    })
    .sort((a, b) => score(b) - score(a))
    .slice(0, max)
    .map((p) => postToItem(p, { section, title: "post", withStats: true }))
    .filter((it): it is NewsItem => it !== null);
}

function score(p: BskyPost): number {
  return (p.likeCount ?? 0) + 2 * (p.repostCount ?? 0) + (p.replyCount ?? 0);
}
