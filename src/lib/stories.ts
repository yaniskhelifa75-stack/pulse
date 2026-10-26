// Helpers for laying out stories on the page. Safe to use in the browser.

import type { NewsItem } from "./types";

/** Sort order: newest first (stories without a date last). */
export function newest(a: NewsItem, b: NewsItem): number {
  return (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0);
}

/** Newest first, but at most `perSource` items from any one source, so a block shows a mix. */
export function mixedTop(items: NewsItem[], max: number, perSource = 2): NewsItem[] {
  const picked: NewsItem[] = [];
  const counts = new Map<string, number>();
  for (const it of items) {
    if (picked.length >= max) break;
    const c = counts.get(it.source) ?? 0;
    if (c >= perSource) continue;
    counts.set(it.source, c + 1);
    picked.push(it);
  }
  // A quiet section with only one or two sources: top up with whatever is newest.
  for (const it of items) {
    if (picked.length >= max) break;
    if (!picked.includes(it)) picked.push(it);
  }
  return picked.sort(newest);
}

/** The lead story: the newest of the first six that has a picture, otherwise simply the newest. */
export function splitLead(items: NewsItem[]): { lead: NewsItem | undefined; rest: NewsItem[] } {
  const lead = items.slice(0, 6).find((it) => it.image) ?? items[0];
  return { lead, rest: items.filter((it) => it !== lead) };
}

const WIDTH = { sm: 400, md: 800, lg: 1200 } as const;

/**
 * A smaller copy of a big article photo, for sites that resize on request: WordPress sites
 * (Al Jazeera, TechCrunch) take "?resize=W,H" and CNBC takes "w=...&h=...". Article pages
 * usually point at a 1200-1920px original, far bigger than a card needs.
 */
function smallerCopy(url: string, width: number): string | undefined {
  const wp = url.match(/([?&]resize=)(\d+)(,|%2C)(\d+)/i);
  if (wp && Number(wp[2]) > width) {
    const h = Math.round((Number(wp[4]) * width) / Number(wp[2]));
    return url.replace(wp[0], `${wp[1]}${width}${wp[3]}${h}`);
  }
  const cnbc = url.match(/^https:\/\/image\.cnbcfm\.com\/.*[?&]w=(\d+)&h=(\d+)/);
  if (cnbc && Number(cnbc[1]) > width) {
    const h = Math.round((Number(cnbc[2]) * width) / Number(cnbc[1]));
    return url.replace(/([?&])w=\d+&h=\d+/, `$1w=${width}&h=${h}`);
  }
  return undefined;
}

/**
 * Image URLs to try, best first. Some feeds escape "&" inside the link, and BBC's feeds point at a
 * 240px-wide copy of the photo; BBC serves the same photo larger by changing that number. Big article
 * photos are swapped for a card-sized copy where the site allows it.
 * If the resized copy fails, the card falls back to the original link.
 */
export function imageCandidates(url: string | undefined, size: "sm" | "md" | "lg"): string[] {
  if (!url) return [];
  const clean = url.replace(/&#0?38;|&amp;/g, "&");
  const out: string[] = [];
  const bbc = clean.match(/^(https:\/\/ichef\.bbci\.co\.uk\/(?:ace|news)\/(?:standard|wide)\/)(\d+)(\/.+)$/);
  if (bbc && size !== "sm") out.push(`${bbc[1]}${size === "lg" ? 976 : 624}${bbc[3]}`);
  const smaller = smallerCopy(clean, WIDTH[size]);
  if (smaller) out.push(smaller);
  out.push(clean);
  return [...new Set(out)];
}

/** "BBC Sport" -> "BBC", "The Verge" -> "V", "Hacker News" -> "H". Used on the fallback tile. */
export function sourceInitial(source: string): string {
  const s = source.replace(/^@/, "").replace(/^the\s+/i, "").trim();
  const first = s.split(/\s+/)[0] ?? "";
  if (/^[A-Z0-9]{2,4}$/.test(first)) return first;
  return (s.match(/[A-Za-z0-9]/)?.[0] ?? "•").toUpperCase();
}

/** A small stable number from a string, used to vary the fallback tiles. */
export function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Sites' names in sentences like "For The Athletic subscribers" or "Read on Reuters". */
const SITE_NAMES: [string, string][] = [
  ["nytimes.com/athletic", "The Athletic"],
  ["nytimes.com", "The New York Times"],
  ["bloomberg.com", "Bloomberg"],
  ["reuters.com", "Reuters"],
  ["reut.rs", "Reuters"],
  ["ft.com", "FT"],
  ["wsj.com", "WSJ"],
  ["economist.com", "The Economist"],
  ["theguardian.com", "The Guardian"],
  ["bbc.co.uk", "BBC"],
  ["bbc.com", "BBC"],
  ["apnews.com", "AP"],
  ["bellingcat.com", "Bellingcat"],
  ["github.com", "GitHub"],
  ["youtube.com", "YouTube"],
  ["t.me", "Telegram"],
  ["bsky.app", "Bluesky"],
  ["x.com", "X"],
];

/** "https://www.nytimes.com/athletic/123/..." -> "The Athletic"; unknown sites by their address ("propublica.org"). */
export function siteName(link: string): string {
  try {
    const u = new URL(link);
    const host = u.hostname.replace(/^www\./, "");
    const where = `${host}${u.pathname}`;
    const hit = SITE_NAMES.find(([site]) => {
      if (where === site || where.startsWith(`${site}/`)) return true;
      return !site.includes("/") && host.endsWith(`.${site}`); // e.g. "edition.bbc.com"
    });
    return hit?.[1] ?? host;
  } catch {
    return "the site";
  }
}

/**
 * Whether the reader looks the item's link up through /api/article: articles, GitHub repositories (their README)
 * and posts that link to a story. Not videos, podcasts, release notes or posts on their own (their text came with them).
 */
export function readsArticle(item: NewsItem): boolean {
  if (!item.kind || item.kind === "repo") return true;
  if (item.kind !== "post") return false;
  try {
    const host = new URL(item.link).hostname.replace(/^www\./, "");
    return !["t.me", "bsky.app", "x.com", "twitter.com"].includes(host);
  } catch {
    return false;
  }
}

/** Where the "Read on ..." button goes, in words. */
export function readOnLabel(item: NewsItem): string {
  try {
    const host = new URL(item.link).hostname.replace(/^www\./, "");
    // Hacker News items link straight to the article, which lives on another site.
    if ((item.source === "Hacker News" || item.source === "Show HN") && host !== "news.ycombinator.com") return host;
  } catch {
    // keep the source name
  }
  // A post that links to a story: name the story's site ("The Athletic"), not the person who posted it.
  if (item.kind === "post" && readsArticle(item)) return siteName(item.link);
  return item.source;
}

/** The publisher behind a feed, for sentences like "For FT subscribers" ("FT M&A" -> "FT", "CNBC Earnings" -> "CNBC"). */
const PUBLISHERS: Record<string, string> = {
  "FT M&A": "FT",
  "NYT DealBook": "New York Times",
  "CNBC Finance": "CNBC",
  "CNBC Investing": "CNBC",
  "CNBC Earnings": "CNBC",
  "BBC World": "BBC",
  "BBC Sport": "BBC Sport",
  "BBC Sport gossip": "BBC Sport",
  "FT Alphaville": "FT",
};

export function publisherName(item: NewsItem): string {
  return PUBLISHERS[item.source] ?? readOnLabel(item);
}
