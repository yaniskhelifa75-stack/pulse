// Shared data shapes used by both the server (API routes) and the dashboard page.

export type SectionId = "football" | "ai" | "banking" | "world" | "gaming" | "x";

export interface NewsItem {
  id: string;
  title: string;
  link: string;
  source: string;
  section: SectionId;
  /** ISO date string, or null if the source didn't give a date. */
  publishedAt: string | null;
  summary?: string;
  image?: string;
}

export interface SourceStatus {
  id: string;
  name: string;
  homepage: string;
  ok: boolean;
  count: number;
  error?: string;
}

export interface SectionFeed {
  section: SectionId;
  items: NewsItem[];
  sources: SourceStatus[];
}

export interface NewsResponse {
  fetchedAt: string;
  sections: SectionFeed[];
}

export interface MatchTeam {
  name: string;
  short: string;
  logo?: string;
  score: string | null;
  winner?: boolean;
}

export interface Match {
  id: string;
  competition: string;
  competitionId: string;
  date: string;
  /** "pre" = not started, "in" = live, "post" = finished */
  state: "pre" | "in" | "post";
  detail: string;
  clock?: string;
  home: MatchTeam;
  away: MatchTeam;
  link?: string;
  venue?: string;
}

export interface ScoresResponse {
  fetchedAt: string;
  source: string;
  matches: Match[];
  errors: string[];
}

export interface MarketQuote {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  currency?: string;
  marketTime?: string;
  marketState?: string;
  /** Intraday closing prices for a tiny sparkline. */
  spark: number[];
  link: string;
}

export interface MarketsResponse {
  fetchedAt: string;
  source: string;
  quotes: MarketQuote[];
  error?: string;
}

export interface XPost {
  id: string;
  text: string;
  author: string;
  handle: string;
  createdAt: string;
  link: string;
  topic: string;
}

export interface XResponse {
  fetchedAt: string;
  configured: boolean;
  topics: { id: string; label: string; query: string }[];
  posts: XPost[];
  error?: string;
}
