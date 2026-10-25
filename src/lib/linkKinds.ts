// Sorts a story's link by its address alone, before anything is downloaded, so the reader can tell straight
// away when it can't show the article text (a video, a subscriber-only site, a live page...).
// Pulse respects paywalls: subscriber-only sites are never downloaded. Safe to use in the browser.

export type LinkKind = "article" | "paywall" | "blocked" | "video" | "live" | "discussion" | "unsupported";

/** Sites whose stories are for subscribers (The Verge marks its stories subscriber-only). */
const PAYWALL = ["ft.com", "nytimes.com", "wsj.com", "bloomberg.com", "economist.com", "theverge.com"];
/**
 * Sites that don't let apps read their pages. Reuters isn't a Pulse source any more, but bookmarks saved
 * from it (its links came through Google News) still show the note.
 */
const BLOCKED = ["news.google.com", "reuters.com"];
/**
 * Sites Pulse reads only through their official API, never by downloading their web pages:
 * The Guardian (its robots.txt asks AI crawlers not to read its pages; see src/lib/guardian.ts).
 */
const API_ONLY = ["theguardian.com", "guardian.co.uk"];
const VIDEO_SITES = ["youtube.com", "youtu.be", "vimeo.com"];
const UNSUPPORTED = ["x.com", "twitter.com"];

function onSite(host: string, sites: string[]): boolean {
  return sites.some((s) => host === s || host.endsWith(`.${s}`));
}

/** True for The Guardian's links: they're read through its API, and their pages are never downloaded. */
export function isApiOnly(raw: string | URL): boolean {
  try {
    return onSite(new URL(raw).hostname.toLowerCase().replace(/\.$/, ""), API_ONLY);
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
