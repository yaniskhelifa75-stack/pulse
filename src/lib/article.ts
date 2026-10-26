// Reads an article so it can be shown inside Pulse instead of sending you to the publisher's site.
// For one link, in this order:
//  1. Is it a public web page? (safeUrl.ts) Is it a kind of page we can read at all? (linkKinds.ts: videos,
//     subscriber-only sites, live pages and so on are never downloaded.)
//  2. IGN, PC Gamer, Simon Willison, Net Interest, Bellingcat: their feed already had the full text (feedBodies.ts).
//     The Guardian: only ever through its official API (guardian.ts): the text that came with the list of
//     stories, or one API call. Its web pages are never downloaded.
//     GitHub repositories: their README, through GitHub's API (social/github.ts). github.com is never downloaded.
//  3. ESPN: its free API (extract/sites.ts).
//  4. Otherwise download the page (at most 3 MB, 7 seconds; never when the site's robots.txt says no, see robots.ts),
//     then take the text from, in order:
//     the page's structured data (JSON-LD), the known story container for that site, or Mozilla's
//     Readability (the "reader view" from Firefox), which finds the main text on any page.
//  5. Check it looks like a real article (enough text, not a "subscribe to continue" stub), then pick the
//     key points and work out the reading time.
// Results are remembered: a readable article for 6 hours, "can't be read" for a day, a bot check for
// 10 minutes. Failures (timeouts, server errors) aren't remembered, so "Try again" really tries again.

import { Readability } from "@mozilla/readability";
import { rememberArticleImage } from "./articleImage";
import { cached } from "./cache";
import { countWords, parseDocument, stripHeavy, textToBlocks, toBlocks } from "./extract/dom";
import { readMeta } from "./extract/meta";
import { espnArticle, siteContainer } from "./extract/sites";
import { feedBody } from "./feedBodies";
import { GuardianKeyError, GuardianLimitError, guardianArticle } from "./guardian";
import { RefusedUrlError, fetchPage, type FetchedPage } from "./http";
import { keyPoints } from "./keyPoints";
import { apiReader, classifyLink } from "./linkKinds";
import { GithubLimitError, readme, repoFromUrl } from "./social/github";
import { RobotsDisallowedError } from "./robots";
import { allowedUrl, normalizeUrl, withoutTracking } from "./safeUrl";
import { decodeEntities } from "./text";
import type { ArticleBlock, ArticleResponse, UnavailableReason } from "./types";

const HOUR = 60 * 60 * 1000;
const MIN_CHARS = 600;
const MIN_BLOCKS = 3;
const WORDS_PER_MINUTE = 230;

/** Pages that are a bot check rather than the article. */
const CHALLENGE = /(cf-browser-verification|challenge-platform|cf-chl-|<title>\s*just a moment|px-captcha|_incapsula_resource|datadome|captcha-delivery|<title>\s*access denied|please enable js and disable any ad blocker|are you a robot|verify you are human)/i;
/** "Subscribe to keep reading" stubs. */
const PAYWALL_TEXT = /(subscribe to (continue|keep) reading|to continue reading|this (article|story|content) is (only )?(available )?(for|to) (subscribers|members)|already a (subscriber|member)\?|subscribe now to read|create a free account to (continue|read)|log in to continue reading|become a member to read)/i;

type Unavailable = Extract<ArticleResponse, { status: "unavailable" }>;
type Result = ArticleResponse & { /** How long to remember it; 0 = not at all. */ ttl?: number };

function unavailable(url: string, reason: UnavailableReason, description?: string, ttl = 24 * HOUR): Result {
  return { status: "unavailable", url, reason, ...(description ? { description: decodeEntities(description) } : {}), ttl };
}

function enoughText(blocks: ArticleBlock[]): boolean {
  const chars = blocks.reduce((n, b) => n + b.text.length, 0);
  return chars >= MIN_CHARS && blocks.length >= MIN_BLOCKS;
}

function finish(url: string, blocks: ArticleBlock[], title: string): Result {
  const words = countWords(blocks);
  return {
    status: "ok",
    url,
    keyPoints: keyPoints(blocks, title),
    blocks,
    words,
    minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)),
    ttl: 6 * HOUR,
  };
}

/** Readability, the "reader view" from Firefox. Returns null if it finds nothing or the page is too big for it. */
function readability(doc: Document): { blocks: ArticleBlock[]; title?: string } | null {
  try {
    const article = new Readability<Element>(doc, { serializer: (el) => el as Element, maxElemsToParse: 40_000, charThreshold: 400 }).parse();
    if (!article?.content) return null;
    return { blocks: toBlocks(article.content), title: article.title ?? undefined };
  } catch {
    return null;
  }
}

async function readPage(u: URL, url: string): Promise<Result> {
  // Fast paths that don't download the page.
  const fromFeed = feedBody(url);
  if (fromFeed) {
    const blocks = toBlocks(parseDocument(stripHeavy(fromFeed.html)).body);
    if (enoughText(blocks)) return finish(url, blocks, fromFeed.title);
  }
  const espn = await espnArticle(u);
  if (espn) {
    if (espn.kind !== "ok") return unavailable(url, espn.kind, espn.description);
    const blocks = toBlocks(parseDocument(espn.html).body);
    return enoughText(blocks) ? finish(url, blocks, espn.headline ?? "") : unavailable(url, "notext");
  }

  let page: FetchedPage;
  try {
    page = await fetchPage(withoutTracking(u).toString(), { timeoutMs: 7_000, maxBytes: 3_000_000, check: allowedUrl });
  } catch (err) {
    // The site's robots.txt asks apps not to read this page: say so (and remember it for a day).
    if (err instanceof RobotsDisallowedError) return unavailable(url, "blocked");
    throw err;
  }

  // Redirected to a video, a paywall, a live page...?
  const finalUrl = allowedUrl(page.finalUrl) ?? u;
  const kind = classifyLink(finalUrl.toString());
  if (kind !== "article") return unavailable(url, kind);

  const { status } = page;
  if (status === 402) return unavailable(url, "paywall");
  if (status === 401 || status === 403 || status === 451) return unavailable(url, "blocked");
  if (status === 404 || status === 410) return unavailable(url, "notext");
  if (status === 429) return unavailable(url, "blocked", undefined, 10 * 60 * 1000);
  if (status >= 500) return unavailable(url, "failed", undefined, 0);
  if (status >= 400) return unavailable(url, "notext");
  if (!page.html) return unavailable(url, /pdf/i.test(page.contentType) ? "unsupported" : "notext");
  // ESPN's bot check answers "202 Accepted" with an empty page; others show a challenge page.
  if (status === 202 || (CHALLENGE.test(page.html.slice(0, 200_000)) && page.html.length < 400_000)) {
    return unavailable(url, "blocked", undefined, 10 * 60 * 1000);
  }

  rememberArticleImage(u.toString(), page.html, finalUrl.toString());

  const meta = readMeta(page.html);
  const title = meta.headline ?? meta.ogTitle ?? "";
  if (meta.free === false) return unavailable(url, "paywall", meta.description);
  if (meta.isLive) return unavailable(url, "live", meta.description);

  let blocks: ArticleBlock[] = [];
  // 1. Structured data: only when it really is the story, split into paragraphs.
  if (meta.articleBody && meta.articleBody.length >= MIN_CHARS) {
    const fromLd = textToBlocks(decodeEntities(meta.articleBody));
    if (enoughText(fromLd)) blocks = fromLd;
  }
  let readTitle: string | undefined;
  if (!enoughText(blocks)) {
    const doc = parseDocument(stripHeavy(page.html));
    // 2. The story container on sites we know.
    const box = siteContainer(finalUrl, doc);
    if (box) blocks = toBlocks(box);
    // 3. Readability, for every other site.
    if (!enoughText(blocks)) {
      const r = readability(doc);
      if (r) {
        blocks = r.blocks;
        readTitle = r.title;
      }
    }
  }

  const text = blocks.map((b) => b.text).join(" ");
  if (!enoughText(blocks)) return unavailable(url, meta.isVideo ? "video" : PAYWALL_TEXT.test(page.html) ? "paywall" : "notext", meta.description);
  if (text.length < 2_000 && PAYWALL_TEXT.test(text)) return unavailable(url, "paywall", meta.description);
  return finish(url, blocks, title || readTitle || "");
}

/** The Guardian, through its API only: the text that came with the list, otherwise one API call (kept 6 hours). */
async function readGuardian(u: URL, url: string): Promise<Result> {
  const fromList = feedBody(url);
  if (fromList) {
    const blocks = toBlocks(parseDocument(stripHeavy(fromList.html)).body);
    if (enoughText(blocks)) return finish(url, blocks, fromList.title);
  }
  try {
    const found = await guardianArticle(u);
    if (!found) return unavailable(url, "notext");
    const blocks = found.html ? toBlocks(parseDocument(stripHeavy(found.html)).body) : [];
    return enoughText(blocks) ? finish(url, blocks, found.title) : unavailable(url, "notext", found.trailText);
  } catch (err) {
    // No key yet (or a refused one), or today's calls used up: nothing is remembered, so it works as soon as that's fixed.
    if (err instanceof GuardianKeyError) return unavailable(url, "needskey", undefined, 0);
    if (err instanceof GuardianLimitError) return unavailable(url, "failed", undefined, 0);
    throw err;
  }
}

/** A GitHub repository: its README through GitHub's API (kept 6 hours), with the key points picked from it. */
async function readGithub(u: URL, url: string): Promise<Result> {
  const repo = repoFromUrl(u.toString());
  if (!repo) return unavailable(url, "unsupported");
  try {
    const html = await readme(repo);
    if (!html) return unavailable(url, "notext");
    const blocks = toBlocks(parseDocument(stripHeavy(html)).body);
    return enoughText(blocks) ? finish(url, blocks, repo.split("/")[1].replace(/[-_]+/g, " ")) : unavailable(url, "notext");
  } catch (err) {
    // GitHub's free allowance used up: nothing is remembered, so it works again as soon as GitHub resets.
    if (err instanceof GithubLimitError) return unavailable(url, "limited", undefined, 0);
    throw err;
  }
}

function ttlOf(r: Result): number {
  return r.ttl ?? (r.status === "ok" ? 6 * HOUR : 24 * HOUR);
}

function publicShape(r: Result): ArticleResponse {
  const { ttl: _ttl, ...rest } = r;
  void _ttl;
  return rest as ArticleResponse;
}

/** The article's text and key points, or why it can't be shown. Never throws. */
export async function getArticle(raw: string): Promise<ArticleResponse> {
  const u = allowedUrl(raw);
  if (!u) return { status: "unavailable", url: raw, reason: "unsupported" } satisfies Unavailable;
  const kind = classifyLink(u.toString());
  if (kind !== "article") return { status: "unavailable", url: raw, reason: kind } satisfies Unavailable;

  const key = normalizeUrl(u);
  try {
    const api = apiReader(u);
    return publicShape(
      await cached(`article:${key}`, ttlOf, () => (api === "guardian" ? readGuardian(u, raw) : api === "github" ? readGithub(u, raw) : readPage(u, raw))),
    );
  } catch (err) {
    // A redirect to a refused address is a firm "no"; timeouts and network blips are worth trying again.
    if (err instanceof RefusedUrlError) return { status: "unavailable", url: raw, reason: "unsupported" };
    return { status: "unavailable", url: raw, reason: "failed" };
  }
}
