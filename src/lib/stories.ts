// Helpers for laying out stories on the page. Safe to use in the browser.

import type { NewsItem } from "./types";

function newest(a: NewsItem, b: NewsItem): number {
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

/** Where the "Read on ..." button goes, in words. */
export function readOnLabel(item: NewsItem): string {
  try {
    const host = new URL(item.link).hostname.replace(/^www\./, "");
    // Hacker News items link straight to the article, which lives on another site.
    if (item.source === "Hacker News" && host !== "news.ycombinator.com") return host;
  } catch {
    // keep the source name
  }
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
};

export function publisherName(item: NewsItem): string {
  return PUBLISHERS[item.source] ?? readOnLabel(item);
}
