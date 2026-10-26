// Checks a site's robots.txt before Pulse's server downloads one of its pages for the reader (article text and the
// card photo). If the site asks apps not to read that address, Pulse doesn't, and the reader says the site doesn't
// let apps read it. Feeds and APIs aren't checked here: each one was checked by hand when it was added (see
// src/lib/sources.ts).
// - Rules for "Pulse" are used if the site has any, otherwise the ones for every app ("User-agent: *").
// - The longest matching rule wins; on a tie "Allow" wins. "*" and "$" in rules work as robots.txt intends.
// - Each site's robots.txt is kept for a day. No robots.txt (404) means everything is allowed. If it can't be read
//   at all (timeout, server error), the page is allowed and the check is tried again in an hour.

import { cached } from "./cache";
import { allowedUrl } from "./safeUrl";

const DAY = 24 * 60 * 60 * 1000;
const AGENT = "pulse";

type Rule = { allow: boolean; pattern: string };

/** The site doesn't let apps read this address (its robots.txt says Disallow). */
export class RobotsDisallowedError extends Error {}

/** The rules that apply to Pulse from a robots.txt file. */
export function rulesFor(robots: string, agent = AGENT): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (current && (key === "allow" || key === "disallow") && value) current.rules.push({ allow: key === "allow", pattern: value });
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a && a !== "*" && agent.includes(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  return chosen.flatMap((g) => g.rules);
}

function toRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/** Whether these rules let Pulse read this path (with its query, e.g. "/news/story?id=1"). */
export function allows(rules: Rule[], path: string): boolean {
  let best: Rule | null = null;
  for (const r of rules) {
    if (!toRegExp(r.pattern).test(path)) continue;
    if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

/** Downloads a site's robots.txt (following up to 3 redirects to public addresses). Null when there's none. */
async function load(origin: string, isPublic: (host: string) => Promise<void>): Promise<{ rules: Rule[] | null; ttl: number }> {
  let url = `${origin}/robots.txt`;
  try {
    for (let hop = 0; hop < 4; hop++) {
      const u = allowedUrl(url);
      if (!u) return { rules: null, ttl: DAY };
      await isPublic(u.hostname);
      const res = await fetch(u, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Pulse/0.1; personal news reader)", Accept: "text/plain,*/*" },
        redirect: "manual",
        signal: AbortSignal.timeout(5_000),
        cache: "no-store",
      });
      const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (next) {
        void res.body?.cancel().catch(() => {});
        url = new URL(next, u).toString();
        continue;
      }
      // No robots.txt (4xx): nothing is off limits. A server error: allowed for now, asked again in an hour.
      if (res.status >= 400) {
        void res.body?.cancel().catch(() => {});
        return { rules: null, ttl: res.status >= 500 ? DAY / 24 : DAY };
      }
      const text = (await res.text()).slice(0, 500_000);
      return { rules: rulesFor(text), ttl: DAY };
    }
  } catch {
    // timed out or couldn't connect: allowed for now
  }
  return { rules: null, ttl: DAY / 24 };
}

/** Throws RobotsDisallowedError when the site's robots.txt asks apps not to read this address. */
export async function checkRobots(u: URL, isPublic: (host: string) => Promise<void>): Promise<void> {
  const { rules } = await cached(`robots:${u.origin}`, (v: { ttl: number }) => v.ttl, () => load(u.origin, isPublic));
  if (rules && !allows(rules, `${u.pathname}${u.search}`)) throw new RobotsDisallowedError(`${u.hostname}'s robots.txt doesn't allow this page`);
}
