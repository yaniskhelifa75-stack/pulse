// Small helpers for downloading feeds and web pages with a timeout, a normal browser-like User-Agent,
// a cap on how many downloads run at once, and one retry if the network hiccups (feeds only).

import { isApiOnly } from "./linkKinds";
import { checkRobots } from "./robots";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36 Pulse/0.1";

const MAX_PARALLEL = 6;
let active = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

export class HttpError extends Error {}

export async function fetchText(
  url: string,
  opts: { timeoutMs?: number; headers?: Record<string, string> } = {},
): Promise<string> {
  const once = () =>
    withSlot(async () => {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "*/*", ...opts.headers },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 10_000),
        cache: "no-store",
      });
      if (!res.ok) throw new HttpError(`HTTP ${res.status}`);
      return res.text();
    });
  try {
    return await once();
  } catch (err) {
    // Retry once for network errors (connection refused/reset), not for real HTTP errors like 404.
    if (err instanceof HttpError || (err instanceof Error && err.name === "TimeoutError")) throw err;
    await new Promise((r) => setTimeout(r, 400));
    return once();
  }
}

export async function fetchJson<T>(
  url: string,
  opts: { timeoutMs?: number; headers?: Record<string, string> } = {},
): Promise<T> {
  const text = await fetchText(url, { ...opts, headers: { Accept: "application/json", ...opts.headers } });
  return JSON.parse(text) as T;
}

// ---------- reading web pages that anyone could ask for (article text and photos) ----------

/** The link (or a redirect) points somewhere Pulse refuses to read, such as the server's own network. */
export class RefusedUrlError extends Error {}

/** True for addresses on this computer or a private network (home Wi-Fi, a data centre's own network...). */
function isPrivateAddress(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  const m = v4.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 || // "this network", private, loopback, multicast and reserved
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local (also cloud metadata)
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) || // protocol assignments, documentation
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6) || v6.startsWith("64:ff9b:");
}

/** Looks up where a site's name really points, so a public-looking name can't lead to a private address. */
async function checkPublicHost(host: string): Promise<void> {
  const { lookup } = await import("node:dns/promises");
  const addresses = await lookup(host, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new RefusedUrlError("points to a private address");
  }
}

/**
 * Fetches a page anyone could have asked for, following up to 5 redirects by hand so that every hop is
 * checked: `check` must accept it, its name must point to a public address, and the site's robots.txt must
 * allow it (robots.ts).
 */
async function guardedFetch(start: string, check: (u: string) => URL | null, signal: AbortSignal): Promise<Response> {
  let current = check(start);
  for (let hop = 0; hop <= 5; hop++) {
    if (!current) throw new RefusedUrlError("refused address");
    // The Guardian is read only through its API (src/lib/guardian.ts), never as web pages, even after a redirect.
    if (isApiOnly(current)) throw new RefusedUrlError("read through its API only");
    await checkPublicHost(current.hostname);
    await checkRobots(current, checkPublicHost);
    const res = await fetch(current, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "en-GB,en;q=0.9" },
      redirect: "manual",
      signal,
      cache: "no-store",
    });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!location) return res;
    void res.body?.cancel().catch(() => {});
    let next: string;
    try {
      next = new URL(location, current).toString();
    } catch {
      throw new RefusedUrlError("bad redirect");
    }
    current = check(next);
  }
  throw new RefusedUrlError("too many redirects");
}

/** Reads a response's text, stopping after `maxBytes` (or earlier, when `stop` says it has enough). */
async function readCapped(res: Response, maxBytes: number, stop?: (seam: string) => boolean): Promise<{ text: string; truncated: boolean }> {
  if (!res.body) return { text: "", truncated: false };
  const charset = res.headers.get("content-type")?.match(/charset=["']?([\w-]+)/i)?.[1];
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(charset || "utf-8");
  } catch {
    decoder = new TextDecoder();
  }
  const reader = res.body.getReader();
  let text = "";
  let bytes = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    const chunk = decoder.decode(value, { stream: true });
    // Look at the new chunk plus a little of the old one, in case what we're looking for was split between them.
    const seam = text.slice(-8) + chunk;
    text += chunk;
    if (stop?.(seam)) break;
    if (bytes >= maxBytes) {
      truncated = true;
      break;
    }
  }
  void reader.cancel().catch(() => {});
  return { text, truncated };
}

/**
 * Downloads only the start of a web page, up to the end of its <head>, which is where the
 * link-preview tags (og:image etc.) live. Saves pulling down whole article pages.
 */
export async function fetchHead(
  url: string,
  opts: { timeoutMs?: number; maxBytes?: number; check: (u: string) => URL | null },
): Promise<string> {
  return withSlot(async () => {
    const res = await guardedFetch(url, opts.check, AbortSignal.timeout(opts.timeoutMs ?? 8_000));
    if (!res.ok) {
      void res.body?.cancel().catch(() => {});
      throw new HttpError(`HTTP ${res.status}`);
    }
    return (await readCapped(res, opts.maxBytes ?? 600_000, (seam) => /<\/head>/i.test(seam))).text;
  });
}

export interface FetchedPage {
  status: number;
  /** Where the page ended up after redirects. */
  finalUrl: string;
  contentType: string;
  html: string;
}

/**
 * Downloads a whole article page (up to `maxBytes`). Unlike fetchText it doesn't throw on HTTP errors,
 * because the status itself is the answer (403 = not allowed, 404 = gone, and ESPN's bot check is a
 * "202 Accepted" that looks like success). Non-HTML responses come back with empty `html`.
 */
export async function fetchPage(
  url: string,
  opts: { timeoutMs?: number; maxBytes?: number; check: (u: string) => URL | null },
): Promise<FetchedPage> {
  return withSlot(async () => {
    const res = await guardedFetch(url, opts.check, AbortSignal.timeout(opts.timeoutMs ?? 7_000));
    const contentType = res.headers.get("content-type") ?? "";
    const isHtml = !contentType || /html|xml/i.test(contentType);
    if (!isHtml || res.status >= 400) void res.body?.cancel().catch(() => {});
    const html = isHtml && res.status < 400 ? (await readCapped(res, opts.maxBytes ?? 3_000_000)).text : "";
    return { status: res.status, finalUrl: res.url || url, contentType, html };
  });
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError") return "timed out";
    const cause = (err as Error & { cause?: { code?: string } }).cause;
    return cause?.code ? `${err.message} (${cause.code})` : err.message;
  }
  return String(err);
}
