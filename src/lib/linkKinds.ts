// Sorts a story's link by its address alone, before anything is downloaded, so the reader can tell straight
// away when it can't show the article text (a video, a subscriber-only site, a live page...).
// Pulse respects paywalls: subscriber-only sites are never downloaded. Safe to use in the browser.

export type LinkKind = "article" | "paywall" | "blocked" | "video" | "live" | "discussion" | "unsupported";

/** Sites whose stories are for subscribers (The Verge marks its stories subscriber-only). */
const PAYWALL = ["ft.com", "nytimes.com", "wsj.com", "bloomberg.com", "economist.com", "theverge.com"];
/**
 * Sites that don't let apps read their pages. Reuters is shown through its own Bluesky posts (their links use
 * its reut.rs short links); old bookmarks from its Google News links still show the note too.
 */
const BLOCKED = ["news.google.com", "reuters.com", "reut.rs"];
/**
 * Sites Pulse reads only through their official API, never by downloading their web pages:
 * The Guardian (its robots.txt asks AI crawlers not to read its pages; see src/lib/guardian.ts) and
 * GitHub (repositories' READMEs; see src/lib/social/github.ts).
 */
const API_ONLY: { site: string; api: ApiReader }[] = [
  { site: "theguardian.com", api: "guardian" },
  { site: "guardian.co.uk", api: "guardian" },
  { site: "github.com", api: "github" },
];
const VIDEO_SITES = ["youtube.com", "youtu.be", "vimeo.com"];
/** Social posts (and Telegram's preview pages): the post's text comes with it, so these are never downloaded. */
const UNSUPPORTED = ["x.com", "twitter.com", "t.me", "bsky.app"];

export type ApiReader = "guardian" | "github";

function onSite(host: string, sites: string[]): boolean {
  return sites.some((s) => host === s || host.endsWith(`.${s}`));
}

/** Which official API reads this link ("guardian" or "github"), or null for an ordinary web page. */
export function apiReader(raw: string | URL): ApiReader | null {
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/\.$/, "");
    return API_ONLY.find((a) => onSite(host, [a.site]))?.api ?? null;
  } catch {
    return null;
  }
}

/** True for The Guardian's and GitHub's links: they're read through their APIs, and their pages are never downloaded. */
export function isApiOnly(raw: string | URL): boolean {
  return apiReader(raw) !== null;
}

/** True for a link to a social post (Telegram, Bluesky, X): there's no article behind it to read. */
export function isSocialLink(raw: string): boolean {
  try {
    return onSite(new URL(raw).hostname.toLowerCase().replace(/^www\./, ""), UNSUPPORTED);
  } catch {
    return false;
  }
}

export function classifyLink(raw: string): LinkKind {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "unsupported";
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.toLowerCase();

  if (onSite(host, BLOCKED)) return "blocked";
  if (onSite(host, PAYWALL)) return "paywall";
  if (onSite(host, ["cnbc.com"]) && /^\/(investingclub|pro)(\/|$)/.test(path)) return "paywall"; // CNBC's members-only areas
  if (host === "news.ycombinator.com") return "discussion";
  if (onSite(host, UNSUPPORTED) || path.endsWith(".pdf")) return "unsupported";
  if (onSite(host, VIDEO_SITES) || /\/(videos?|watch|iplayer|av)\//.test(path)) return "video"; // incl. ESPN clips, BBC iPlayer
  if (/\/(live|live-blog|liveblog)\//.test(path)) return "live"; // BBC, Sky and Al Jazeera live pages
  return "article";
}
