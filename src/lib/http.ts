// Small helper for downloading feeds with a timeout, a normal browser-like User-Agent,
// a cap on how many downloads run at once, and one retry if the network hiccups.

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

/**
 * Downloads only the start of a web page, up to the end of its <head>, which is where the
 * link-preview tags (og:image etc.) live. Saves pulling down whole article pages.
 */
export async function fetchHead(url: string, opts: { timeoutMs?: number; maxBytes?: number } = {}): Promise<string> {
  return withSlot(async () => {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8_000),
      cache: "no-store",
    });
    if (!res.ok) throw new HttpError(`HTTP ${res.status}`);
    if (!res.body) return "";
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const max = opts.maxBytes ?? 600_000;
    let html = "";
    let bytes = 0;
    while (bytes < max) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      const chunk = decoder.decode(value, { stream: true });
      // Check the new chunk plus a little of the old one, in case "</head>" was split between them.
      const seam = html.slice(-6) + chunk;
      html += chunk;
      if (/<\/head>/i.test(seam)) break;
    }
    void reader.cancel().catch(() => {});
    return html;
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
