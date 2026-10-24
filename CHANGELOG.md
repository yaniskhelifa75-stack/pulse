# Changelog

## 2026-10-24: Ready to go online

- Password lock for the online copy: set `PULSE_PASSWORD` on Vercel and every browser has to enter it once
  (then it's remembered for 180 days). Pages send you to a sign-in page; the data behind them answers "401".
  On Vercel without a password, Pulse refuses to open. On your Mac nothing changes: no password needed.
- README explains how to put Pulse on Vercel from the private GitHub repository, with automatic updates on every push.

## 2026-10-23: World news map

- New **World news map** at the top of the All overview (under the date, above the markets ticker) and at the top of
  the World & Politics tab. It shows where the major news is happening right now: World & Politics stories, plus
  Banking & Markets stories that name a country (Football, AI and Gaming are left out).
- Dark neon map with a glowing dot per country. Dots grow with the number of stories; places with a story from the
  last 2 hours have a rippling ring. Pink = World & Politics, amber = Markets only.
- Hover or Tab to a dot to see the place and its top headline. Click or tap it (or a row in the **Hotspots** list beside
  the map) to list that place's stories; click a story to read it in the reader, where `j` / `k` move through that
  place's stories. `Esc` goes back. A 6h / 24h / 3 days switch picks the time range (remembered in this browser).
- Places are found from headlines with a local list of countries, demonyms, capitals and well-known places
  (Kremlin, Gaza, Hormuz, White House...). No paid service, no AI. Tricky names (Georgia, Jordan, Chad, Turkey, Paris,
  New Mexico, the Guineas, Niger/Nigeria) need clues, and stories without a clear place are left off.
- On a phone the map fits the screen, shows the 12 busiest places with finger-sized dots, and the Hotspots list
  sits underneath. Under Reduce motion nothing moves: new places get a still ring instead.
- Map shapes are served by the app itself (`public/maps/world-110m.json`, 82 KB, about 28 KB compressed), made once
  from Natural Earth data. No new packages.
- Small fix in the reader: closing it puts focus back on the exact card or map row you opened.

## 2026-10-23: Photos for every source that has them

- Stories from feeds without pictures (Al Jazeera, TechCrunch, CNBC, Hugging Face, Hacker News links)
  now show the article's main photo, read from the article page's link-preview tag. Each card shows the
  neon tile for a moment, then the photo fades in. Photos are remembered for a day.
- Big article photos are swapped for a card-sized copy where the site allows it (Al Jazeera, TechCrunch,
  CNBC), so cards load about 10x less data.
- FT (its pages block automated visits) and Reuters (its links go through Google News) keep the neon tile.

## 2026-10-23: Neon redesign

- New look: deep near-black background with a soft grid and slow-drifting glow, and a neon colour for each
  section (Football green, AI cyan, Banking amber, World magenta, Gaming violet, X electric blue). Text stays
  off-white and every text colour passes the WCAG AA contrast check.
- Stories are now cards instead of a tight list: each section opens with a big lead story, then compact cards.
  Cards use the publisher's own picture from the feed; feeds without pictures get a neon tile with the source's
  initial. Summaries from the feed are shown on one or two lines. Fewer stories up front, with "Show more".
- Reader panel: click a story to read its picture, headline, summary, source and time, with a "Read on ..." button.
  Keys: `j` / `k` or arrows for next / previous, `o` open, `s` save, `Esc` close. Slides in from the right on a
  computer and up from the bottom on a phone.
- Focus mode (button or `f`): dims everything except the part you're reading.
- Motion: cards fade and slide in one after another, the tab underline slides, cards lift and glow on hover,
  live matches have a pulsing dot, the markets ticker scrolls gently (pauses on hover), and loading shows
  shimmer placeholders. All of it switches off when the system "Reduce motion" setting is on.
- New headline font (Space Grotesk, served by the app itself) and a neon app icon.
- No new packages, and no changes to the news sources or the X connection. Search, tabs, bookmarks, the
  competition filter, Refresh, auto-refresh and the phone layout all work as before.

## 2026-10-23: Clearer X error

- When the X developer account is out of API credits, Live from X now says so in plain English
  instead of showing "X API: HTTP 402".

## 2026-10-23: First version

- Built Pulse with Next.js 16, React 19 and Tailwind CSS 4, following `PROMPT.md`.
- Dark-mode dashboard with an "All" overview and one tab each for Football, AI, Banking & Markets,
  World & Politics, Gaming, Live from X and Saved.
- 18 free news sources, no API keys: BBC Sport, Sky Sports, ESPN, The Verge, TechCrunch, Hugging Face,
  Hacker News, FT M&A, NYT DealBook, CNBC (Finance, Investing, Earnings), BBC World, Reuters (via Google News),
  Al Jazeera, IGN, Eurogamer, PC Gamer.
- Live scores, fixtures and recent results for the Premier League, LaLiga and Champions League from ESPN's
  public scoreboard, with a competition filter. Scores refresh every minute while a match is live.
- FTSE 100, S&P 500 and Nasdaq ticker with mini charts (Yahoo Finance).
- Auto-refresh every 5 minutes, plus a Refresh button.
- Search box (press `/`), section tabs, and bookmarks that are kept in the browser.
- Live from X shows a clear "key needed" message until an `X_BEARER_TOKEN` is added to `.env`.
- Checked on desktop and phone sizes.
- README with how to run it.
