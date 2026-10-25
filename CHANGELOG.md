# Changelog

## 2026-10-25: Tasbih counter

- **Tasbih counter** (like a hand counter) at the top of the Athkar tab and on the overview: press the big round button
  each time you say the phrase and it counts 1, 2, 3... Pick the phrase (سُبْحَانَ اللَّهِ, الْحَمْدُ لِلَّهِ,
  اللَّهُ أَكْبَرُ, أَسْتَغْفِرُ اللَّهَ, لَا إِلَهَ إِلَّا اللَّهُ, سُبْحَانَ اللَّهِ وَبِحَمْدِهِ, اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ)
  and a target (33, 99, 100 or no limit): the gold ring fills towards it, then the next round starts. Reaching the
  target gives a short buzz on phones that allow it (Android; iPhones don't). Each phrase keeps its own count, plus
  today's total across all of them. Reset takes two taps. Both counters share the same count, kept in this browser.
- The overview's Athkar card moved up from the bottom into a new **Athkar & Tasbih** row right under Live TV.
- A **small round tasbih counter** sits above the date at the top of the overview: the same circle as on the
  Athkar tab, smaller, with the dhikr (e.g. الْحَمْدُ لِلَّهِ), the count and "5 / 33" inside. Tap it to count;
  every dhikr is shown as a button beside it (under it on a phone): tap one to switch to it straight away. The limit
  is the one set in the Athkar section, and it shares the same count.

## 2026-10-25: Athkar, The Guardian instead of Reuters, Live from X removed

- **New Athkar tab** (in the old X tab's place, in the prayer times' gold), all in Arabic, from **Hisn al-Muslim**
  (حصن المسلم) by Sa'id ibn Ali ibn Wahf al-Qahtani, with the attribution and a link to hisnmuslim.com on the page.
  - **أذكار الصباح** (23) from Fajr until Asr and **أذكار المساء** (20) from Asr until the next Fajr, picked by itself
    from London's prayer times (before / after 15:00 London time if they haven't loaded). A Morning / Evening switch
    changes it by hand until the next Fajr or Asr.
  - **Two sections you open, like the duas:** أذكار الصباح and أذكار المساء are closed headers (with progress like
    ١ / ٢٣ and an arrow); tap one and all its athkar appear as cards. The one for right now is marked **Now**, and the
    overview card's Start / Continue button opens it directly. Each section keeps its own progress.
  - Each dhikr is a card with its number, its well-known name where it has one (آية الكرسي, سورة الإخلاص والمعوذتان,
    سيد الاستغفار) and its count (مرة واحدة, ٣ مرات, ١٠٠ مرة...). Tap the card each time you say it: it counts down
    ٣, ٢, ١, then shows a check and dims. A bar and **Reset** per section. Kept in this browser for each list and day;
    an evening that runs past midnight carries on until Fajr. Every control is a button with a spoken label.
  - **Laid out for reading** (display only, no word changed, checked on all items): the book's (( )) marks are left
    out, Quran passages get their own block with a gold line and one verse per line, Bismillah on its own line, and
    the book's instruction ("ثلاثَ مرَّاتٍ إذا أصبحَ", "بَعْدَ كُلِّ صَلاَةٍ") on a small line underneath. Duas use the same layout.
  - **Duas / أدعية**: 11 chapters of the book for everyday moments (waking up, leaving and entering home, after
    prayer, riding, travel, worry and grief, distress, debt, istikhara, sleep), each opening with a tap.
  - The text was taken once from hisnmuslim.com's public data by `scripts/build-athkar.mjs` and is stored in
    `src/data/athkar.json`; Pulse never contacts the site while running. The book's Arabic is unchanged apart from
    the morning / evening split its own notes describe (the script checks this and the Quranic passages). Item
    "حَسْبِيَ اللَّهُ..." counts 7, as its text says (the site's number says 1).
  - A small **Athkar card** at the bottom of the overview shows morning or evening, the progress, and a button to open it.
  - New font: Amiri (Arabic), served by the app itself and only downloaded when Arabic is on screen.
- **The Guardian replaces Reuters** in World & Politics. Reuters doesn't let apps read its articles, so Pulse no
  longer uses it (old Reuters bookmarks still open with a note). The Guardian comes through its official API with the
  free `GUARDIAN_API_KEY` (in `.env` and Vercel), which allows showing its articles: full stories in the reader, with
  "Open the original" as before. Pulse never downloads theguardian.com pages, only the API. The list is fetched at
  most every 10 minutes and articles are kept for 6 hours, well inside the key's 500 calls a day; a "too many calls"
  answer is logged. Without a key, the Sources box says "Not loading" and what to add.
- **Live from X removed**: the tab, the overview block, its data route and its `X_BEARER_TOKEN` setting. Old bookmarks
  from it are quietly left out of Saved.

## 2026-10-25: Top 5 leagues, big matches first, league tables, both lineups, Live TV

- **Serie A, Bundesliga and Ligue 1** join the Premier League, LaLiga and Champions League everywhere: scores,
  fixtures, live updates, the competition filter and match pages.
- **The biggest matches come first.** Live matches first; then matches between two of the world's top clubs, then
  matches with one, then the rest; then by competition (PL, LaLiga, Serie A, Bundesliga, Ligue 1, UCL); then by time.
  Top clubs are a list of 17 (Real Madrid, Barcelona, Atlético, Man City, Liverpool, Arsenal, Chelsea, Man United,
  Spurs, Bayern, Dortmund, Leverkusen, PSG, Inter, Milan, Juventus, Napoli) plus whoever is in the top 4 of each of the
  five leagues right now. The list is in `src/lib/sources.ts` and matches clubs by ESPN's team number.
- **Football tab:** a new **Big matches** group after Live now (top-club matches in the next 7 days and results from the
  last 3 days), then Upcoming and Recent results by day as before, with the biggest matches first within each day.
  The overview's scores strip shows live matches, then the big matches, then the rest.
- **League tables and leaders** in a new **Leagues** section on the Football tab: a chip for each competition, the
  table (position, crest, team, played, won, drawn, lost, goal difference, points; won/drawn/lost hidden on phones)
  with Champions League places and the relegation zone marked, 10 rows then "Show full table", and the top 5 for
  **goals**, **assists** and **shots on target**. The Champions League shows its 36-team league phase. All from ESPN's
  free data; tables are kept for 30 minutes and leaders for 6 hours. New data route: `/api/league` (password-protected
  like the others).
- **Both lineups at once:** the match page's Lineups tab now draws one full pitch with the away team at the top and the
  home team at the bottom (formations labelled), then both benches side by side (stacked on a phone). If a team's
  shape can't be drawn, it's listed by goalkeeper, defenders, midfielders and forwards instead.
- **Live TV** on the overview, right under the world map: BBC News, Sky News, Al Jazeera English, DW News, France 24,
  NBC News NOW, Bloomberg TV, Yahoo Finance and talkSPORT (24/7 football), grouped News / Finance / Football. It uses
  YouTube's own embedded player, plays inside the page on iPhone, and remembers the last channel.
  - It **starts by itself, muted, when you scroll to it** (browsers only allow sound after a tap), with a big
    "Tap to unmute" button; after that, other channels play with sound. It pauses when you scroll away and lets go of
    the stream after 2 minutes out of view. It doesn't start by itself under Reduce motion, with data saver on, or
    after you press Stop.
  - BBC News, Sky News, Bloomberg TV and talkSPORT don't play through YouTube's "this channel's live stream" link, so
    they have a fixed link to their 24/7 stream. With the free `YOUTUBE_API_KEY`, Pulse finds each channel's current
    live stream itself (remembered for 3 hours, well inside the free daily allowance) and shows "isn't live right now"
    instead of YouTube's error for a channel that's off air.
  - ESPN FC was dropped: it's only live during some shows. Checked: Sky Sports, TNT Sports, DAZN, CBS Golazo and
    The Overlap don't stream around the clock either; talkSPORT does.

## 2026-10-25: Read stories inside Pulse, match pages, a beating logo

- **The Pulse logo beats** like a heart monitor: a bright blip runs along the pulse line every 2.4 seconds and the glow
  beats with it (header and sign-in page). Under Reduce motion the line stays still.
- **Stories open inside Pulse.** Tapping a story now shows the article itself instead of only the feed's one-line teaser:
  - an **In brief** box with the article's 3 to 5 most important sentences, in order, picked automatically (no AI, no key:
    a word-counting method that favours sentences sharing words with the headline and the rest of the story);
  - the reading time, then the story as plain text: the first paragraphs, then **Read the full story**;
  - the big "Read on ..." button became a small "Open the original" link at the bottom, and Save moved to the top bar.
  - The next and previous stories load in the background, so `j` / `k` feel instant.
  - Paywalls are respected: FT, NYT, The Verge and CNBC's members' area are never downloaded (feed summary plus a note).
    Videos, live pages, Reuters (Google News links) and Hacker News threads get a short note too. "Couldn't load" has
    a Try again button.
  - Where the text comes from: IGN and PC Gamer feeds already include it; ESPN via its free API; other sites from the page
    itself (its structured data, a known story box, or Mozilla's Readability). Readable articles are remembered for 6 hours.
  - Safety: the server only downloads public web pages (checked again on every redirect, and local or private-network
    addresses are refused), and article text is shown as plain text, never as the site's own HTML.
- **Football tab:** clear **Live now / Upcoming (next 14 days) / Recent results (last 7 days)** lists, grouped by day
  (Today, Tomorrow, Sat 1 Nov...), 8 per list then "Show all". Results show the scorers and red cards. Postponed or
  abandoned matches are labelled. Crests use ESPN's dark-background versions, so navy crests (Spurs) are visible.
- **Match pages:** tap any match (Football tab or the overview strip) for a page inside Pulse with the score or a
  kick-off countdown, the ground, and three tabs: **Summary** (timeline of goals with assists, own goals, penalties,
  cards and substitutions, plus ESPN's match report with key points; before kick-off: form, league positions and past
  meetings), **Lineups** (formation on a pitch, then the bench with sub minutes) and **Stats** (bars from the centre).
  It updates every 30 seconds during a match and every 2 minutes just before kick-off (when lineups come out), pauses
  in the background and stops when closed. Cmd-click or long-press still opens ESPN.
- **Prayer times for London**, beside the date on the overview and at the top of each section's side panel: Fajr,
  Sunrise, Dhuhr, Asr (Standard), Maghrib and Isha, the next prayer highlighted with a countdown that moves on by
  itself (to tomorrow's Fajr after Isha), and the Islamic date. Times come from the London Unified Prayer Timetable
  (East London Mosque) when `LONDON_PRAYER_TIMES_KEY` is set, otherwise from free calculated times (Aladhan,
  Moonsighting Committee method), which also stand in if the timetable is down. All in London time, GMT or BST.
- Fewer requests to ESPN: scores are fetched a month at a time (6 requests instead of 30), with a quick 45-second
  refresh only for competitions with a match live or about to start. Scores also refresh every minute around kick-off.
- New packages: `@mozilla/readability` (Firefox's reader view, 150 KB) and `linkedom` (a small HTML reader for the
  server, about 5 MB installed with its helpers). Both run only on the server.
- Both new data routes (`/api/article`, `/api/match`) are behind the password lock like the others.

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
