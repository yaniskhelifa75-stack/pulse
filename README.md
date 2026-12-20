# Pulse

Your personal news dashboard: one dark-mode page with live feeds for football, AI, banking & markets,
world news, and GTA 6 and Rainbow Six Siege, plus London prayer times and Athkar.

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
| Football | News; live scores and fixtures for the Premier League, LaLiga, Serie A, Bundesliga, Ligue 1 and Champions League (last 7 days and next 14), biggest matches first, with a page for every match; a **Transfers** tracker; league tables and top scorers, assists and shots on target | BBC Sport, Sky Sports, ESPN and Fabrizio Romano (his Telegram channel) news; scores, match details, tables and leaders from ESPN's free public data (the same data the claudinho tool uses); Transfers: see below |
| AI | What the community built first ("I built..." posts, Show HN, dev.to write-ups, Product Hunt launches, new open models trending on Hugging Face), then new MCP / Claude Code repos, Claude Code releases, new skills and tools, Simon Willison, Latent Space's AI News; then 5 AI industry stories | Bluesky search, Hacker News (Algolia's API), dev.to and Product Hunt feeds, Hugging Face's API, GitHub's REST API, simonwillison.net and latent.space feeds; industry news from The Verge AI, TechCrunch AI, Hugging Face blog, Hacker News |
| Banking & Markets | Deals, M&A, banks and stocks, plus a FTSE 100 / S&P 500 / Nasdaq ticker, **From people you trust** and **Trending on Bluesky** | FT Mergers & Acquisitions, NYT DealBook, CNBC Finance, Investing and Earnings; ticker from Yahoo Finance; Net Interest, Matt Levine (his Bluesky posts), FT Alphaville; Bluesky's "Trending Finance" feed |
| World & Politics | Top world news, **From people you trust**, **Trending on Bluesky** and trending topics | BBC World, The Guardian (World section, through its official API: needs a free key, see below), Al Jazeera; Reuters (its Bluesky posts), The Economist, Bellingcat; Bluesky's "News" feed and its own trending topics |
| Gaming | GTA 6 and Rainbow Six Siege only: the community first (players' Bluesky posts and fan sites' finds), then official updates, then the big sites; new releases with a GTA 6 countdown | Rockstar Intel, GTA BOOM, Dexerto (GTA and Siege pages), TheGamer's Siege page, Siege on Steam, and IGN / Eurogamer / PC Gamer stories that name either game; Bluesky search; new releases from RAWG (free `RAWG_API_KEY`) |
| Athkar (أذكار) | Morning and evening athkar with a tap counter, and duas for everyday moments, in Arabic | Hisn al-Muslim (حصن المسلم) by Sa'id ibn Ali ibn Wahf al-Qahtani, from the book's official site (hisnmuslim.com), stored inside Pulse |

Features:

- **Tasbih counter** on the Athkar tab: press the big round button each time you say the phrase, or
  hold your finger on it and it counts by itself, at a quick pace set for each phrase (`pace` in `src/lib/tasbih.ts`).
  Pick the phrase and a target (33, 99, 100 or no limit); each phrase keeps its own count, saved in this browser.
  Every count goes back to 0 at Fajr each day (London time, from the prayer timetable).
- **London weather** under the date: the temperature, what it's like, feels-like, today's high and low, and one
  line on what's coming ("Rain likely from 15:00 (70%)"; from 8pm, tomorrow), with the weather drawn behind the whole
  top of the page (drifting clouds, falling rain or snow, sun, stars, fog, storm flashes; still under Reduce motion). From Open-Meteo
  (free, no key, credited on the page), kept for 15 minutes.
- **Prayer times for London** beside the date (and in each section's side panel): today's times with the next prayer
  highlighted and a countdown. They follow the London Unified Prayer Timetable from East London Mosque, saved for the
  whole year in `src/data/prayer-times.json` (its server doesn't answer Vercel, so the live site never asks it). Once a
  year, when the next year's timetable is out (usually December), run `node scripts/build-prayer-times.mjs` (it needs
  the free `LONDON_PRAYER_TIMES_KEY` in `.env`, https://www.londonprayertimes.com/api/) and push. For a day the file
  doesn't have, Pulse asks the timetable live if it can, or else shows free calculated times (Aladhan, Moonsighting
  Committee method, Standard Asr), a few minutes different, and says so under the times.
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
- **Football news** on the Football tab (after Live now and Big matches, before the long lists): BBC Sport, Sky
  Sports, ESPN and Fabrizio Romano mixed with the last two weeks' transfer news (two headlines, then a transfer story), or
  just the news, or just the **Transfers** tracker.
  The overview's Football block mixes in this week's transfers too (HERE WE GO first). See "Trusted sources" below.
  Tapping one of Fabrizio Romano's posts opens X's own embedded copy of it in the reader (X's official embed, "do not
  track" on), so his videos play inside Pulse; long posts also show Pulse's full text under it.
- **Works offline and opens instantly:** `public/sw.js` (only in the live app) keeps the app on the phone, the last
  data is kept too (`src/lib/snapshot.ts`), and slow answers are kept in the server cache (`src/lib/serverCache.ts`).
  Add Pulse to the Home Screen (Safari's Share button → Add to Home Screen) to use it like an app.
- **Search** box at the top (press `/` to jump to it). It searches the section you're in, or every section on the
  "All" and "Athkar" tabs.
- **Filter by section** with the tabs under the search box. `j` / `k` also move between stories on the page.
- **Focus** button (or press `f`): dims everything except the part of the page you're reading.
- **Alarms** (the bell next to Focus, or "Alerts" on the prayer times panel): prayer alerts and your own alarms, sent
  to your phone as notifications. See "Alarms" below.
- **Save** any story with the bookmark icon. Saved items are in the "Saved" tab and stay there after
  you close the browser (they're stored in this browser only).
- If your Mac or phone is set to **Reduce motion**, Pulse keeps everything still (no sliding, scrolling or pulsing).

## Alarms (prayer alerts and your own alarms)

Tap the **bell** in the header (next to Focus), or **Alerts** on the prayer times panel.

- **Prayer alerts:** switch on the prayers you want (Fajr, Dhuhr, Asr, Maghrib, Isha) and pick when they ring: on time,
  or 5, 10, 15 or 30 minutes before. They follow the London Unified times every day, so they move with the timetable
  and with the clocks changing. On time it says "Fajr · 05:42 / Time for Fajr"; with a lead, "Fajr in 10 min / Fajr is
  at 05:42". Tapping one opens Pulse on the Athkar tab.
- **My alarms:** **Add alarm**, pick a time, a name if you like (up to 40 letters), and the days (M T W T F S S). No
  days picked means it rings **once**, then switches itself off. Each alarm has an on/off switch and a delete button.
  Up to 20.
- **Send a test** (once alarms are on) sends "Test alarm" to your phone straight away.

**What to know (it's said in the app too):** an alarm is a phone notification. Your iPhone plays its normal
notification sound **once** and shows it on the lock screen; it doesn't keep ringing like the Clock app. Silent mode or
a Focus can mute it. It only works with Pulse **added to the Home Screen** (iOS 16.4 or later) and the phone online.

**Turning it on, on the iPhone:** open the live Pulse in Safari → Share → **Add to Home Screen**. Open Pulse from the new
icon, tap the bell, **Turn on alarms**, then **Allow**. The card at the top then says "On for this iPhone".

**Setting up the server (once):** a web page can't wake a locked phone by itself, so the server does it at the right
minute. It needs these, all free:

1. **The VAPID key pair** (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`): the key pair that signs Pulse's notifications.
   Already made and in `.env`; it also has to be added to Vercel (Settings → Environment Variables).
2. **Upstash Redis**, which keeps your alarm settings and your phone's notification address:
   https://vercel.com/marketplace/upstash → add it to the Pulse project. It fills in its own environment variables
   (`UPSTASH_REDIS_REST_URL` / `_TOKEN`, or `KV_REST_API_URL` / `_TOKEN`: Pulse accepts either).
3. **Upstash QStash**, the timer that calls Pulse at the minute an alarm is due (free: 1,000 messages a day; Pulse uses
   about 10 to 20): https://vercel.com/marketplace/upstash/upstash-qstash → add it to the Pulse project. It fills in
   `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY`.
4. Redeploy. Until all of these are there, the alarms page says "Alarms need setting up on the server" and nothing can
   be saved (on your Mac it always says that: the alarms only run on the live site).

**How it works:** Pulse keeps one timer message waiting at QStash for the next alarm due. When QStash calls
`/api/alarms/fire` at that minute, Pulse sends the notification(s) with Web Push and sets the timer for the next one.
Changing your settings replaces the timer, so nothing rings twice; a timer more than 15 minutes late doesn't ring. As
safety nets, QStash also calls `/api/alarms/rearm` every day at 03:00 London time, and opening the alarms in Pulse puts
the timer back if it went missing. `/api/alarms/fire` and `/rearm` aren't behind the password (QStash has no cookie);
they only accept calls carrying QStash's signature. Everything else stays behind the password. The code is in
`src/lib/alarms/`, the page in `src/components/Alarms.tsx`, and the notifications are shown by `public/sw.js`.

### Ringing like the Clock app (the "Pulse Alarms" Shortcut)

A web app can only send notifications. To make the alarms **ring like Apple's alarm** (loud, snooze, through Silent
mode), a Shortcut on the iPhone copies them into the **Clock** app as real alarms, named "Pulse Fajr", "Pulse Gym", etc.

- It reads `/api/alarms/clock?key=…`: plain text, one line per alarm due in the next 24 hours ("Pulse Fajr 05:17").
  It isn't behind the password (a Shortcut can't sign in); the private key `PULSE_CLOCK_KEY` (in `.env` and Vercel) is
  in the link instead, which Pulse shows only inside the alarms page (**Copy Shortcut link**). The link reveals alarm
  times only. To cut off an old link, change `PULSE_CLOCK_KEY` in Vercel and redeploy, then copy the new link.
- The Shortcut (built once on the iPhone; the steps are in the alarms page under "How to set it up"):
  **Find Alarms** (Label begins with "Pulse") → **Delete Alarms** → **Get Contents of URL** (the link) → **Split Text**
  (New Lines) → **Repeat with Each** → **Add Alarm** (time and name: Repeat Item). It needs Settings → Apps →
  Shortcuts → Advanced → **Allow Deleting Without Confirmation**, and an automation (Time of Day, 00:05, Daily, Run
  Immediately) so it runs every night.
- **Send to Clock** in the alarms page runs it at once (`shortcuts://run-shortcut?name=Pulse%20Alarms`): use it after
  changing your alarms.
- Your own alarms' names lose any digits in Clock (so only the alarm's time is read as a time). The notifications keep
  working alongside.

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

## Trusted sources (Transfers, AI builders, people you trust)

Picked by Yanis from Scout's research. All are in `src/lib/sources.ts` (`TRANSFER_SOURCES`, `TRANSFER_EXTRAS`,
`TRUSTED_SECTIONS`, `BUILDER_SOURCES`), each with a one-line "why trust them" note (and a neutral note on its point of
view where that matters), shown under each block in **Why these sources?**.

**Transfers** (Football tab): Fabrizio Romano's official Telegram channel (it repeats his X posts; reposts, replies and
sponsored posts are left out), David Ornstein (his Bluesky posts and his stories on The Athletic), The Guardian's
transfer window coverage (through its API) and BBC Sport's gossip column (always marked Rumour). Each story gets a
**deal stage** from Fabrizio's own wording: Interest, Talks, Bid, Advanced, Agreement, **HERE WE GO** (gold), Final
steps (medical, contract signed), Official, or Off (which beats everything). The matcher is `src/lib/stages.ts`; it
only counts words like "talks" or "offer" when the post is about a deal, and ignores "no negotiations" or "hope to
get the deal done". Chips filter by stage, a list picks a club (clubs come from ESPN's tables plus short forms like
Man Utd, Spurs, Barça, PSG, BVB). Below: Fabrizio's Here We Go Podcast (plays inside Pulse) and the most-liked
posts on Bluesky's "Premier League Football" feed.

**AI tab:** new GitHub repos tagged `mcp`, `mcp-server` or `claude-code` (last 14 days, 20+ stars), Claude Code's
release notes, the newest additions to the awesome-claude-code list, Show HN projects about AI tools (last 7 days,
10+ points), Simon Willison's notes on Claude Code, MCP and skills, and Latent Space's daily AI News. Tapping a repo
shows "In brief" from its README. Then five AI industry stories.

**Banking & Markets and World & Politics:** "From people you trust" (Net Interest, Matt Levine, FT Alphaville; Reuters,
The Economist, Bellingcat) and "Trending on Bluesky". Reuters', The Economist's and Bellingcat's stories also go on
the world map.

Rules Pulse follows for these:
- **robots.txt is respected.** GitHub is read only through its REST API and YouTube only through its Data API (their
  sites ask apps not to read the `.atom` and `videos.xml` feeds). Every feed above was checked against its site's
  robots.txt, and the reader now checks a site's robots.txt before downloading any page (`src/lib/robots.ts`).
- **No Reddit** (it blocks apps it hasn't approved).
- **Paywalls are respected.** The Athletic, FT, The Economist and Bloomberg are never downloaded: the reader shows the
  summary or the post and a "for subscribers" note. Reuters doesn't let apps read its site, so Pulse shows its own
  Bluesky posts, with a note.
- **Each source is kept on Pulse's server** (`src/lib/social/ttl.ts`): Telegram 5 minutes, Bluesky 6–10, RSS 12,
  The Guardian 15, Hacker News 30, GitHub 60 (READMEs 6 hours). If one doesn't answer, the last copy is
  shown. The Refresh button doesn't make them ask sooner.
- Keys: `YOUTUBE_API_KEY` (Fabrizio's videos; 1 of 10,000 free daily units per call, never the 100-unit search) and
  `GUARDIAN_API_KEY` (shared with World & Politics: at most about 240 of its 500 daily calls). An optional
  `GITHUB_TOKEN` only raises GitHub's limit of 60 calls an hour; it isn't needed. All go in `.env` (see `.env.example`).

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

## The Quran surahs (Al-Baqarah and Al Imran)

The Athkar tab has a **Quran** section with **Surat al-Baqarah** (286 verses) and **Surat Al Imran** (200 verses). Tap
one to read it **like a book**, in the Mushaf (Uthmani) script and the Amiri Quran font, with each verse numbered:

- **Pages:** the surah is laid out in pages that exactly fit the screen at the chosen size (about 57 pages for
  Al-Baqarah on an iPhone). Turn them like an Arabic book: swipe (the next page comes in from the left), tap the left
  edge (forward) or the right edge (back), use **Next / Back** at the bottom, or the arrow keys on a computer. Like a
  printed Mushaf, a verse can carry on to the next page. The page number is at the bottom of each page.
- After laying out, Pulse checks that every page really fits (and lays them out again once the Quran font has loaded),
  so no line is ever cut off.
- Pulse remembers the exact place you reached in each surah and opens there next time; **A− / A+** change the text size
  and keep you on the same place.
- The text is loaded on its own (about 35 KB) when the Athkar tab first shows and kept by the offline helper, so the
  surahs open with no internet afterwards.

The text is the **Tanzil Project's** Uthmani text (https://tanzil.net, CC BY 3.0, verbatim; credited under the
surahs), taken once through the free alquran.cloud API by `scripts/build-quran.mjs` and saved in `src/data/quran.json`.
Before saving, the script checks the verse counts and compares every verse with a second, independent text (Quran.com's
Uthmani text) letter by letter on the consonants; it stops if anything differs. The only change is the Basmala, which
the API puts at the start of verse 1: it's shown once above the surah instead. Pulse never contacts a Quran website
while it runs. To rebuild: `node scripts/build-quran.mjs`.

**Duas for rizq (provision)** come first in the Duas list (`src/lib/rizq.ts`), each with where it's from: Musa's dua
(Al-Qasas 28:24) and "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً..." (Al-Baqarah 2:201), copied from the Quran's text, and three
from Hisn al-Muslim already in Pulse ("اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْماً نافِعاً، وَرِزْقاً طَيِّباً..." after Fajr,
"اللَّهُمَّ اكْفِنِي بِحَلاَلِكَ عَنْ حَرَامِكَ..." and the dua against worry and debt). In "اكْفِنِي بِحَلاَلِكَ", the site's
data had "بِفَضْلِكِ" (a kasra on the kaf); it now reads "بِفَضْلِكَ", as in at-Tirmidhi 3563 (`TEXT_FIXES` in
`scripts/build-athkar.mjs`).

The tasbih counter also has **حَسْبِيَ اللَّهُ وَنِعْمَ الْوَكِيلُ**, Musa's dua **رَبِّ إِنِّي لِمَا أَنزَلْتَ إِلَيَّ
مِنْ خَيْرٍ فَقِيرٌ** (Al-Qasas 28:24) and Yunus's dua **لَا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ
الظَّالِمِينَ** (Al-Anbiya 21:87), the two duas copied word for word from the Quran's text.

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

- Some publishers (FT, NYT and The Athletic, The Economist, Bloomberg, The Verge) have paywalls. Pulse shows their
  feed summary (or the post about it) only; "Open the original" may ask you to sign in or subscribe.
- Reading an article inside Pulse means Pulse's server downloads that one page when you open the story (and the next
  one, ahead of time), only if that site's robots.txt allows it. ESPN, The Guardian and GitHub come from their APIs
  instead, and IGN, PC Gamer, Simon Willison, Net Interest and Bellingcat stories from their feeds.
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
- `src/components/Quran.tsx`, `src/data/quran.json`, `scripts/build-quran.mjs`: the Quran surahs in the Athkar tab
- `src/components/Athkar.tsx`, `src/lib/athkar.ts`, `src/data/athkar.json`, `scripts/build-athkar.mjs`: the Athkar tab,
  its tap counter and morning / evening choice, and the book's text
- `src/components/PrayerTimes.tsx`, `src/lib/prayer.ts`, `src/lib/usePrayerTimes.ts`: London prayer times
- `src/components/Alarms.tsx`, `src/lib/useAlarms.ts`, `src/lib/pushDevice.ts`, `src/lib/alarms/` (`schedule.ts` when
  each alarm is due, `engine.ts` the timer chain, `store.ts` Upstash Redis, `qstash.ts` the timer and its signature
  check, `push.ts` Web Push, `validate.ts`), `src/app/api/alarms/`: the alarms
- `src/components/Weather.tsx`, `src/lib/weather.ts`, `src/lib/weatherCodes.ts`, `/api/weather`: London weather
- `src/lib/safeUrl.ts`, `src/lib/linkKinds.ts`, `src/lib/robots.ts`: which links the server may download, which
  kinds can't be read (videos, paywalls, live pages, social posts) and what each site's robots.txt allows
- `src/lib/social/`: the trusted sources (Telegram, Bluesky, GitHub, feeds), how long each is kept (`ttl.ts`)
  and the Transfers, AI builders and "people you trust" lists; `src/lib/stages.ts`: deal stages and clubs;
  `src/components/FootballNews.tsx` (headlines and transfers mixed), `Gaming.tsx` and `src/lib/games.ts` (the Gaming
  tab, `/api/games`), `Transfers.tsx`, `Builders.tsx`, `Trusted.tsx`,
  `Social.tsx`: their blocks
- `src/components/NewsMap.tsx`, `src/lib/geo/`: the world news map and the place finder
- `src/lib/news.ts`, `guardian.ts`, `scores.ts`, `markets.ts`: download and tidy each kind of data
- `src/lib/sources.ts`: the list of sources, competitions, top clubs, Live TV channels and indexes
