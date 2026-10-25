// Some feeds (IGN, PC Gamer) include each story's full text. While reading those feeds we keep that text
// for a while, so opening one of their stories in the reader is instant and doesn't download the page.

import { normalizeUrl } from "./safeUrl";

const TTL = 12 * 60 * 60 * 1000;
const MAX = 200;
const MIN_CHARS = 1_500; // shorter than this it's just a teaser, not the full story

const bodies = new Map<string, { html: string; title: string; at: number }>();

export function rememberFeedBody(link: string, title: string, html: string | undefined): void {
  if (!html || html.length < MIN_CHARS) return;
  const key = normalizeUrl(link);
  bodies.delete(key); // re-insert so the newest are kept last
  bodies.set(key, { html, title, at: Date.now() });
  for (const k of bodies.keys()) {
    if (bodies.size <= MAX) break;
    bodies.delete(k);
  }
}

/** The story's full text from its feed (as HTML) and its headline, if a feed gave it recently. */
export function feedBody(link: string): { html: string; title: string } | undefined {
  const key = normalizeUrl(link);
  const hit = bodies.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > TTL) {
    bodies.delete(key);
    return undefined;
  }
  return { html: hit.html, title: hit.title };
}
