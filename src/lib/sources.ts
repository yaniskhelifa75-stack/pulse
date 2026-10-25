// The list of every news source Pulse reads. All are free; only The Guardian needs a (free) key.
// To add a source: add an entry to the right section below and restart the app.

import type { SectionId } from "./types";

export type SourceKind =
  | { kind: "rss"; url: string }
  /** ESPN's public JSON news endpoint (ESPN's RSS feeds block automated readers). */
  | { kind: "espn-news"; leagues: string[] }
  /** Hacker News, via its official Algolia search API. */
  | { kind: "hn"; query: string; minPoints: number }
  /** The Guardian, via its official Open Platform API (needs GUARDIAN_API_KEY; see src/lib/guardian.ts). */
  | { kind: "guardian"; guardianSection: string };

export type SourceDef = SourceKind & {
  id: string;
  name: string;
  homepage: string;
  /** Text to strip from the end of headlines, e.g. " - Reuters" on Google News items. */
  stripSuffix?: string;
};

export interface SectionDef {
  id: SectionId;
  label: string;
  blurb: string;
  sources: SourceDef[];
}

export const SECTIONS: SectionDef[] = [
  {
    id: "football",
    label: "Football",
    blurb: "Europe's top 5 leagues and the Champions League",
    sources: [
      { id: "bbc-football", name: "BBC Sport", homepage: "https://www.bbc.co.uk/sport/football", kind: "rss", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
      { id: "sky-football", name: "Sky Sports", homepage: "https://www.skysports.com/football", kind: "rss", url: "https://www.skysports.com/rss/11095" },
      { id: "espn-football", name: "ESPN", homepage: "https://www.espn.com/soccer/", kind: "espn-news", leagues: ["eng.1", "esp.1", "uefa.champions"] },
    ],
  },
  {
    id: "ai",
    label: "AI",
    blurb: "Models, labs and the AI industry",
    sources: [
      { id: "verge-ai", name: "The Verge", homepage: "https://www.theverge.com/ai-artificial-intelligence", kind: "rss", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
      { id: "techcrunch-ai", name: "TechCrunch", homepage: "https://techcrunch.com/category/artificial-intelligence/", kind: "rss", url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
      { id: "hf-blog", name: "Hugging Face", homepage: "https://huggingface.co/blog", kind: "rss", url: "https://huggingface.co/blog/feed.xml" },
      { id: "hn-ai", name: "Hacker News", homepage: "https://news.ycombinator.com/", kind: "hn", query: "AI", minPoints: 30 },
    ],
  },
  {
    id: "banking",
    label: "Banking & Markets",
    blurb: "Deals, M&A, banks and stocks",
    sources: [
      { id: "ft-ma", name: "FT M&A", homepage: "https://www.ft.com/mergers-acquisitions", kind: "rss", url: "https://www.ft.com/mergers-acquisitions?format=rss" },
      { id: "nyt-dealbook", name: "NYT DealBook", homepage: "https://www.nytimes.com/section/business/dealbook", kind: "rss", url: "https://rss.nytimes.com/services/xml/rss/nyt/Dealbook.xml" },
      { id: "cnbc-finance", name: "CNBC Finance", homepage: "https://www.cnbc.com/finance/", kind: "rss", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
      { id: "cnbc-investing", name: "CNBC Investing", homepage: "https://www.cnbc.com/investing/", kind: "rss", url: "https://www.cnbc.com/id/15839069/device/rss/rss.html" },
      { id: "cnbc-earnings", name: "CNBC Earnings", homepage: "https://www.cnbc.com/earnings/", kind: "rss", url: "https://www.cnbc.com/id/15839135/device/rss/rss.html" },
    ],
  },
  {
    id: "world",
    label: "World & Politics",
    blurb: "Top international news",
    sources: [
      { id: "bbc-world", name: "BBC World", homepage: "https://www.bbc.co.uk/news/world", kind: "rss", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
      // Read through The Guardian's official API (its key allows showing the articles inside Pulse).
      // Reuters was here before, but it doesn't let apps read its articles, so Pulse doesn't use it.
      { id: "guardian-world", name: "The Guardian", homepage: "https://www.theguardian.com/world", kind: "guardian", guardianSection: "world" },
      { id: "aljazeera", name: "Al Jazeera", homepage: "https://www.aljazeera.com/", kind: "rss", url: "https://www.aljazeera.com/xml/rss/all.xml" },
    ],
  },
  {
    id: "gaming",
    label: "Gaming",
    blurb: "Games, consoles and PC",
    sources: [
      { id: "ign", name: "IGN", homepage: "https://www.ign.com/", kind: "rss", url: "https://feeds.feedburner.com/ign/all" },
      { id: "eurogamer", name: "Eurogamer", homepage: "https://www.eurogamer.net/", kind: "rss", url: "https://www.eurogamer.net/feed" },
      { id: "pcgamer", name: "PC Gamer", homepage: "https://www.pcgamer.com/", kind: "rss", url: "https://www.pcgamer.com/feeds.xml" },
    ],
  },
];

/**
 * Competitions for scores, match pages, league tables and leaders (ESPN league codes), in priority order:
 * when two matches are equally big, the one from the competition higher up this list comes first
 * (see src/lib/matchOrder.ts).
 * `topFour`: whoever is in this league's top 4 right now also counts as a top club (see TOP_CLUBS below).
 */
export const COMPETITIONS = [
  { id: "eng.1", name: "Premier League", short: "PL", topFour: true },
  { id: "esp.1", name: "LaLiga", short: "LaLiga", topFour: true },
  { id: "ita.1", name: "Serie A", short: "Serie A", topFour: true },
  { id: "ger.1", name: "Bundesliga", short: "Bundesliga", topFour: true },
  { id: "fra.1", name: "Ligue 1", short: "Ligue 1", topFour: true },
  { id: "uefa.champions", name: "Champions League", short: "UCL", topFour: false },
];

/**
 * The world's biggest clubs: their matches come first on the Football tab and in the overview's scores strip.
 * Matched by ESPN's team number, not the name (ESPN calls Inter "Internazionale" in one place and
 * "Inter Milan" in another). To add a club, open its page on espn.com: the number is in the address,
 * e.g. espn.com/soccer/club/_/id/86/real-madrid -> "86".
 * Whoever is in the top 4 of the Premier League, LaLiga, Serie A, Bundesliga or Ligue 1 right now counts too.
 */
export const TOP_CLUBS = [
  { id: "86", name: "Real Madrid" },
  { id: "83", name: "Barcelona" },
  { id: "1068", name: "Atlético Madrid" },
  { id: "382", name: "Manchester City" },
  { id: "364", name: "Liverpool" },
  { id: "359", name: "Arsenal" },
  { id: "363", name: "Chelsea" },
  { id: "360", name: "Manchester United" },
  { id: "367", name: "Tottenham Hotspur" },
  { id: "132", name: "Bayern Munich" },
  { id: "124", name: "Borussia Dortmund" },
  { id: "131", name: "Bayer Leverkusen" },
  { id: "160", name: "Paris Saint-Germain" },
  { id: "110", name: "Inter" },
  { id: "103", name: "AC Milan" },
  { id: "111", name: "Juventus" },
  { id: "114", name: "Napoli" },
];

export type TvGroup = "News" | "Finance" | "Football";

/**
 * Live TV channels on the overview, played with YouTube's own embedded player (no key, nothing downloaded by
 * Pulse's server). `id` is the YouTube channel id (it starts with "UC"): the player shows whatever that channel
 * is streaming live right now. A channel that isn't live at that moment shows YouTube's "offline" message.
 * To add a channel: add a line with its name, its group and its channel id.
 */
// `videoId` is a fixed link to a channel's 24/7 stream, for channels whose stream YouTube won't show through its
// "this channel's live stream" link (checked 25 Oct 2026). If one stops playing, the channel has restarted its
// stream: update the id, or set YOUTUBE_API_KEY and Pulse finds the current stream by itself.
export const LIVE_TV_CHANNELS: { id: string; name: string; group: TvGroup; videoId?: string; note?: string }[] = [
  { id: "UC16niRr50-MSBwiO3YDb3RA", name: "BBC News", group: "News", videoId: "PmmEevogFZg" },
  { id: "UCoMdktPbSTixAyNGwb-UYkQ", name: "Sky News", group: "News", videoId: "umLWFz4izTM" },
  { id: "UCNye-wNBqNL5ZzHSJj3l8Bg", name: "Al Jazeera English", group: "News" },
  { id: "UCknLrEdhRCp1aegoMqRaCZg", name: "DW News", group: "News" },
  { id: "UCQfwfsi5VrQ8yKZ-UWmAEFg", name: "France 24 English", group: "News" },
  { id: "UCeY0bbntWzzVIaj2z3QigXg", name: "NBC News NOW", group: "News" },
  { id: "UCIALMKvObZNtJ6AmdCLP7Lg", name: "Bloomberg TV", group: "Finance", videoId: "QB5BNdBFujE" },
  { id: "UCEAZeUIeJs0IjQiqTCdVSIg", name: "Yahoo Finance", group: "Finance" },
  // talkSPORT runs a 24/7 live stream; ESPN FC, Sky Sports, TNT, DAZN and CBS Golazo only go live for some shows.
  { id: "UCWw6scNyopJ0yjMu1SyOEyw", name: "talkSPORT", group: "Football", videoId: "uLWEssCrXYc" },
];

/** Indexes shown in the markets ticker (Yahoo Finance symbols). */
export const INDEXES = [
  { symbol: "^FTSE", name: "FTSE 100" },
  { symbol: "^GSPC", name: "S&P 500" },
  { symbol: "^IXIC", name: "Nasdaq" },
];
