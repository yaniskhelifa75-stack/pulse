// Finds an article's main photo from its web page: the og:image / twitter:image tag that link previews
// use. Only needed for sources whose feeds don't include pictures (Al Jazeera, TechCrunch, CNBC, ...).

import { cached, remember } from "./cache";
import { HttpError, fetchHead } from "./http";
import { RobotsDisallowedError } from "./robots";
import { classifyLink, isApiOnly } from "./linkKinds";
import { allowedUrl, withoutTracking } from "./safeUrl";

const TTL = 24 * 60 * 60 * 1000; // an article's photo rarely changes, so remember it for a day

// Best first. Some sites only fill in one of these.
const TAGS = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"];

/**
 * Public pages only (see safeUrl.ts). Subscriber-only sites (FT, NYT...) aren't downloaded at all, Google News
 * links only redirect with JavaScript (their page would have Google's picture anyway), and The Guardian is read
 * only through its API, which already gives each story's picture.
 */
function imagePageUrl(raw: string): URL | null {
  const u = allowedUrl(raw);
  if (!u || isApiOnly(u)) return null;
  const kind = classifyLink(u.toString());
  return kind === "paywall" || kind === "blocked" ? null : u;
}

export function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
}

/** The best preview-image link in a page's HTML, made absolute. */
export function pickImage(html: string, pageUrl: string): string | null {
  const found = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, "property") ?? attr(tag, "name"))?.toLowerCase();
    const content = attr(tag, "content")?.trim();
    if (key && content && TAGS.includes(key) && !found.has(key)) found.set(key, content);
  }
  for (const key of TAGS) {
    const value = found.get(key);
    if (!value) continue;
    try {
      const u = new URL(value.replace(/&(?:amp|#0*38);/gi, "&"), pageUrl);
      if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
    } catch {
      // not a usable link; try the next tag
    }
  }
  return null;
}

/**
 * When the article reader has already downloaded the whole page, remember its photo too,
 * so the card doesn't download the page a second time.
 */
export function rememberArticleImage(raw: string, html: string, pageUrl: string): void {
  const url = imagePageUrl(raw);
  if (url) remember(`img:${url.toString()}`, pickImage(html, pageUrl), TTL);
}

/** The article's main photo, or null if it has none or the page can't be read. */
export async function findArticleImage(raw: string): Promise<string | null> {
  const url = imagePageUrl(raw);
  if (!url) return null;
  const page = url.toString();
  try {
    return await cached(`img:${page}`, TTL, async () => {
      try {
        return pickImage(await fetchHead(withoutTracking(url).toString(), { check: allowedUrl }), page);
      } catch (err) {
        // A page that refuses us (403 and the like, or its robots.txt) won't change its mind soon, so remember "none".
        if (err instanceof HttpError || err instanceof RobotsDisallowedError) return null;
        throw err; // timeouts, network blips and refused redirects aren't remembered
      }
    });
  } catch {
    return null;
  }
}
