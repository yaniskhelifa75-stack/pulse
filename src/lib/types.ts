// Shared data shapes used by both the server (API routes) and the dashboard page.

export type SectionId = "football" | "ai" | "banking" | "world" | "gaming";

/** The games the Gaming tab follows (see GAMES in src/lib/sources.ts). */
export type GameId = "gta6" | "r6";

/** Who a Gaming story comes from: players and fan sites, the game's makers, or the big gaming sites. */
export type GameVoice = "community" | "official" | "press";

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

  // ---------- only for things that aren't plain articles (trusted social sources, builder finds) ----------

  /** What it is: a social post, a video, a podcast episode, a GitHub repo or a software release. */
  kind?: ItemKind;
  /** The full text when Pulse already has it (a post, release notes, an episode's description), as plain text. */
  body?: string;
  /** Links for the reader's footer, e.g. "Open on Telegram" and "Open on X". */
  links?: ItemLink[];
  /** The account behind a post, e.g. "@david-ornstein.bsky.social". */
  handle?: string;
  /** Where a transfer story has got to (Transfers tracker). */
  stage?: TransferStage;
  /** Clubs named in a transfer story. */
  clubs?: string[];
  /** A YouTube video's id, for the player in the reader. */
  videoId?: string;
  /** A podcast episode's audio file. */
  audio?: string;
  /** A GitHub repository's details. */
  repo?: RepoInfo;
  /** A small label, e.g. a resource's category ("Mods") or "Show HN". */
  tag?: string;
  /** Which followed game a Gaming story is about. */
  game?: GameId;
  /** Who it comes from (Gaming): the community comes first on the tab. */
  voice?: GameVoice;
}

/**
 * Where a transfer story has got to, in Fabrizio Romano's own words (see src/lib/social/stages.ts), from first
 * interest to "Official". "off" = the deal collapsed; "rumour" = BBC Sport's gossip column.
 */
export type TransferStage = "interest" | "talks" | "bid" | "advanced" | "agreement" | "herewego" | "final" | "official" | "off" | "rumour";

export type ItemKind = "post" | "video" | "podcast" | "repo" | "release";

export interface ItemLink {
  label: string;
  url: string;
}

export interface RepoInfo {
  /** "owner/name" */
  fullName: string;
  stars?: number;
  language?: string;
  createdAt?: string;
  topics?: string[];
}

export interface SourceStatus {
  id: string;
  name: string;
  homepage: string;
  ok: boolean;
  count: number;
  error?: string;
  /** What to do about it, in plain words, when it's something you can fix (like a missing key). */
  hint?: string;
}

/** A trusted source's status, with when its newest item is from and why Pulse trusts it. */
export interface FeedSourceStatus extends SourceStatus {
  /** ISO date of its newest item. */
  newest?: string | null;
  /** One line on why it's worth trusting. */
  why?: string;
  /** A short, neutral note on its point of view, where that matters. */
  leaning?: string;
  /** Shown from cached items because the source didn't answer just now. */
  stale?: boolean;
  /** How many items the source gave, before filtering (`count` is how many are shown). */
  fetched?: number;
}

/** A topic that's trending on Bluesky right now. */
export interface TrendTopic {
  name: string;
  description?: string;
  url: string;
  posts?: number;
  /** "hot", "trending" or "cooling" */
  status?: string;
  category?: string;
}

/** The Transfers tracker on the Football tab (and the strip on the overview). */
export interface TransfersResponse {
  fetchedAt: string;
  /** Transfer stories from every source, newest first, each with its stage and the clubs it names. */
  items: NewsItem[];
  /** The Here We Go Podcast's latest episodes. */
  podcast: NewsItem[];
  /** Popular posts on Bluesky's Premier League feed. */
  trending: NewsItem[];
  /** Shown instead of `trending` if that feed can't be read without signing in. */
  topics: TrendTopic[];
  sources: FeedSourceStatus[];
}

/** The AI tab's builder blocks. */
export interface BuildersResponse {
  fetchedAt: string;
  /** What the community built and released: "I built..." posts on Bluesky, dev.to write-ups, Product Hunt launches, new open models. */
  builtPosts: NewsItem[];
  devto: NewsItem[];
  productHunt: NewsItem[];
  models: NewsItem[];
  github: NewsItem[];
  skills: NewsItem[];
  releases: NewsItem[];
  showHn: NewsItem[];
  simon: NewsItem[];
  latent: NewsItem[];
  sources: FeedSourceStatus[];
}

/** "From people you trust" and "Trending on Bluesky" for Banking & Markets or World & Politics. */
export interface TrustedResponse {
  fetchedAt: string;
  section: "banking" | "world";
  trusted: NewsItem[];
  trending: NewsItem[];
  topics: TrendTopic[];
  /** The Bluesky feed the trending posts come from. */
  trendingFeed: { name: string; url: string };
  sources: FeedSourceStatus[];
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

// ---------- reading an article inside Pulse ----------

/** One piece of an article's text, kept as plain text (never HTML). */
export interface ArticleBlock {
  /** p = paragraph, h = subheading, quote = quoted passage, li = list item, pre = preformatted text */
  kind: "p" | "h" | "quote" | "li" | "pre";
  text: string;
}

/** Why Pulse can't show an article's text, in which case the reader shows the feed's summary and a friendly note. */
export type UnavailableReason =
  | "video" // a video or audio page
  | "paywall" // for subscribers only
  | "blocked" // the site doesn't let apps read it
  | "live" // a live page that keeps changing
  | "discussion" // a discussion thread (Hacker News)
  | "unsupported" // not a web article (a social media post, a PDF...)
  | "needskey" // read through an API that needs a key Pulse doesn't have yet (The Guardian)
  | "limited" // the API's free allowance is used up for now (GitHub, 60 calls an hour without a key)
  | "notext" // the page has no article text
  | "failed"; // couldn't load it just now (try again)

export type ArticleResponse =
  | {
      status: "ok";
      url: string;
      /** 3-5 of the article's own sentences, picked automatically, in the order they appear. Can be empty for short pieces. */
      keyPoints: string[];
      blocks: ArticleBlock[];
      words: number;
      minutes: number;
    }
  | { status: "unavailable"; url: string; reason: UnavailableReason; description?: string };

// ---------- football ----------

export type MatchState = "pre" | "in" | "post";

export interface MatchTeam {
  /** ESPN's team number (used to spot the world's top clubs). */
  id?: string;
  name: string;
  short: string;
  logo?: string;
  score: string | null;
  winner?: boolean;
}

/** A goal or red card shown under a finished or live match card. */
export interface MatchIncident {
  side: "home" | "away";
  kind: "goal" | "own-goal" | "penalty" | "red";
  minute: string;
  player: string;
}

export interface Match {
  id: string;
  competition: string;
  competitionId: string;
  date: string;
  /** "pre" = not started, "in" = live, "post" = finished (or called off) */
  state: MatchState;
  /** Short status in plain words: "FT", "HT", "Postponed"... (never ESPN's US-time text). */
  detail: string;
  clock?: string;
  home: MatchTeam;
  away: MatchTeam;
  link?: string;
  venue?: string;
  /** Called off: postponed, cancelled, abandoned or suspended. */
  calledOff?: boolean;
  incidents?: MatchIncident[];
  /** How many of the world's top clubs are playing: 2, 1 or 0 (see TOP_CLUBS in sources.ts). */
  big?: 0 | 1 | 2;
}

/** One line on the match timeline. */
export interface MatchEvent {
  kind: "goal" | "own-goal" | "penalty" | "missed-penalty" | "yellow" | "red" | "second-yellow" | "sub" | "ht" | "ft" | "et";
  minute: string;
  side: "home" | "away" | null;
  player?: string;
  assist?: string;
  /** For substitutions: who came on and who went off. */
  playerIn?: string;
  playerOut?: string;
  /** Score straight after a goal, e.g. "0-2". */
  score?: string;
}

export interface MatchStat {
  label: string;
  home: number;
  away: number;
  /** How to show the numbers, e.g. "68.5%" or "15". */
  homeText: string;
  awayText: string;
}

export interface LineupPlayer {
  name: string;
  /** Surname, for the small chips on the pitch. */
  short: string;
  number?: string;
  position?: string;
  /** Which line they play in, for the plain lists when the formation can't be drawn. */
  line?: "GK" | "DEF" | "MID" | "FWD";
  goals: number;
  ownGoals: number;
  yellow: boolean;
  red: boolean;
  /** Minute they came on / went off, e.g. "65'". */
  subIn?: string;
  subOut?: string;
}

export interface Lineup {
  formation?: string;
  /** Starters by line from the goalkeeper forwards, each row left to right. Missing when the shape can't be worked out. */
  rows?: LineupPlayer[][];
  starters: LineupPlayer[];
  bench: LineupPlayer[];
}

export interface FormGame {
  result: "W" | "D" | "L";
  opponent: string;
  homeAway: "home" | "away";
  score: string;
  date: string;
  competition?: string;
}

export interface MatchDetailTeam extends MatchTeam {
  id: string;
  fullName: string;
  /** League position and points, when the competition has a table. */
  rank?: number;
  points?: number;
  played?: number;
  form: FormGame[];
}

export interface MatchDetail {
  id: string;
  competition: string;
  competitionId: string;
  date: string;
  state: MatchState;
  /** "FT", "HT", "AET", "Postponed"... Empty before kick-off (the page shows a countdown instead). */
  statusText: string;
  clock?: string;
  calledOff?: boolean;
  home: MatchDetailTeam;
  away: MatchDetailTeam;
  venue?: string;
  city?: string;
  attendance?: number;
  events: MatchEvent[];
  stats: MatchStat[];
  lineups: { home?: Lineup; away?: Lineup };
  headToHead: { summary?: string; games: { date: string; home: string; away: string; homeScore: string; awayScore: string; competition?: string }[] };
  recap?: { headline: string; keyPoints: string[]; blocks: ArticleBlock[] };
  link?: string;
  fetchedAt: string;
}

export interface ScoresResponse {
  fetchedAt: string;
  source: string;
  matches: Match[];
  errors: string[];
}

// ---------- league tables and leaders ----------

/**
 * A coloured mark beside a team's position, from ESPN's own notes:
 * ucl = Champions League places, releg = relegation zone; in the Champions League itself,
 * last16 = straight into the round of 16, playoff = knockout play-offs, out = knocked out.
 */
export type TableZone = "ucl" | "releg" | "last16" | "playoff" | "out";

export interface TableRow {
  rank: number;
  teamId: string;
  team: string;
  /** ESPN's full name, e.g. "Manchester United" when `team` is "Man Utd". */
  fullName?: string;
  logo?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  /** Goal difference. */
  gd: number;
  points: number;
  zone?: TableZone;
  /** ESPN's words for the zone, e.g. "Champions League" or "Relegation playoff". */
  note?: string;
}

export interface LeaderRow {
  /** Shared when tied: 1, 2, 2, 4... */
  rank: number;
  name: string;
  team: string;
  teamId?: string;
  logo?: string;
  value: number;
}

export type LeaderKind = "goals" | "assists" | "shotsOnTarget";

export interface LeagueResponse {
  comp: string;
  name: string;
  /** "2026-27" */
  season?: string;
  fetchedAt: string;
  /** Empty if the table couldn't be loaded (see errors). */
  table: TableRow[];
  /** For the Champions League: "League phase". */
  tableTitle?: string;
  /** Which zones appear in this table, in order, with ESPN's words for them (for the key under the table). */
  zones: { zone: TableZone; label: string }[];
  leaders: Record<LeaderKind, LeaderRow[]>;
  link: string;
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

export type PrayerKey = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";

export interface PrayerTime {
  key: PrayerKey;
  name: string;
  /** London clock time, "HH:MM". */
  time: string;
  /** The exact moment, as an ISO date, so the page can count down to it. */
  at: string;
}

export interface PrayerResponse {
  fetchedAt: string;
  /** The London date these times are for, "YYYY-MM-DD". */
  date: string;
  source: "london-unified" | "calculated";
  sourceLabel: string;
  /** Islamic date, e.g. "14 Jumādá al-ūlá 1448 AH". */
  hijri?: string;
  /** Fajr, Sunrise, Dhuhr, Asr, Maghrib and Isha, in that order. */
  times: PrayerTime[];
  /** Tomorrow's Fajr, so the countdown keeps going after Isha. */
  tomorrowFajr?: PrayerTime;
  /** Set when the London Unified timetable couldn't be reached and calculated times are shown instead. */
  warning?: string;
}

/** A game on RAWG's release lists (Gaming tab, "New releases"). */
export interface GameRelease {
  id: string;
  name: string;
  /** Release date, "YYYY-MM-DD". */
  released: string;
  image?: string;
  /** "PC", "PlayStation", "Xbox", "Nintendo"... */
  platforms: string[];
  url: string;
  metacritic?: number;
}

/** The Gaming tab's extras: what people post about each game, and new and upcoming releases. */
export interface GamesResponse {
  fetchedAt: string;
  /** The most-liked recent Bluesky posts about each game. */
  people: Record<GameId, NewsItem[]>;
  releases: {
    /** False until RAWG_API_KEY is set. */
    configured: boolean;
    /** Out in the last three weeks, most popular first. */
    outNow: GameRelease[];
    /** Out in the next three months, most anticipated first. */
    comingSoon: GameRelease[];
    /** GTA 6's release date on RAWG (for the countdown), if known. */
    gta6?: string;
    /** Why the list is missing, in plain words. */
    hint?: string;
  };
  sources: FeedSourceStatus[];
}

/** One day's forecast for London. Temperatures in °C, rain as the highest chance in the day (%). */
export interface WeatherDay {
  high: number;
  low: number;
  rain: number;
  /** WMO weather code (see src/lib/weatherCodes.ts). */
  code: number;
}

/** London's weather for the main page, from Open-Meteo (see src/lib/weather.ts). */
export interface WeatherResponse {
  fetchedAt: string;
  now: {
    temp: number;
    feels: number;
    code: number;
    isDay: boolean;
    /** Wind speed in mph. */
    wind: number;
  };
  today: WeatherDay;
  tomorrow?: WeatherDay;
  /** Hour by hour from the start of today to the end of tomorrow (London time). */
  hours: { at: string; temp: number; rain: number; code: number }[];
}

// ---------- alarms: prayer alerts and your own alarms (src/lib/alarms/, src/components/Alarms.tsx) ----------

/** The five prayers an alert can follow (sunrise isn't a prayer, so it has no alert). */
export type AlarmPrayer = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";

/** How many minutes before the prayer the alert rings: 0 is "on time". */
export type LeadMin = 0 | 5 | 10 | 15 | 30;

/** One of your own alarms. */
export interface OwnAlarm {
  /** A short random id, made by the page when the alarm is added. */
  id: string;
  /** London clock time, "HH:MM". */
  time: string;
  /** Its name, up to 40 characters; empty means "Alarm". */
  label: string;
  /** The days it rings, 0 = Sunday ... 6 = Saturday (like JavaScript's getDay). Empty: it rings once, then turns off. */
  days: number[];
  enabled: boolean;
}

export interface AlarmSettings {
  /** Goes up by one on every change, so two changes made at once can't undo each other. */
  version: number;
  prayers: Record<AlarmPrayer, boolean>;
  leadMin: LeadMin;
  alarms: OwnAlarm[];
}

/** What /api/alarms answers. */
export interface AlarmsResponse {
  /** False until the server has its keys (VAPID, Upstash Redis and QStash); `missing` lists the names. */
  configured: boolean;
  missing: string[];
  /** The public half of the push key pair, which the phone needs to sign up for notifications. */
  publicKey: string | null;
  settings: AlarmSettings;
  /** How many phones or browsers get the notifications. */
  devices: number;
  /** The next few alarms due, soonest first. */
  next: { at: string; title: string; kind: "prayer" | "alarm" }[];
  /** The private link the iPhone "Pulse Alarms" Shortcut reads to copy the alarms into the Clock app, or null. */
  clockUrl: string | null;
}
