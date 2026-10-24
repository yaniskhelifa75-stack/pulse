// Finds where a story is happening from its headline (and, if needed, its summary), and groups
// stories into "hotspots" for the news map. Runs in the browser; no outside services.
//
// Rules, in short:
// - Whole words only, case-sensitive, longest name first ("New Mexico" beats "Mexico").
// - The headline decides. Up to two places, in the order they appear; the first is the main one.
// - Only if the headline names no place (and isn't about a region like "Europe" or "global") do we
//   look at the summary.
// - Tricky names (Georgia, Jordan, Chad, Turkey, and names that are also first names like Paris or
//   Sydney) need clues before they count. No confident match means the story is left off the map.

import type { NewsItem } from "../types";
import { ALIASES, PLACE_BY_CODE, type Place } from "./places";

export interface Located {
  /** One or two place codes; the first is the main place. */
  codes: string[];
  via: "headline" | "summary";
}

interface Hit {
  text: string;
  start: number;
  end: number;
  /** The whole headline and summary, for clues. */
  all: string;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

let matcher: RegExp | null = null;
function getMatcher(): RegExp {
  if (!matcher) {
    const words = [...ALIASES.keys()].sort((a, b) => b.length - a.length).map(escapeRe);
    // Not preceded or followed by a letter or digit: "Niger" doesn't match inside "Nigeria", but
    // "US-Iran" gives both "US" and "Iran", and "Iran's" gives "Iran".
    matcher = new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join("|")})(?![\\p{L}\\p{N}])`, "gu");
  }
  return matcher;
}

/** The next word is capitalised, like "Paris Hilton" or "Jordan Bardella": probably a person or a name, not the place. */
function nameAfter(h: Hit): boolean {
  return /^\s+\p{Lu}[\p{Ll}'’-]/u.test(h.text.slice(h.end));
}

/** The word just before is capitalised, like "Michael Jordan" (but not "In Jordan, ..." at the start). */
function nameBefore(h: Hit): boolean {
  const m = h.text.slice(0, h.start).match(/(\p{Lu}[\p{L}'’.-]*)\s+$/u);
  return !!m && !/^(In|From|To|Of|And|For|With|Across)$/.test(m[1]);
}

const MIDEAST = /\b(Amman|Jordanian|King Abdullah|Queen Rania|Hashemite|Aqaba|Israel|Israeli|Gaza|West Bank|Palestinian|Syria|Syrian|Iraq|Iraqi|Saudi|Lebanon|Egypt|Middle East|Arab|refugees?)\b/;
const SAHEL = /\b(N'Djamena|Ndjamena|Chadian|Sahel|Sudan|Sudanese|Darfur|Niger|Cameroon|Libya|Africa|African|D[ée]by)\b/;

/** Extra checks for names that can mean something else. Return a place code, or null to skip. */
const RULES: Record<string, (h: Hit) => string | null> = {
  // The country, or the US state? Only with clues; otherwise skip.
  Georgia: (h) => {
    if (/\b(Tbilisi|Georgian|Caucasus|Abkhazia|South Ossetia|Kobakhidze|Ivanishvili|Zourabichvili|Saakashvili)\b/.test(h.all)) return "GE";
    if (/\b(Atlanta|Savannah|Kemp|Raffensperger|Fulton County|Peach State|Ga\.|Senate|senator|governor|Republican|Democrat|GOP|county)\b/.test(h.all)) return "US";
    return null;
  },
  // A first name (Jordan Bardella, Michael Jordan) unless the story is clearly about the Middle East.
  Jordan: (h) => (nameAfter(h) || nameBefore(h) || !MIDEAST.test(h.all) ? null : "JO"),
  // A first name (Chad Smith) unless it reads like the country.
  Chad: (h) => {
    if (nameAfter(h) || nameBefore(h)) return null;
    const prev = h.text.slice(0, h.start).match(/(\p{L}+)\s+$/u)?.[1] ?? "";
    return SAHEL.test(h.all) || /^(in|of|to|from|across|into|and|with|for|neighbouring|neighboring)$/.test(prev) ? "TD" : null;
  },
  // The country, not the bird.
  Turkey: (h) => (/\b(Thanksgiving|turkeys|poultry|bird flu|roast|feast|Butterball|sandwich|gobble)\b/i.test(h.all) ? null : "TR"),
  // Also common first names (Paris Hilton, Sydney Sweeney, Virginia Giuffre, Indiana Jones).
  Paris: (h) => (nameAfter(h) ? null : "FR"),
  Sydney: (h) => (nameAfter(h) ? null : "AU"),
  Virginia: (h) => (nameAfter(h) ? null : "US"),
  Indiana: (h) => (nameAfter(h) ? null : "US"),
  Montana: (h) => (nameAfter(h) || nameBefore(h) ? null : "US"),
};

function clean(s: string): string {
  return s.replace(/[’‘]/g, "'").replace(/ /g, " ");
}

/** "Spanish company", "Chinese firm": says who is doing a deal, not where the story is. */
const BUSINESS_AFTER = /^\s+(company|companies|firm|firms|group|bank|lender|insurer|investor|investors|fund|buyer|bidder|owner|conglomerate|giant|rival|startup|carmaker|automaker|retailer)\b/;

/**
 * Places named in one piece of text, in order, plus whether it talks about a whole region.
 * `summary` is stricter: a nationality that only describes a company doesn't count.
 */
function scan(text: string, all: string, summary = false): { codes: string[]; region: boolean } {
  const re = getMatcher();
  re.lastIndex = 0;
  const codes: string[] = [];
  let region = false;
  for (const m of text.matchAll(re)) {
    const word = m[0];
    const target = ALIASES.get(word);
    if (target === undefined || target === "") continue;
    if (target === "~") {
      region = true;
      continue;
    }
    const start = m.index ?? 0;
    const end = start + word.length;
    // "Spanish-speaking", "French-language": about a language, not the country.
    if (/^-(speaking|language)\b/.test(text.slice(end))) continue;
    if (summary && BUSINESS_AFTER.test(text.slice(end))) continue;
    const rule = RULES[word];
    const code = rule ? rule({ text, start, end, all }) : target;
    if (code && PLACE_BY_CODE.has(code) && !codes.includes(code)) codes.push(code);
  }
  return { codes, region };
}

/** Sports pieces that sit in world feeds (Al Jazeera puts its sport under /sports/). */
function isSport(item: NewsItem): boolean {
  return /\/sports?\//.test(item.link);
}

const cache = new Map<string, Located | null>();

/** Where a story is happening, or null if we can't tell confidently. */
export function locate(item: NewsItem): Located | null {
  const key = `${item.id}\u0000${item.title}\u0000${item.summary ?? ""}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (cache.size > 3000) cache.clear();

  let out: Located | null = null;
  if (!isSport(item)) {
    const title = clean(item.title);
    const summary = clean(item.summary ?? "");
    const all = `${title}\n${summary}`;
    const head = scan(title, all);
    if (head.codes.length > 0) out = { codes: head.codes.slice(0, 2), via: "headline" };
    else if (!head.region && summary) {
      const sum = scan(summary, all, true);
      if (sum.codes.length > 0) out = { codes: sum.codes.slice(0, 2), via: "summary" };
    }
  }
  cache.set(key, out);
  return out;
}

// ---------- hotspots ----------

export type MapRange = "6h" | "24h" | "3d";
export const MAP_RANGES: { id: MapRange; label: string; ms: number }[] = [
  { id: "6h", label: "6h", ms: 6 * 3_600_000 },
  { id: "24h", label: "24h", ms: 24 * 3_600_000 },
  { id: "3d", label: "3 days", ms: 72 * 3_600_000 },
];
/** A place pulses when it has a story from the last two hours. */
export const FRESH_MS = 2 * 3_600_000;

export interface Hotspot {
  place: Place;
  /** Newest first. */
  stories: NewsItem[];
  latest: number;
  fresh: boolean;
  /** Colour: World & Politics if it has any world story, otherwise Markets. */
  tone: "world" | "banking";
}

const time = (it: NewsItem) => (it.publishedAt ? Date.parse(it.publishedAt) : NaN);

/** Group the placed stories from the last `windowMs` by place, busiest first. */
export function buildHotspots(items: NewsItem[], now: number, windowMs: number): Hotspot[] {
  const by = new Map<string, Hotspot>();
  const seen = new Set<string>();
  for (const it of items) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const t = time(it);
    // Stories without a date are still in today's feed, so they count.
    if (Number.isFinite(t) && now - t > windowMs) continue;
    const loc = locate(it);
    if (!loc) continue;
    for (const code of loc.codes) {
      const place = PLACE_BY_CODE.get(code);
      if (!place) continue;
      let h = by.get(code);
      if (!h) {
        h = { place, stories: [], latest: 0, fresh: false, tone: "banking" };
        by.set(code, h);
      }
      h.stories.push(it);
      if (it.section === "world") h.tone = "world";
      if (Number.isFinite(t)) {
        h.latest = Math.max(h.latest, t);
        if (now - t <= FRESH_MS) h.fresh = true;
      }
    }
  }
  const list = [...by.values()];
  for (const h of list) h.stories.sort((a, b) => (time(b) || 0) - (time(a) || 0));
  return list.sort((a, b) => b.stories.length - a.stories.length || b.latest - a.latest || a.place.name.localeCompare(b.place.name));
}

// ---------- map projection (must match scripts/build-world-map.mjs) ----------

export interface MapProjection {
  k: number;
  tx: number;
  ty: number;
}

/** Equal Earth projection: [longitude, latitude] -> [x, y] on the map's 1000-wide drawing. */
export function project([lon, lat]: [number, number], p: MapProjection): [number, number] {
  const A1 = 1.340264;
  const A2 = -0.081106;
  const A3 = 0.000893;
  const A4 = 0.003796;
  const M = Math.sqrt(3) / 2;
  const l = (lon * Math.PI) / 180;
  const t = Math.asin(M * Math.sin((lat * Math.PI) / 180));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  const x = (l * Math.cos(t)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const y = t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [p.tx + p.k * x, p.ty - p.k * y];
}
