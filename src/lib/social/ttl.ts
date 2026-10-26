// How long Pulse's server keeps each trusted source before asking it again. Pulse checks for news every 5 minutes,
// but these sources are only asked when their copy is older than this, so they're never asked more than they allow.

const MIN = 60 * 1000;

export const TTL = {
  /** Fabrizio Romano's Telegram channel: its newest page. Older pages don't change, so they're kept for 3 hours. */
  telegram: 5 * MIN,
  telegramOlder: 3 * 60 * MIN,
  /** A Bluesky account's own posts. */
  bluesky: 6 * MIN,
  /** Bluesky's trending feeds and trending topics. */
  blueskyTrending: 10 * MIN,
  /** A Bluesky search (the Gaming tab's "What people are posting"). */
  blueskySearch: 15 * MIN,
  /** Hugging Face's trending models. */
  huggingface: 60 * MIN,
  /** RAWG's release lists (its free plan allows 20,000 calls a month; Pulse makes about 12 a day). */
  rawg: 6 * 60 * MIN,
  /** GitHub: without a key it allows 60 calls an hour (10 a minute for searches). */
  github: 60 * MIN,
  /** A repository's README, for the reader's "In brief". */
  githubReadme: 6 * 60 * MIN,
  /** Hacker News (Algolia's free API). */
  hn: 30 * MIN,
  /** RSS and Atom feeds. */
  rss: 12 * MIN,
  /** The Guardian's API (counts towards its 500 free calls a day, shared with World & Politics). */
  guardian: 15 * MIN,
} as const;
