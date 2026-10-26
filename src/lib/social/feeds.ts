// RSS and Atom feeds for the trusted sources and builder finds (podcast, BBC gossip, The Athletic, Simon Willison,
// Latent Space, Net Interest, FT Alphaville, The Economist, Bellingcat). Each feed is kept for 12 minutes.
// - Big feeds (Latent Space's is about 1.5 MB) are cut down to their newest items before reading, and only the
//   trimmed items (headline, summary, link) are kept, never the whole feed.
// - When a feed includes each story's full text (Simon Willison, Net Interest, Bellingcat), that text is remembered
//   for the reader (feedBodies.ts), so opening the story doesn't download the page.
// - Podcast episodes keep their audio file, so the reader can play them.

import Parser from "rss-parser";
import { rememberFeedBody } from "../feedBodies";
import { fetchText } from "../http";
import { decodeEntities } from "../text";
import type { NewsItem, SectionId } from "../types";
import { keep } from "./keep";
import { TTL } from "./ttl";

type FeedEntry = Parser.Item & {
  "content:encoded"?: string;
  "media:content"?: { $?: { url?: string; medium?: string } };
  "media:thumbnail"?: { $?: { url?: string } };
  "itunes:image"?: { $?: { href?: string } };
  description?: string;
  summary?: string;
};

const parser: Parser<{ image?: { url?: string } }, FeedEntry> = new Parser({
  timeout: 12_000,
  customFields: {
    item: [
      ["content:encoded", "content:encoded"],
      ["media:content", "media:content", { keepArray: false }],
      ["media:thumbnail", "media:thumbnail", { keepArray: false }],
      ["itunes:image", "itunes:image"],
      ["description", "description"],
    ],
  },
});

export interface FeedOptions {
  source: string;
  section: SectionId;
  /** How many of the newest items to keep. */
  max?: number;
  /** Remember each story's full text for the reader, when the feed has it. */
  keepText?: boolean;
  /** Podcast feeds: keep each episode's audio file. */
  podcast?: boolean;
  /** Take the summary from the item's HTML rather than the parser's text version (Product Hunt's has odd gaps). */
  summaryFromHtml?: boolean;
}

function stripHtml(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function clip(s: string | undefined, max = 220): string | undefined {
  if (!s) return undefined;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

function httpUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Sign-up lines and "The post ... appeared first on ..." footers that some feeds put in every summary. */
function dropBoilerplate(text: string): string {
  return text
    .replace(/^\s*Sign up here to receive[^.]*\.\s*/i, "")
    .replace(/\s*The post .{3,300}? appeared first on [^.]+\.?\s*$/i, "")
    .replace(/\s*See Privacy Policy at \S+( and California Privacy Notice at \S+)?\.?\s*$/i, "")
    .trim();
}

function dropBoilerplateHtml(html: string): string {
  return html
    .replace(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?Sign up here to receive(?:(?!<\/p>)[\s\S])*?<\/p>/i, "")
    .replace(/<p\b[^>]*>(?:(?!<\/p>)[\s\S])*?appeared first on(?:(?!<\/p>)[\s\S])*?<\/p>\s*$/i, "");
}

/** Keeps just the first items of a big feed, so it reads quickly and stays small in memory. */
function firstItems(xml: string, count: number): string {
  if (xml.length < 400_000) return xml;
  const atom = !xml.includes("</item>") && xml.includes("</entry>");
  const end = atom ? "</entry>" : "</item>";
  let idx = 0;
  for (let i = 0; i < count; i++) {
    const next = xml.indexOf(end, idx);
    if (next === -1) return xml;
    idx = next + end.length;
  }
  return `${xml.slice(0, idx)}${atom ? "</feed>" : "</channel></rss>"}`;
}

function imageOf(it: FeedEntry): string | undefined {
  const media = it["media:thumbnail"]?.$?.url ?? (it["media:content"]?.$?.medium !== "video" ? it["media:content"]?.$?.url : undefined);
  if (media) return httpUrl(media);
  if (it.enclosure?.url && it.enclosure.type?.startsWith("image")) return httpUrl(it.enclosure.url);
  const html = it["content:encoded"] ?? it.content ?? it.description ?? "";
  return httpUrl(html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, "&"));
}

/** A podcast's audio link, without the tag the host adds to say which browser the feed was read in. */
function audioOf(it: FeedEntry): string | undefined {
  const url = httpUrl(it.enclosure?.url);
  if (!url || (it.enclosure?.type && !it.enclosure.type.startsWith("audio"))) return undefined;
  const u = new URL(url);
  u.searchParams.delete("rss_browser");
  return u.toString().replace(/\?$/, "");
}

function toIso(d: string | undefined): string | null {
  const t = d ? Date.parse(d) : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

async function load(url: string, opts: FeedOptions): Promise<NewsItem[]> {
  const max = opts.max ?? 12;
  const xml = firstItems(await fetchText(url, { timeoutMs: 12_000 }), max + 5);
  const feed = await parser.parseString(xml);
  const items: NewsItem[] = [];
  for (const it of (feed.items ?? []).slice(0, max)) {
    const title = it.title ? stripHtml(it.title) : "";
    const audio = opts.podcast ? audioOf(it) : undefined;
    const link = httpUrl(it.link) ?? (typeof it.guid === "string" ? httpUrl(it.guid) : undefined) ?? audio;
    if (!title || !link) continue;
    // Atom feeds (Simon Willison) put the post in <summary>; RSS feeds in content:encoded or the description.
    const fullHtml = it["content:encoded"] || it.summary || it.content || "";
    if (opts.keepText && fullHtml) rememberFeedBody(link, title, dropBoilerplateHtml(fullHtml));
    const summarySource = opts.summaryFromHtml ? it.content || it.summary || it.contentSnippet : it.contentSnippet || it.description || it.summary || it.content;
    let summaryText = dropBoilerplate(stripHtml(summarySource || ""));
    // Some feeds start the summary with the headline again (Simon Willison's posts do).
    if (summaryText.toLowerCase().startsWith(title.toLowerCase())) summaryText = summaryText.slice(title.length).replace(/^[\s:.\-–—]+/, "");
    items.push({
      id: opts.podcast && audio ? `pod-${audio}` : link,
      title,
      link,
      source: opts.source,
      section: opts.section,
      publishedAt: toIso(it.isoDate ?? it.pubDate),
      summary: clip(summaryText),
      image: httpUrl(it["itunes:image"]?.$?.href) ?? imageOf(it) ?? (opts.podcast ? httpUrl(feed.image?.url) : undefined),
      ...(opts.podcast && audio
        ? { kind: "podcast" as const, audio, body: summaryText || undefined, links: [{ label: "Open the audio file", url: audio }] }
        : {}),
    });
  }
  return items;
}

/** A feed's newest items (kept 12 minutes), plus whether they're an older copy because the feed didn't answer. */
export async function feedItems(url: string, opts: FeedOptions): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { value, stale } = await keep(`feed:${opts.section}:${url}`, TTL.rss, () => load(url, opts));
  return { items: value, stale };
}
