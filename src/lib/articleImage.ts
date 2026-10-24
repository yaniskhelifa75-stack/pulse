// Finds an article's main photo from its web page: the og:image / twitter:image tag that link previews
// use. Only needed for sources whose feeds don't include pictures (Al Jazeera, TechCrunch, CNBC, ...).

import { cached } from "./cache";
import { HttpError, fetchHead } from "./http";

const TTL = 24 * 60 * 60 * 1000; // an article's photo rarely changes, so remember it for a day

// Best first. Some sites only fill in one of these.
const TAGS = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"];

/**
 * Only public web pages. Any URL can be sent to /api/article-image, so local and private-network
 * addresses are refused.
 */
function allowedUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase();
  if (host === "localhost" || /\.(local|localhost|internal)$/.test(host)) return null;
  // Plain IP addresses (IPv6 hostnames contain ":").
  if (/^\d+(\.\d+){3}$/.test(host) || host.includes(":")) return null;
  // Google News links (Reuters) only redirect with JavaScript, so the page has Google's picture, not the article's.
  if (host === "news.google.com") return null;
  return u;
}

function attr(tag: string, name: string): string | undefined {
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

/** The article's main photo, or null if it has none or the page can't be read. */
export async function findArticleImage(raw: string): Promise<string | null> {
  const url = allowedUrl(raw);
  if (!url) return null;
  const page = url.toString();
  try {
    return await cached(`img:${page}`, TTL, async () => {
      try {
        return pickImage(await fetchHead(page), page);
      } catch (err) {
        // A page that refuses us (FT's paywall answers 403) won't change its mind soon, so remember "none".
        if (err instanceof HttpError) return null;
        throw err; // timeouts and network blips aren't remembered, so the next look tries again
      }
    });
  } catch {
    return null;
  }
}
