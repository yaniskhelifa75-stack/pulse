// Downloads every news source, turns each into the same simple shape (NewsItem),
// and groups them by section. A broken source never breaks the others.

import Parser from "rss-parser";
import { cached } from "./cache";
import { rememberFeedBody } from "./feedBodies";
import { GuardianKeyError, guardianList } from "./guardian";
import { errorMessage, fetchJson, fetchText } from "./http";
import { telegramPosts } from "./social/telegram";
import { telegramItem } from "./social/trustedItems";
import { GAMES, SECTIONS, type SectionDef, type SourceDef } from "./sources";
import { decodeEntities } from "./text";
import type { GameId, NewsItem, NewsResponse, SectionFeed, SourceStatus } from "./types";

const PER_SOURCE = 15;
const PER_SECTION = 45;
const FEED_TTL = 4 * 60 * 1000; // keep each feed for 4 minutes (the page refreshes every 5)
// The Guardian's list: 10 minutes, so a whole day stays well inside its 500 free calls. Its cache name doesn't start
// with "news:", so the Refresh button (which clears "news:...") doesn't spend extra calls on it.
const GUARDIAN_TTL = 10 * 60 * 1000;
// The page never waits longer than this for one source. A slower one (Rockstar Intel can take 15 s) shows its last good
// copy, or sits this round out, while its download carries on in the background and is ready for the next refresh.
const SOURCE_WAIT_MS = 4_000;

type RssItem = Parser.Item & {
  "media:content"?: { $?: { url?: string; medium?: string; type?: string } } | { $?: { url?: string } }[];
  "media:thumbnail"?: { $?: { url?: string } } | { $?: { url?: string } }[];
  "media:group"?: { "media:content"?: { $?: { url?: string } }[] };
  "content:encoded"?: string;
  /** PC Gamer puts each story's full text here. */
  "dc:content"?: string;
  description?: string;
};

const parser: Parser<Record<string, unknown>, RssItem> = new Parser({
  timeout: 10_000,
  customFields: {
    item: [
      ["media:content", "media:content", { keepArray: false }],
      ["media:thumbnail", "media:thumbnail", { keepArray: false }],
      ["media:group", "media:group"],
      ["content:encoded", "content:encoded"],
      ["dc:content", "dc:content"],
      ["description", "description"],
    ],
  },
});

// ---------- small text helpers ----------

function stripHtml(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function clip(s: string | undefined, max = 220): string | undefined {
  if (!s) return undefined;
  const t = stripHtml(s);
  if (!t) return undefined;
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function toIso(d: string | undefined | null): string | null {
  if (!d) return null;
  const t = Date.parse(d);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function firstUrl(v: unknown): string | undefined {
  if (!v) return undefined;
  if (Array.isArray(v)) return firstUrl(v[0]);
  if (typeof v === "object" && v && "$" in v) {
    const url = (v as { $?: { url?: string } }).$?.url;
    return url || undefined;
  }
  return undefined;
}

function imageFor(item: RssItem): string | undefined {
  const fromMedia =
    firstUrl(item["media:thumbnail"]) ??
    firstUrl(item["media:content"]) ??
    firstUrl(item["media:group"]?.["media:content"]);
  if (fromMedia) return fromMedia;
  if (item.enclosure?.url && (!item.enclosure.type || item.enclosure.type.startsWith("image"))) return item.enclosure.url;
  const html = item["content:encoded"] ?? item.content ?? item.description ?? "";
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m?.[1];
}

function safeLink(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Feeds that include each story's full text, which the in-app reader can use straight away. */
const FULL_TEXT_FEEDS = new Set(["ign", "pcgamer"]);

/** Some feeds (PC Gamer) are several MB because they include full articles; keep just the first items. */
function trimFeed(xml: string, maxItems = 30): string {
  if (xml.length < 1_500_000) return xml;
  let idx = 0;
  for (let i = 0; i < maxItems; i++) {
    const next = xml.indexOf("</item>", idx);
    if (next === -1) return xml;
    idx = next + "</item>".length;
  }
  return `${xml.slice(0, idx)}</channel></rss>`;
}

// ---------- one loader per kind of source ----------

/** Which of `games` a headline names (the first one), if any. */
function gameIn(title: string, games: GameId[]): GameId | undefined {
  return games.find((g) => GAMES[g].match.test(title));
}

async function loadRss(src: SourceDef & { kind: "rss" }, section: SectionDef["id"]): Promise<NewsItem[]> {
  const xml = trimFeed(await fetchText(src.url, { timeoutMs: src.timeoutMs }));
  const feed = await parser.parseString(xml);
  const items: NewsItem[] = [];
  for (const it of feed.items ?? []) {
    const link = safeLink(it.link ?? (typeof it.guid === "string" && it.guid.startsWith("http") ? it.guid : undefined));
    let title = it.title ? stripHtml(it.title) : "";
    if (!link || !title) continue;
    if (src.stripSuffix && title.endsWith(src.stripSuffix)) title = title.slice(0, -src.stripSuffix.length).trim();
    // Gaming: only stories about the followed games (a general site's other stories, GTA Online on a GTA site...).
    const game = src.game ?? (src.keepGames ? gameIn(title, src.keepGames) : undefined);
    if (src.keepGames && !game) continue;
    if (FULL_TEXT_FEEDS.has(src.id)) rememberFeedBody(link, title, it["content:encoded"] || it["dc:content"]);
    items.push({
      id: link,
      title,
      link,
      source: src.name,
      section,
      publishedAt: toIso(it.isoDate ?? it.pubDate),
      summary: clip(it.contentSnippet ?? it.summary ?? it.description),
      image: safeLink(imageFor(it)) ?? undefined,
      ...(game ? { game } : {}),
      ...(src.voice ? { voice: src.voice } : {}),
    });
  }
  return newestFirst(items).slice(0, PER_SOURCE);
}

interface EspnArticle {
  headline?: string;
  description?: string;
  published?: string;
  type?: string;
  images?: { url?: string }[];
  links?: { web?: { href?: string } };
}

async function loadEspnNews(src: SourceDef & { kind: "espn-news" }, section: SectionDef["id"]): Promise<NewsItem[]> {
  const results = await Promise.allSettled(
    src.leagues.map((lg) =>
      fetchJson<{ articles?: EspnArticle[] }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/${lg}/news?limit=12`),
    ),
  );
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    for (const a of r.value.articles ?? []) {
      const link = safeLink(a.links?.web?.href);
      if (!link || !a.headline || seen.has(link)) continue;
      seen.add(link);
      items.push({
        id: link,
        title: stripHtml(a.headline),
        link,
        source: src.name,
        section,
        publishedAt: toIso(a.published),
        summary: clip(a.description),
        image: safeLink(a.images?.[0]?.url) ?? undefined,
      });
    }
  }
  if (items.length === 0 && results.every((r) => r.status === "rejected")) {
    throw (results[0] as PromiseRejectedResult).reason;
  }
  return newestFirst(items).slice(0, PER_SOURCE);
}

interface HnHit {
  objectID: string;
  title?: string;
  url?: string | null;
  points?: number;
  num_comments?: number;
  created_at?: string;
}

const AI_WORDS =
  /\b(AI|A\.I\.|AGI|LLMs?|GPT[\w.-]*|ChatGPT|OpenAI|Anthropic|Claude|Gemini|DeepMind|Llama|Mistral|Copilot|machine learning|deep learning|neural|transformers?|chatbots?|agents?|agentic|inference|diffusion)\b/i;

async function loadHn(src: SourceDef & { kind: "hn" }, section: SectionDef["id"]): Promise<NewsItem[]> {
  const url =
    `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(src.query)}` +
    `&tags=story&numericFilters=points%3E%3D${src.minPoints}&hitsPerPage=60&typoTolerance=false`;
  const data = await fetchJson<{ hits?: HnHit[] }>(url);
  const items: NewsItem[] = [];
  for (const h of data.hits ?? []) {
    if (!h.title || !AI_WORDS.test(h.title)) continue;
    const discussion = `https://news.ycombinator.com/item?id=${h.objectID}`;
    const link = safeLink(h.url ?? undefined) ?? discussion;
    items.push({
      id: `hn-${h.objectID}`,
      title: stripHtml(h.title),
      link,
      source: src.name,
      section,
      publishedAt: toIso(h.created_at),
      summary: `${h.points ?? 0} points · ${h.num_comments ?? 0} comments on Hacker News`,
    });
  }
  return items.slice(0, PER_SOURCE);
}

/** A bare "starting XI" or "line-ups" post (the picture of the team sheet isn't kept; each match's page has the line-ups). */
function lineupOnly(text: string): boolean {
  return text.length < 90 && /\b(starting (xi|11|line-?up)|line-?ups?)\b/i.test(text);
}

/** A Telegram channel's newest posts (Fabrizio Romano's), as news. Only the newest page is asked for. */
async function loadTelegram(src: SourceDef & { kind: "telegram" }, section: SectionDef["id"]): Promise<NewsItem[]> {
  const { posts } = await telegramPosts(src.channel, src.xHandle, 0);
  return posts
    .filter((p) => !lineupOnly(p.text))
    .map((p) => telegramItem(p, src.name, section, src.xHandle))
    .slice(0, PER_SOURCE);
}

function loadSource(src: SourceDef, section: SectionDef["id"]): Promise<NewsItem[]> {
  if (src.kind === "guardian") {
    return cached(`guardian:list:${src.guardianSection}`, GUARDIAN_TTL, () => guardianList(src.guardianSection, src.name, section));
  }
  return cached(`news:${src.id}`, FEED_TTL, () => {
    switch (src.kind) {
      case "rss":
        return loadRss(src, section);
      case "espn-news":
        return loadEspnNews(src, section);
      case "hn":
        return loadHn(src, section);
      case "telegram":
        return loadTelegram(src, section);
    }
  });
}

/** Each source's last good list, kept for when it's slow or down (this server's memory only). */
const lastGood = new Map<string, NewsItem[]>();

class SlowSourceError extends Error {
  constructor() {
    super(`slow (over ${SOURCE_WAIT_MS / 1000} s), will be ready at the next refresh`);
  }
}

/**
 * loadSource, but never waiting more than SOURCE_WAIT_MS: a slow or failing source gives its last good list instead
 * (with a note why), so one slow website can't hold up all the news. `note` is set when the list isn't fresh.
 */
async function loadSourceInTime(src: SourceDef, section: SectionDef["id"]): Promise<{ items: NewsItem[]; note?: string }> {
  const job = loadSource(src, section).then((items) => {
    lastGood.set(src.id, items);
    return items;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new SlowSourceError()), SOURCE_WAIT_MS);
  });
  try {
    return { items: await Promise.race([job, late]) };
  } catch (err) {
    job.catch(() => {}); // still running (or failed): fine, nobody is waiting for it now
    const kept = lastGood.get(src.id);
    if (kept && !(err instanceof GuardianKeyError)) return { items: kept, note: `${errorMessage(err)}; showing its last copy` };
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- putting it together ----------

function newestFirst(items: NewsItem[]): NewsItem[] {
  return [...items].sort((a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0));
}

/** Drop a summary that just repeats the headline (common on ESPN). */
function tidySummary(it: NewsItem): NewsItem {
  if (!it.summary) return it;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const s = norm(it.summary);
  const t = norm(it.title);
  return s === t || t.startsWith(s) || s.startsWith(t) ? { ...it, summary: undefined } : it;
}

function dedupe(items: NewsItem[]): NewsItem[] {
  const seen = new Set<string>();
  return items.filter((it) => {
    const key = it.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (seen.has(key) || seen.has(it.link)) return false;
    seen.add(key);
    seen.add(it.link);
    return true;
  });
}

/** Prefer items from the last `days` days (falls back to everything if a section is quiet), newest first. */
function keepRecent(sorted: NewsItem[], max: number, days = 3): NewsItem[] {
  const recent = sorted.filter((it) => !it.publishedAt || Date.now() - Date.parse(it.publishedAt) < days * 86_400_000);
  const pool = recent.length >= 12 ? recent : sorted;
  return newestFirst(pool).slice(0, max);
}

/**
 * keepRecent for each game on its own, so a quieter game (Siege) keeps its stories next to a busy one (GTA 6).
 * Nothing older than 90 days.
 */
function keepRecentPerGame(sorted: NewsItem[], max: number, days?: number): NewsItem[] {
  const groups = new Map<string, NewsItem[]>();
  for (const it of sorted) {
    if (it.publishedAt && Date.now() - Date.parse(it.publishedAt) > 90 * 86_400_000) continue;
    groups.set(it.game ?? "", [...(groups.get(it.game ?? "") ?? []), it]);
  }
  return newestFirst([...groups.values()].flatMap((g) => keepRecent(g, max, days))).slice(0, max);
}

async function loadSection(section: SectionDef): Promise<SectionFeed> {
  const results = await Promise.allSettled(section.sources.map((s) => loadSourceInTime(s, section.id)));
  const sources: SourceStatus[] = [];
  let items: NewsItem[] = [];
  results.forEach((r, i) => {
    const s = section.sources[i];
    if (r.status === "fulfilled") {
      items = items.concat(r.value.items);
      sources.push({ id: s.id, name: s.name, homepage: s.homepage, ok: true, count: r.value.items.length, ...(r.value.note ? { error: r.value.note } : {}) });
    } else {
      const hint = r.reason instanceof GuardianKeyError ? r.reason.hint : undefined;
      sources.push({ id: s.id, name: s.name, homepage: s.homepage, ok: false, count: 0, error: errorMessage(r.reason), ...(hint ? { hint } : {}) });
    }
  });
  const sorted = dedupe(newestFirst(items));
  const max = section.maxItems ?? PER_SECTION;
  items = (sorted.some((it) => it.game) ? keepRecentPerGame(sorted, max, section.recentDays) : keepRecent(sorted, max, section.recentDays)).map(tidySummary);
  return { section: section.id, items, sources };
}

export async function getAllNews(): Promise<NewsResponse> {
  const sections = await Promise.all(SECTIONS.map(loadSection));
  return { fetchedAt: new Date().toISOString(), sections };
}
