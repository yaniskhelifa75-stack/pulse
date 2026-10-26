// Which web addresses Pulse's server is allowed to download. Anyone signed in can send any link to
// /api/article or /api/article-image, so local and private-network addresses are refused: otherwise
// someone could make the server read things on its own network. (http.ts also checks where each name
// really points, and re-checks every redirect.)

/** Only normal public web pages: http(s), a real domain name, the standard port, no passwords in the link. */
export function allowedUrl(raw: string | URL): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (!host.includes(".")) return null; // "localhost", "intranet"...
  if (/\.(local|localhost|internal|lan|home|arpa|test|invalid)$/.test(host)) return null;
  // Plain IP addresses (written any way: the URL parser turns "2130706433" or "0x7f.1" into 127.0.0.1).
  // IPv6 hostnames contain ":".
  if (/^\d+(\.\d+){3}$/.test(host) || host.includes(":")) return null;
  return u;
}

const TRACKING = /^(utm_[a-z]+|at_[a-z_]+|traffic_source|ito|ns_[a-z]+|cmpid|ocid|fbclid|gclid|mc_cid|mc_eid|syn-[0-9a-f]+)$/i;

/**
 * The same address without tracking tags (utm_*, BBC's at_*, Al Jazeera's traffic_source...) or the #part, for
 * downloading the page: cleaner, and some sites' robots.txt asks apps not to read the tagged addresses.
 */
export function withoutTracking(u: URL): URL {
  const out = new URL(u);
  out.hash = "";
  for (const key of [...out.searchParams.keys()]) {
    if (TRACKING.test(key)) out.searchParams.delete(key);
  }
  return out;
}

/**
 * The same article written one way, for remembering it: drops tracking tags (utm_*, BBC's at_*,
 * Al Jazeera's traffic_source...), the #part and "www.". Safe to use in the browser.
 */
export function normalizeUrl(raw: string | URL): string {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return String(raw);
  }
  u.hash = "";
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
  for (const key of [...u.searchParams.keys()]) {
    if (TRACKING.test(key)) u.searchParams.delete(key);
  }
  if (u.protocol === "http:") u.protocol = "https:";
  return u.toString().replace(/\?$/, "");
}
