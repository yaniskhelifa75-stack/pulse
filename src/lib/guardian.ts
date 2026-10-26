// The Guardian, read through its official Open Platform API (https://open-platform.theguardian.com/) with the free
// developer key in GUARDIAN_API_KEY. That key is for personal, non-commercial use, allows 500 calls a day and
// includes each article's text, which Pulse may show inside the app.
// Pulse never downloads theguardian.com web pages (its robots.txt asks AI crawlers not to): only the API.
// To stay well inside 500 calls a day, the World list is kept for 10 minutes (at most 144 calls in a whole day, even
// with Pulse open all day) and the Transfers tracker's transfer-window list for 15 minutes (at most 96 more); neither
// is re-fetched by the Refresh button. Each article is kept for 6 hours, and articles that came with a list need no
// extra call at all.

import { rememberFeedBody } from "./feedBodies";
import { decodeEntities } from "./text";
import type { NewsItem, SectionId } from "./types";

const API = "https://content.guardianapis.com";
const LIST_SIZE = 15;

/** The Guardian can't be read right now for a reason the user can fix (no key, or a key it refuses). */
export class GuardianKeyError extends Error {
  constructor(
    message: string,
    /** Plain words for the Sources box. */
    public hint: string,
  ) {
    super(message);
  }
}

/** The Guardian said "too many calls" (429): today's allowance is probably used up. */
export class GuardianLimitError extends Error {}

export function guardianKey(): string | null {
  return process.env.GUARDIAN_API_KEY?.trim() || null;
}

const NO_KEY_HINT = "Needs the free GUARDIAN_API_KEY in .env (see .env.example)";

export interface GuardianFields {
  trailText?: string;
  thumbnail?: string;
  body?: string;
  byline?: string;
}

export interface GuardianContent {
  id: string;
  type?: string;
  webTitle: string;
  webUrl: string;
  webPublicationDate?: string;
  fields?: GuardianFields;
}

type Fetcher = typeof fetch;

/**
 * One call to the API. The key goes in the address, so the address is never logged or put in an error message.
 * `fetcher` is only swapped out by tests.
 */
async function call<T>(path: string, params: Record<string, string>, key: string, fetcher: Fetcher = fetch): Promise<{ status: number; body: T | null }> {
  const qs = new URLSearchParams({ ...params, "api-key": key });
  const res = await fetcher(`${API}/${path}?${qs}`, {
    headers: { Accept: "application/json", "User-Agent": "Pulse/0.1 (personal dashboard)" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (res.status === 429) {
    console.warn("[Pulse] The Guardian API answered 429 (too many calls): today's 500-call allowance may be used up.");
    void res.body?.cancel().catch(() => {});
    throw new GuardianLimitError("The Guardian's daily limit is used up for now");
  }
  if (res.status === 401 || res.status === 403) {
    void res.body?.cancel().catch(() => {});
    throw new GuardianKeyError("The Guardian refused the key", "The Guardian refused GUARDIAN_API_KEY: check it in .env");
  }
  const body = res.ok || res.status === 404 ? ((await res.json().catch(() => null)) as T | null) : null;
  if (!res.ok && res.status !== 404) void res.body?.cancel().catch(() => {});
  return { status: res.status, body };
}

function stripHtml(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function httpsUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** One API result as a Pulse story. Its text is remembered for the reader (see feedBodies.ts). */
export function guardianItem(c: GuardianContent, source: string, section: SectionId): NewsItem | null {
  const link = httpsUrl(c.webUrl);
  const title = c.webTitle ? stripHtml(c.webTitle) : "";
  if (!link || !title) return null;
  if (c.fields?.body) rememberFeedBody(link, title, c.fields.body);
  const date = c.webPublicationDate ? Date.parse(c.webPublicationDate) : NaN;
  const summary = c.fields?.trailText ? stripHtml(c.fields.trailText) : "";
  return {
    id: link,
    title,
    link,
    source,
    section,
    publishedAt: Number.isFinite(date) ? new Date(date).toISOString() : null,
    summary: summary ? (summary.length > 220 ? `${summary.slice(0, 219).trimEnd()}…` : summary) : undefined,
    image: httpsUrl(c.fields?.thumbnail),
  };
}

/** The newest stories in one Guardian section (e.g. "world"), with their text. Throws GuardianKeyError without a key. */
export async function guardianList(section: string, source: string, pulseSection: SectionId, key = guardianKey(), fetcher?: Fetcher): Promise<NewsItem[]> {
  if (!key) throw new GuardianKeyError("GUARDIAN_API_KEY is not set", NO_KEY_HINT);
  const { status, body } = await call<{ response?: { status?: string; results?: GuardianContent[] } }>(
    "search",
    { section, "order-by": "newest", "page-size": String(LIST_SIZE), "show-fields": "trailText,thumbnail,body,byline" },
    key,
    fetcher,
  );
  const results = body?.response?.results;
  if (status !== 200 || body?.response?.status !== "ok" || !Array.isArray(results)) throw new Error(`The Guardian API answered ${status}`);
  return results.map((c) => guardianItem(c, source, pulseSection)).filter((it): it is NewsItem => it !== null);
}

/**
 * The newest stories with one of The Guardian's tags (e.g. "football/transfer-window", the Transfers tracker), with
 * their text. Same as the tag's RSS feed, but through the API, so theguardian.com itself is never downloaded.
 */
export async function guardianTagList(tag: string, source: string, pulseSection: SectionId, key = guardianKey(), fetcher?: Fetcher): Promise<NewsItem[]> {
  if (!key) throw new GuardianKeyError("GUARDIAN_API_KEY is not set", NO_KEY_HINT);
  const { status, body } = await call<{ response?: { status?: string; results?: GuardianContent[] } }>(
    "search",
    { tag, "order-by": "newest", "page-size": String(LIST_SIZE), "show-fields": "trailText,thumbnail,body,byline" },
    key,
    fetcher,
  );
  const results = body?.response?.results;
  if (status !== 200 || body?.response?.status !== "ok" || !Array.isArray(results)) throw new Error(`The Guardian API answered ${status}`);
  return results.map((c) => guardianItem(c, source, pulseSection)).filter((it): it is NewsItem => it !== null);
}

/** "https://www.theguardian.com/world/2026/oct/25/some-story" -> "world/2026/oct/25/some-story" (the API's id), or null. */
export function guardianId(u: URL): string | null {
  const id = u.pathname.replace(/^\/+|\/+$/g, "");
  return /^[a-z0-9][a-z0-9\-/]*$/i.test(id) && !id.includes("//") ? id : null;
}

/**
 * One article's text (HTML) and headline, from the API. Null when the API has no such article.
 * Throws GuardianKeyError without a key, GuardianLimitError on 429, and an ordinary Error otherwise.
 */
export async function guardianArticle(u: URL, key = guardianKey(), fetcher?: Fetcher): Promise<{ html: string; title: string; trailText?: string } | null> {
  if (!key) throw new GuardianKeyError("GUARDIAN_API_KEY is not set", NO_KEY_HINT);
  const id = guardianId(u);
  if (!id) return null;
  const { status, body } = await call<{ response?: { status?: string; content?: GuardianContent } }>(id, { "show-fields": "body,trailText" }, key, fetcher);
  if (status === 404) return null;
  const content = body?.response?.content;
  if (status !== 200 || !content) throw new Error(`The Guardian API answered ${status}`);
  return { html: content.fields?.body ?? "", title: content.webTitle ?? "", trailText: content.fields?.trailText ? stripHtml(content.fields.trailText) : undefined };
}
