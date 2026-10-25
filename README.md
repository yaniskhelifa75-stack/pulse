# Pulse

Your personal news dashboard: one dark-mode page with live feeds for football, AI, banking & markets,
world news and gaming, plus London prayer times and Athkar.

## How to run it

You only need to do step 1 once. After that, step 2 is all you need each time.

1. **Install** (first time only). Open Terminal in this folder and run:

   ```bash
   npm install
   ```

2. **Start Pulse:**

   ```bash
   npm run dev
   ```

3. **Open it:** go to **http://localhost:3000** in your browser.

To stop Pulse, click the Terminal window and press `Ctrl + C`.

**On your phone:** while Pulse is running on your Mac, and your phone is on the same Wi-Fi, open the
"Network" address that Terminal shows when Pulse starts (it looks like `http://192.168.1.20:3000`).
Your Mac has to stay on and running Pulse for this to work.

## Pulse online (Vercel)

The code lives in a private GitHub repository, and Vercel can run it online so you can open Pulse from anywhere,
even with your Mac off. Every time a change is pushed to GitHub, Vercel rebuilds and updates the site by itself
(about a minute).

**One-time setup:**

1. Go to https://vercel.com and **sign up with GitHub** (the free Hobby plan is enough).
2. Click **Add New → Project** and **Import** the `pulse` repository. If it isn't listed, click
   "Adjust GitHub App Permissions" and give Vercel access to it.
3. Before clicking Deploy, open **Environment Variables** and add:
   - `PULSE_PASSWORD`: a long password only you know. Pulse asks for it once per browser, then remembers you
     for 180 days. **Without it the online Pulse refuses to open**, so it can never be public by accident.
   - `GUARDIAN_API_KEY` (optional, recommended): for The Guardian in World & Politics (see "The Guardian" below).
     `LONDON_PRAYER_TIMES_KEY` and `YOUTUBE_API_KEY` are optional too (see below).
4. Click **Deploy**. You get an address like `pulse-something.vercel.app`. Open it on your phone, enter the
   password, and use "Add to Home Screen" to get an app icon.

To change the password later: Vercel → your project → Settings → Environment Variables, edit `PULSE_PASSWORD`,
then Deployments → Redeploy. Every browser has to enter the new password.

On your Mac, `npm run dev` still works exactly as before, with no password.

## What's on the dashboard

| Section | What it shows | Where it comes from (all free) |
| --- | --- | --- |
| Football | News; live scores and fixtures for the Premier League, LaLiga, Serie A, Bundesliga, Ligue 1 and Champions League (last 7 days and next 14), biggest matches first, with a page for every match; league tables and top scorers, assists and shots on target | BBC Sport, Sky Sports and ESPN news; scores, match details, tables and leaders from ESPN's free public data (the same data the claudinho tool uses) |
| AI | Latest AI news | The Verge AI, TechCrunch AI, Hugging Face blog, Hacker News (AI stories with 30+ points) |
| Banking & Markets | Deals, M&A, banks and stocks, plus a FTSE 100 / S&P 500 / Nasdaq ticker | FT Mergers & Acquisitions, NYT DealBook, CNBC Finance, Investing and Earnings; ticker from Yahoo Finance |
| World & Politics | Top world news | BBC World, The Guardian (World section, through its official API: needs a free key, see below), Al Jazeera |
| Gaming | Gaming news | IGN, Eurogamer, PC Gamer |
| Athkar (أذكار) | Morning and evening athkar with a tap counter, and duas for everyday moments, in Arabic | Hisn al-Muslim (حصن المسلم) by Sa'id ibn Ali ibn Wahf al-Qahtani, from the book's official site (hisnmuslim.com), stored inside Pulse |

Features:

- **Tasbih counter** on the Athkar tab and the "All" tab: press the big round button each time you say the phrase.
  Pick the phrase and a target (33, 99, 100 or no limit); each phrase keeps its own count, saved in this browser.
- **Prayer times for London** beside the date (and in each section's side panel): today's times with the next prayer
  highlighted and a countdown. With `LONDON_PRAYER_TIMES_KEY` in `.env` (and in Vercel) they follow the London Unified
  Prayer Timetable from East London Mosque (free key: https://www.londonprayertimes.com/api/); without it, free
  calculated times (Aladhan, Moonsighting Committee method, Standard Asr).
- **Athkar** tab (and a small card at the bottom of the "All" tab): **أذكار الصباح** from Fajr until Asr and
  **أذكار المساء** from Asr until the next Fajr, picked by itself from London's prayer times (before / after 15:00 if
  they haven't loaded). You can switch by hand; that lasts until the next Fajr or Asr. Each dhikr is a card with its
  count (مرة واحدة, ٣ مرات, ١٠٠ مرة...): tap the card each time you say it and it counts down (٣, ٢, ١, then a check)
  and dims when finished. The progress (like ١٢ / ٢٣) is kept in this browser for each list and day, and **Reset**
  starts again. Below, **Duas / أدعية**: 11 chapters of the book for everyday moments, each opening with a tap.
  Works with the keyboard too (Tab to a card's counter, Enter or Space to count).
- **World news map** at the top of the "All" tab (and the World & Politics tab): a glowing dot on each country in
  the major news (World & Politics, plus Markets stories that name a country). Bigger dot = more stories; a rippling
  ring = a new story in the last 2 hours. Hover a dot for the top headline, click it (or a row in **Hotspots**) for
  that place's stories, then click a story to read it. Switch between the last 6 hours, 24 hours or 3 days.
- Refreshes by itself every 5 minutes, and the **Refresh** button updates everything right away.
  While a match is live (or about to kick off), scores update every minute.
- Every story is a card with the publisher's own picture (or a neon tile with the source's initial when the feed
  has no picture), the headline, a short summary when the feed gives one, the source and how long ago it was published.
- **Click a story to read it inside Pulse.** The reader shows an **In brief** box with the 3 to 5 most important
  sentences of the article, the reading time, then the article itself (the first paragraphs, and **Read the full story**
  for the rest). The key points are the article's own sentences, picked by a simple word-counting method that runs on
  the server: no AI and no key. A small link at the bottom ("Open the original") still goes to the publisher's site.
  - Pulse respects paywalls: subscriber-only stories (FT, The New York Times, The Verge, CNBC's members' area) are never
    downloaded; you see the feed's summary and a note saying they're for subscribers. Videos, live pages, Hacker News
    discussions and old Reuters bookmarks (Reuters doesn't let apps read its articles) get a similar short note.
  - The Guardian's stories are read through its official API only (the text usually comes with the list of stories,
    so opening one costs nothing extra); Pulse never downloads theguardian.com pages.
  - In the reader: `j` / `k` (or the arrow keys) for next / previous (the next story loads in the background, so it's
    instant), `o` to open the original, `s` to save, `Esc` to close. Cmd-click (or Ctrl-click) a headline to skip the
    reader and open the article straight away.
- **Live TV** under the world map on the "All" tab: live news channels from YouTube (BBC News, Sky News, Al Jazeera
  English, DW News, France 24, NBC News NOW, Bloomberg TV, Yahoo Finance, talkSPORT), played with YouTube's own
  player. It starts by itself, muted, when you scroll to it; tap "Tap to unmute" for sound. It pauses when you scroll
  away, and the last channel is remembered. The channel list is `LIVE_TV_CHANNELS` in `src/lib/sources.ts`; BBC News,
  Sky News, Bloomberg and talkSPORT there carry a fixed stream link (`videoId`). Optional: a free `YOUTUBE_API_KEY` (in `.env` and Vercel)
  lets Pulse find every channel's current live stream by itself, so nothing breaks when a channel restarts its stream.
  Create it at https://console.cloud.google.com/apis/library/youtube.googleapis.com (Enable), then Credentials → API key.
- **Football:** the Premier League, LaLiga, Serie A, Bundesliga, Ligue 1 and Champions League. The Football tab lists
  **Live now**, **Big matches** (the world's top clubs: the next 7 days and the last 3 days' results), **Upcoming** (next
  14 days) and **Recent results** (last 7 days), by day, with the goal scorers and red cards under each result. The
  biggest matches always come first: both teams top clubs, then one, then by competition and time. Top clubs are
  `TOP_CLUBS` in `src/lib/sources.ts` plus the current top 4 of each of the five leagues.
  The **Leagues** section shows each competition's table (Champions League places and the relegation zone marked) and
  the top 5 for goals, assists and shots on target.
  **Tap any match** (here or in the strip on the overview) to open its match page inside Pulse: the score or a countdown
  to kick-off, the ground, a timeline of goals, cards and substitutions, both lineups on one pitch with both benches,
  team stats (possession, shots, corners, pass accuracy...), ESPN's match report with its key points, and before
  kick-off each team's recent form, league position and past meetings. Lineups usually appear about an hour before
  kick-off and the page picks them up by itself; during a match it updates every 30 seconds.
  Cmd-click (or long-press on a phone) a match to open ESPN's page instead.
- **Search** box at the top (press `/` to jump to it). It searches the section you're in, or every section on the
  "All" and "Athkar" tabs.
- **Filter by section** with the tabs under the search box. `j` / `k` also move between stories on the page.
- **Focus** button (or press `f`): dims everything except the part of the page you're reading.
- **Save** any story with the bookmark icon. Saved items are in the "Saved" tab and stay there after
  you close the browser (they're stored in this browser only).
- If your Mac or phone is set to **Reduce motion**, Pulse keeps everything still (no sliding, scrolling or pulsing).

## The Guardian (needs a free key)

The Guardian's free developer key (personal, non-commercial use, up to 500 calls a day) lets Pulse show its world
news and the full stories inside the reader. Without it, everything else works; The Guardian just shows
"Not loading" in the World & Politics "Sources" box.

1. Register at https://bonobo.capi.gutools.co.uk/register/developer. The key arrives by email.
2. Put it after `GUARDIAN_API_KEY=` in the `.env` file in this folder and save (see `.env.example`).
3. Stop Pulse (`Ctrl + C`) and start it again with `npm run dev`.
4. For the online copy: add `GUARDIAN_API_KEY` in Vercel → Settings → Environment Variables, then Redeploy.

To stay well inside 500 calls a day, the list of Guardian stories is downloaded at most every 10 minutes (the
Refresh button doesn't fetch it again sooner) and each article is kept for 6 hours. The `.env` file stays on your
Mac and is never shown on the page.

## Where the Athkar text comes from

The Arabic is from **Hisn al-Muslim** (حصن المسلم) by Sa'id ibn Ali ibn Wahf al-Qahtani, taken once from the book's
official site's public data (https://www.hisnmuslim.com/api/ar/) by `scripts/build-athkar.mjs` and saved in
`src/data/athkar.json`. Pulse never contacts hisnmuslim.com while it runs.

The text is kept exactly as the book gives it (nothing retyped or re-vocalised; Quranic passages untouched). The only
change is splitting the book's "أذكار الصباح والمساء" chapter into a morning list and an evening list, the way the
book's own notes say: morning-only items (إذا أصبح) and the "مائة مرة في اليوم" item are in the morning list, the
evening-only item (إذا أمسى) in the evening list, and for the six items with an evening note only the words that
note changes are swapped (أَصْبَحْنَا → أَمْسَيْنَا and so on). The script checks its own work and lists every change.
One count comes from the book's text rather than the site's number: "حَسْبِيَ اللَّهُ..." says سبع مرات (7), while
the site's data says 1.

To rebuild it (needs an internet connection): `node scripts/build-athkar.mjs`.

## Changing the sources

All news sources are listed in `src/lib/sources.ts`. Each one is a name, a link to the site, and the feed address.
Add, remove or swap a line, save, and the page picks it up.

## How the map finds places

No paid service and no AI: `src/lib/geo/places.ts` is a plain list of countries with the words that point to them
(names, what people are called like "Iranian", capitals and well-known places like "Kremlin" or "Gaza").
The headline decides; the summary is only used when the headline names no place. Stories with no clear place are
left off the map. To teach it a new word, add it to that country's line in `places.ts`.
The country shapes are in `public/maps/world-110m.json` (Natural Earth data, made once with `scripts/build-world-map.mjs`).

## Good to know

- Some publishers (FT, NYT, The Verge) have paywalls. Pulse shows their feed summary only; "Open the original" may ask
  you to sign in or subscribe.
- Reading an article inside Pulse means Pulse's server downloads that one page when you open the story (and the next
  one, ahead of time). ESPN and The Guardian stories come from their APIs instead, and IGN and PC Gamer stories from
  their feeds.
  If a site turns Pulse away or doesn't answer in time, the reader says so and offers "Try again".
- Market prices come from Yahoo Finance and may be delayed by up to 15 minutes.
- If a source is down, its name shows in red at the bottom of its card and in the "Sources" box. The rest keeps working.

## Tech

Next.js 16 + React 19 + Tailwind CSS 4, written in TypeScript. The server side (`src/app/api/*`) downloads the
feeds, so the browser never talks to the news sites directly. Main files:

- `src/components/Dashboard.tsx`: the page (tabs, search, cards, saved)
- `src/components/Reader.tsx`, `ArticleBody.tsx`, `src/lib/article.ts`, `src/lib/extract/`, `src/lib/keyPoints.ts`: the
  reader, reading an article's text (with Mozilla's Readability, the engine behind Firefox's reader view, and linkedom,
  a small HTML reader) and picking its key points
- `src/components/MatchSheet.tsx`, `src/lib/matchDetail.ts`: the match page
- `src/components/Leagues.tsx`, `src/lib/league.ts`: league tables and leaders (and the current top 4s used to spot big matches)
- `src/lib/matchOrder.ts`: the order matches are listed in (live, then big matches, then by competition and time)
- `src/components/LiveTV.tsx`: the Live TV player on the overview
- `src/components/Athkar.tsx`, `src/lib/athkar.ts`, `src/data/athkar.json`, `scripts/build-athkar.mjs`: the Athkar tab,
  its tap counter and morning / evening choice, and the book's text
- `src/components/PrayerTimes.tsx`, `src/lib/prayer.ts`, `src/lib/usePrayerTimes.ts`: London prayer times
- `src/lib/safeUrl.ts`, `src/lib/linkKinds.ts`: which links the server may download, and which kinds can't be read
  (videos, paywalls, live pages)
- `src/components/NewsMap.tsx`, `src/lib/geo/`: the world news map and the place finder
- `src/lib/news.ts`, `guardian.ts`, `scores.ts`, `markets.ts`: download and tidy each kind of data
- `src/lib/sources.ts`: the list of sources, competitions, top clubs, Live TV channels and indexes
