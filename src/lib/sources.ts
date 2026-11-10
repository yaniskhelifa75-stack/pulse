// The list of every news source Pulse reads. All are free; only The Guardian needs a free key. The trusted social sources and builder finds are further down (TRANSFER_SOURCES, TRUSTED_SECTIONS...).
// To add a source: add an entry to the right section below and restart the app.

import type { GameId, GameVoice, SectionId } from "./types";

export type SourceKind =
  /**
   * An RSS feed. `game`: every story in it is about that game (tagged with it). `keepGames`: only stories whose
   * headline names one of these games are kept (general gaming sites). `voice`: fan site, the game's makers or a big
   * gaming site (the Gaming tab shows the community first). `timeoutMs`: how long to wait for a slow site (10 s if not
   * set); the page never waits that long for it (see src/lib/news.ts), the download just finishes in the background.
   */
  | { kind: "rss"; url: string; game?: GameId; keepGames?: GameId[]; voice?: GameVoice; timeoutMs?: number }
  /** ESPN's public JSON news endpoint (ESPN's RSS feeds block automated readers). */
  | { kind: "espn-news"; leagues: string[] }
  /** Hacker News, via its official Algolia search API. */
  | { kind: "hn"; query: string; minPoints: number }
  /** The Guardian, via its official Open Platform API (needs GUARDIAN_API_KEY; see src/lib/guardian.ts). */
  | { kind: "guardian"; guardianSection: string }
  /** A public Telegram channel, through Telegram's own web preview (see src/lib/social/telegram.ts). */
  | { kind: "telegram"; channel: string; xHandle: string };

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
  /** Most stories kept for the section (45 if not set). */
  maxItems?: number;
  /** Prefer stories from the last this-many days (3 if not set). */
  recentDays?: number;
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
      // All of Fabrizio's posts (match news, quotes, stats, transfers), from his official Telegram channel, which
      // repeats what he posts on X and Instagram. His transfer posts also feed the Transfers tracker (TRANSFER_SOURCES).
      {
        id: "fabrizio-football",
        name: "Fabrizio Romano",
        homepage: "https://t.me/s/fabrizioromanotg",
        kind: "telegram",
        channel: "fabrizioromanotg",
        xHandle: "FabrizioRomano",
      },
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
    blurb: "GTA 6, Rainbow Six Siege and new releases",
    // GTA 6 and Rainbow Six Siege only: fan sites that report what players find (and the rumours) and Dexerto (the
    // community), Siege's own patch notes (official), and the big sites' stories that name one of the two games. Each game keeps its own two weeks of stories
    // (or its newest, up to 90 days old, when it's quiet), so Siege's slower news isn't pushed out by GTA 6's.
    maxItems: 90,
    recentDays: 14,
    sources: [
      { id: "rockstar-intel", name: "Rockstar Intel", homepage: "https://www.rockstarintel.com/", kind: "rss", url: "https://rockstarintel.com/feed/", keepGames: ["gta6"], voice: "community", timeoutMs: 25_000 },
      { id: "gtaboom", name: "GTA BOOM", homepage: "https://www.gtaboom.com/", kind: "rss", url: "https://www.gtaboom.com/feed", keepGames: ["gta6"], voice: "community" },
      { id: "dexerto-gta", name: "Dexerto GTA", homepage: "https://www.dexerto.com/gta/", kind: "rss", url: "https://www.dexerto.com/gta/feed/", keepGames: ["gta6"], voice: "community" },
      { id: "dexerto-r6", name: "Dexerto Siege", homepage: "https://www.dexerto.com/rainbow-six/", kind: "rss", url: "https://www.dexerto.com/rainbow-six/feed/", game: "r6", voice: "community" },
      { id: "thegamer-r6", name: "TheGamer", homepage: "https://www.thegamer.com/tag/rainbow-six-siege/", kind: "rss", url: "https://www.thegamer.com/feed/tag/rainbow-six-siege/", game: "r6", voice: "press" },
      { id: "steam-r6", name: "Ubisoft", homepage: "https://store.steampowered.com/news/app/359550", kind: "rss", url: "https://store.steampowered.com/feeds/news/app/359550/", game: "r6", voice: "official" },
      { id: "ign", name: "IGN", homepage: "https://www.ign.com/", kind: "rss", url: "https://feeds.feedburner.com/ign/all", keepGames: ["gta6", "r6"], voice: "press" },
      { id: "eurogamer", name: "Eurogamer", homepage: "https://www.eurogamer.net/", kind: "rss", url: "https://www.eurogamer.net/feed", keepGames: ["gta6", "r6"], voice: "press" },
      { id: "pcgamer", name: "PC Gamer", homepage: "https://www.pcgamer.com/", kind: "rss", url: "https://www.pcgamer.com/feeds.xml", keepGames: ["gta6", "r6"], voice: "press" },
    ],
  },
];

/**
 * The games the Gaming tab follows. `match` finds a story about the game from its headline (GTA 6 is set in Vice City,
 * Leonida, with Jason and Lucia). `bluesky` are the searches for what players post; `minLikes` keeps out posts
 * hardly anyone saw.
 */
export const GAMES: Record<GameId, { name: string; match: RegExp; bluesky: string[]; minLikes: number; rawgSlug?: string }> = {
  gta6: {
    name: "GTA 6",
    match: /\b(GTA ?(6|VI)|Grand Theft Auto (6|VI)|Leonida|Vice City|Jason and Lucia)\b/i,
    bluesky: ["GTA 6", "GTA6", "GTA VI"],
    minLikes: 10,
    rawgSlug: "grand-theft-auto-vi",
  },
  r6: {
    name: "Rainbow Six Siege",
    match: /\b(Rainbow ?(Six|6)|R6(S| ?Siege)?|Siege X)\b/i,
    bluesky: ["Rainbow Six Siege", "Siege X", "R6 Siege"],
    minLikes: 2,
  },
};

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

// ---------- trusted social sources (picked by Yanis from Scout's research) ----------
// Each one has a one-line "why trust them" note, and a short, neutral note on its point of view where that matters.
// Both are shown in the app under each block. Rules Pulse follows for these:
// - robots.txt is respected: GitHub and YouTube are read only through their official APIs (their sites ask apps not
//   to read the .atom and videos.xml feeds), and nothing from Reddit (it blocks apps it hasn't approved).
// - Subscriber-only sites (The Athletic, FT, The Economist, Bloomberg) are never downloaded for their text: Pulse
//   shows the feed's or the post's summary and the "for subscribers" note. Reuters is shown through its own Bluesky
//   posts. The Guardian is read only through its API.
// - Every source is kept on Pulse's server for a while (see src/lib/social/ttl.ts), so they're asked rarely.

/** Where a trusted source's items come from. */
export type TrustedFeed =
  /** A public Telegram channel's web preview (t.me/s/...). */
  | { kind: "telegram"; channel: string; xHandle: string }
  /** A Bluesky account's own posts (not replies or reposts). `title`: what the headline is, the post or its link card. */
  | { kind: "bluesky"; handle: string; title: "post" | "card" }
  | { kind: "rss"; urls: string[] }
  /** The Guardian's API, by tag (needs GUARDIAN_API_KEY). */
  | { kind: "guardian-tag"; tag: string };

export interface TrustedSource {
  id: string;
  name: string;
  /** Letters for the round badge next to each item. */
  initials: string;
  homepage: string;
  why: string;
  leaning?: string;
  feed: TrustedFeed;
}

/** The Transfers tracker's sources (Football tab and the overview's "Latest transfer news"). */
export const TRANSFER_SOURCES: TrustedSource[] = [
  {
    id: "fabrizio",
    name: "Fabrizio Romano",
    initials: "FR",
    homepage: "https://t.me/s/fabrizioromanotg",
    why: "The best-known transfer reporter; his \"Here we go!\" means he's sure a deal is agreed. His official Telegram channel repeats his X posts.",
    feed: { kind: "telegram", channel: "fabrizioromanotg", xHandle: "FabrizioRomano" },
  },
  {
    id: "ornstein-bsky",
    name: "David Ornstein",
    initials: "DO",
    homepage: "https://bsky.app/profile/david-ornstein.bsky.social",
    why: "The Athletic's senior football reporter, known for careful, well-sourced Premier League scoops. These are his own Bluesky posts.",
    feed: { kind: "bluesky", handle: "david-ornstein.bsky.social", title: "post" },
  },
  {
    id: "ornstein-athletic",
    name: "The Athletic",
    initials: "DO",
    homepage: "https://www.nytimes.com/athletic/author/david-ornstein/",
    why: "David Ornstein's stories on The Athletic (owned by The New York Times). For subscribers, so Pulse shows the headline and summary.",
    feed: { kind: "rss", urls: ["https://www.nytimes.com/athletic/rss/author/david-ornstein/"] },
  },
  {
    id: "guardian-transfers",
    name: "The Guardian",
    initials: "G",
    homepage: "https://www.theguardian.com/football/transfer-window",
    why: "The Guardian's transfer window coverage: news, analysis and confirmed deals, read through its official API.",
    feed: { kind: "guardian-tag", tag: "football/transfer-window" },
  },
  {
    id: "bbc-gossip",
    name: "BBC Sport gossip",
    initials: "BBC",
    homepage: "https://www.bbc.co.uk/sport/football/gossip",
    why: "BBC Sport's daily round-up of what the papers are reporting. Always marked Rumour: these aren't confirmed.",
    feed: { kind: "rss", urls: ["https://feeds.bbci.co.uk/sport/football/gossip/rss.xml"] },
  },
];

/** Extras under the football news: Fabrizio's podcast and what's trending on Bluesky. */
export const TRANSFER_EXTRAS = {
  podcast: {
    name: "The Here We Go Podcast",
    url: "https://rss.art19.com/the-here-we-go-podcast",
    homepage: "https://rss.art19.com/the-here-we-go-podcast",
    why: "Fabrizio Romano's podcast on the latest transfer news.",
  },
  trending: {
    name: "Premier League Football",
    feed: "at://did:plc:ukwly4246zmbi537o4u36pff/app.bsky.feed.generator/aaadbzfr4m6dm",
    url: "https://bsky.app/profile/did:plc:ukwly4246zmbi537o4u36pff/feed/aaadbzfr4m6dm",
    why: "A Premier League feed made by a Bluesky user: the most-liked recent posts from fans and accounts. Not checked by Pulse.",
    /** Bluesky's trend categories to show instead, if the feed ever needs signing in. */
    fallbackCategories: ["sports"],
  },
};

/** "From people you trust" and "Trending on Bluesky" on Banking & Markets and World & Politics. */
export const TRUSTED_SECTIONS: Record<
  "banking" | "world",
  { sources: TrustedSource[]; trending: { name: string; feed: string; url: string; why: string }; topicCategories: string[] }
> = {
  banking: {
    sources: [
      {
        id: "net-interest",
        name: "Net Interest",
        initials: "NI",
        homepage: "https://www.netinterest.co/",
        why: "Weekly essays on banks and finance by Marc Rubinstein, a former bank analyst and hedge fund partner.",
        feed: { kind: "rss", urls: ["https://www.netinterest.co/feed"] },
      },
      {
        id: "matt-levine",
        name: "Matt Levine",
        initials: "ML",
        homepage: "https://bsky.app/profile/matt-levine.bsky.social",
        why: "Bloomberg Opinion columnist and former Goldman Sachs banker and lawyer; Money Stuff explains finance clearly. His own Bluesky posts.",
        leaning: "Opinion, often wry. Money Stuff on Bloomberg's site is for subscribers.",
        feed: { kind: "bluesky", handle: "matt-levine.bsky.social", title: "card" },
      },
      {
        id: "ft-alphaville",
        name: "FT Alphaville",
        initials: "FT",
        homepage: "https://www.ft.com/alphaville",
        why: "The Financial Times' markets and finance blog, written by FT journalists.",
        leaning: "Opinionated and irreverent. For FT subscribers, so Pulse shows the summary.",
        feed: { kind: "rss", urls: ["https://www.ft.com/alphaville?format=rss"] },
      },
    ],
    trending: {
      name: "Trending Finance",
      feed: "at://did:plc:t26pw5zbvjkx5z5eo3axomoc/app.bsky.feed.generator/trending-finance",
      url: "https://bsky.app/profile/did:plc:t26pw5zbvjkx5z5eo3axomoc/feed/trending-finance",
      why: "A finance feed made by a Bluesky user: popular posts on markets and the economy, opinions included. Not checked by Pulse.",
    },
    topicCategories: [],
  },
  world: {
    sources: [
      {
        id: "reuters-bsky",
        name: "Reuters",
        initials: "R",
        homepage: "https://bsky.app/profile/reuters.com",
        why: "International news agency whose reports are written to be factual and are used by newsrooms worldwide. Shown through its own Bluesky posts.",
        leaning: "A wire service: aims for straight, neutral reporting.",
        feed: { kind: "bluesky", handle: "reuters.com", title: "post" },
      },
      {
        id: "economist",
        name: "The Economist",
        initials: "E",
        homepage: "https://www.economist.com/the-world-this-week",
        why: "Weekly magazine with a global view: The world this week and International.",
        leaning: "Its own stated view is classical liberal: pro free markets and free trade. For subscribers, so Pulse shows the summary.",
        feed: { kind: "rss", urls: ["https://www.economist.com/the-world-this-week/rss.xml", "https://www.economist.com/international/rss.xml"] },
      },
      {
        id: "bellingcat",
        name: "Bellingcat",
        initials: "B",
        homepage: "https://www.bellingcat.com/",
        why: "Open-source investigators who check events from public evidence like satellite images, videos and flight data, and show how they did it.",
        leaning: "Independent investigative group based in the Netherlands.",
        feed: { kind: "rss", urls: ["https://www.bellingcat.com/feed/"] },
      },
    ],
    trending: {
      name: "News",
      feed: "at://did:plc:kkf4naxqmweop7dv4l2iqqf5/app.bsky.feed.generator/news-2-0",
      url: "https://bsky.app/profile/did:plc:kkf4naxqmweop7dv4l2iqqf5/feed/news-2-0",
      why: "A news feed made by a Bluesky user that collects posts from news organisations' own accounts. English posts only; not checked by Pulse.",
    },
    // Bluesky's own list of what's being talked about, limited to these categories.
    topicCategories: ["politics", "news", "world"],
  },
};

/** The AI tab's "builder finds": first what the community built and released, then GitHub and the rest. */
export const BUILDER_SOURCES = {
  builtPosts: {
    name: "Bluesky",
    /** Searches for people showing what they made; only posts that say "I built / we shipped..." are kept. */
    queries: ["built with Claude", "I built Claude", "I built MCP", "I built AI agent", "open-sourced Claude"],
    days: 7,
    minLikes: 2,
    why: "People on Bluesky showing what they built with AI this week, most-liked first. Not checked by Pulse.",
  },
  devto: {
    name: "dev.to",
    urls: ["https://dev.to/feed/tag/claude", "https://dev.to/feed/tag/mcp"],
    homepage: "https://dev.to/t/claude",
    why: "Developers' own write-ups on dev.to (tags claude and mcp): what they built and how.",
  },
  productHunt: {
    name: "Product Hunt",
    url: "https://www.producthunt.com/feed?category=artificial-intelligence",
    homepage: "https://www.producthunt.com/categories/ai",
    why: "New AI products launched by their makers on Product Hunt, newest first. Launches, not reviews.",
  },
  hfModels: {
    name: "Hugging Face",
    homepage: "https://huggingface.co/models?sort=trending",
    /** Only models first published in the last this-many days (new releases, not old favourites). */
    days: 30,
    why: "New open models trending on Hugging Face, released by labs and the community in the last 30 days. Likes show interest, not quality.",
  },
  github: {
    name: "New on GitHub",
    /** One search per topic: repos created in the last 14 days with more than 20 stars, most stars first. */
    topics: ["mcp", "claude-code", "mcp-server"],
    days: 14,
    minStars: 20,
    why: "New repositories tagged mcp, mcp-server or claude-code from the last 14 days with 20+ stars, from GitHub's search. Stars show interest, not quality.",
  },
  skills: {
    name: "awesome-claude-code",
    repo: "hesreallyhim/awesome-claude-code",
    /** The list's table of resources: commits that change it are new additions. */
    csv: "THE_RESOURCES_TABLE_NEW.csv",
    why: "A community-curated list of Claude Code skills, plugins, hooks and tools. Pulse shows the newest additions.",
  },
  releases: {
    name: "Claude Code releases",
    repo: "anthropics/claude-code",
    why: "Anthropic's official release notes for Claude Code.",
  },
  showHn: {
    name: "Show HN",
    query: "MCP Claude agent agents LLM AI",
    days: 7,
    minPoints: 10,
    why: "Developers showing their own projects on Hacker News. Points are upvotes from other readers.",
  },
  simon: {
    name: "Simon Willison",
    urls: [
      "https://simonwillison.net/tags/claude-code.atom",
      "https://simonwillison.net/tags/model-context-protocol.atom",
      "https://simonwillison.net/tags/skills.atom",
    ],
    homepage: "https://simonwillison.net/",
    why: "Co-creator of the Django web framework who tests AI tools hands-on and writes up what works, with clear disclosures.",
  },
  latent: {
    name: "Latent Space AI News",
    url: "https://latent.space/feeds/news.xml",
    homepage: "https://latent.space/",
    why: "Latent Space's daily digest of what AI builders are talking about. It's put together with the help of AI.",
  },
};

/** Indexes shown in the markets ticker (Yahoo Finance symbols). */
export const INDEXES = [
  { symbol: "^FTSE", name: "FTSE 100" },
  { symbol: "^GSPC", name: "S&P 500" },
  { symbol: "^IXIC", name: "Nasdaq" },
];
