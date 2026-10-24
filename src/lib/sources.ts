// The list of every news source Pulse reads. All are free and need no API key.
// To add a source: add an entry to the right section below and restart the app.

import type { SectionId } from "./types";

export type SourceKind =
  | { kind: "rss"; url: string }
  /** ESPN's public JSON news endpoint (ESPN's RSS feeds block automated readers). */
  | { kind: "espn-news"; leagues: string[] }
  /** Hacker News, via its official Algolia search API. */
  | { kind: "hn"; query: string; minPoints: number };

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
    blurb: "Premier League, LaLiga and Champions League",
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
      // Reuters stopped publishing public RSS feeds, so its headlines come via Google News search.
      { id: "reuters", name: "Reuters", homepage: "https://www.reuters.com/world/", kind: "rss", url: "https://news.google.com/rss/search?q=site:reuters.com+world+when:1d&hl=en-GB&gl=GB&ceid=GB:en", stripSuffix: " - Reuters" },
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

/** Competitions shown in the live scores strip (ESPN league codes). */
export const COMPETITIONS = [
  { id: "eng.1", name: "Premier League", short: "PL" },
  { id: "esp.1", name: "LaLiga", short: "LaLiga" },
  { id: "uefa.champions", name: "Champions League", short: "UCL" },
];

/** Indexes shown in the markets ticker (Yahoo Finance symbols). */
export const INDEXES = [
  { symbol: "^FTSE", name: "FTSE 100" },
  { symbol: "^GSPC", name: "S&P 500" },
  { symbol: "^IXIC", name: "Nasdaq" },
];

/** Topics searched on X when an X API key is provided. */
export const X_TOPICS = [
  { id: "football", label: "Football", query: "(\"Premier League\" OR LaLiga OR \"Champions League\") -is:retweet lang:en" },
  { id: "ai", label: "AI", query: "(OpenAI OR Anthropic OR \"Google DeepMind\" OR LLM) -is:retweet lang:en" },
  { id: "banking", label: "Markets", query: "(\"M&A\" OR \"investment banking\" OR \"S&P 500\" OR FTSE) -is:retweet lang:en" },
  { id: "world", label: "World", query: "(breaking news world) -is:retweet lang:en" },
  { id: "gaming", label: "Gaming", query: "(PlayStation OR Xbox OR Nintendo OR Steam) -is:retweet lang:en" },
];
