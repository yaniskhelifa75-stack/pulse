# Changelog

## 2026-12-22: A wrong vowel put right in the athkar

- The prayer on the Prophet in the morning and evening athkar (Hisn al-Muslim, item 98) now reads نَبِيِّنَا. The book's site
  has a slip there (نَبَيِّنَا). It is listed in `TEXT_FIXES` in `scripts/build-athkar.mjs`, so a rebuild keeps it.

## 2026-12-20: Hold the tasbih button to keep counting

- **Hold instead of tapping.** Keep a finger on the tasbih button and it counts by itself until you lift it, at a
  quick pace: every half second for سبحان الله, up to 2.3 seconds for Yunus's dua (`pace` in
  `src/lib/tasbih.ts`, easy to change), while the gold ring fills in one smooth sweep. A tap still counts one.
- Checked in Chrome at phone size with touch: taps, holding, a finger that drifts while holding, a scroll that starts on
  the button (counts nothing), mouse and keyboard. Not yet checked on an iPhone.

## 2026-12-15: The 2027 prayer timetable, and an iPhone prayer-times widget

- **2027 is in.** London Unified published 2027, so `src/data/prayer-times.json` now covers 2026 and 2027 (730 days),
  built by `node scripts/build-prayer-times.mjs 2027`. Without it, Pulse would have fallen back to calculated times
  from 1 January.
- **An iPhone widget** (`ios/`): a small Pulse Prayer app whose widget shows the next prayer, its time and a live
  countdown, from that same file. Small and medium Home Screen sizes, three Lock Screen styles, light and dark. See
  `ios/README.md` for the Xcode setup. Checked on the Mac without Xcode: 22 timetable checks (after Isha, before Fajr,
  the new year, both clock changes, a missing year, a phone on New York time) and every face rendered
  (`ios/widget-previews.png`); the iOS build itself needs Xcode.
- **A Claude app widget too** (`claude-widget/`): the same next prayer and live countdown, in Pulse's colours, as a
  widget of the Claude app on the iPhone (iOS 26.4+), with no Xcode. It carries the timetable from 14 Dec 2026 to
  31 Dec 2027, packed into the code. Published as the private Claude artifact "Prayer Times".

## 2026-11-13: The surahs as a book you page through, and duas for rizq

- **Pages like a book.** Al-Baqarah and Al Imran are now laid out in pages that fit the screen exactly (about 57 and 33
  pages on an iPhone), turned like an Arabic book: swipe (the next page comes from the left), tap the left or right
  edge, Next / Back, or the arrow keys. Verses carry on across pages like a printed Mushaf; page numbers at the bottom.
  Every page is checked to fit after laying out (and laid out again once the Quran font has loaded), and the place you
  reached is kept exactly, also when the text size changes (`src/components/Quran.tsx`).
- **Duas for rizq** (أدعية الرزق), first in the Duas list: Musa's dua (28:24), Al-Baqarah 2:201, and three from Hisn
  al-Muslim (علماً نافعاً ورزقاً طيباً after Fajr, اكفني بحلالك عن حرامك, and the dua against worry and debt), each with its
  source (`src/lib/rizq.ts`).
- **A wrong vowel put right:** "وَأَغْنِنِي بِفَضْلِكِ" (kasra) in "اللَّهُمَّ اكْفِنِي بِحَلاَلِكَ" now reads "بِفَضْلِكَ", as in
  at-Tirmidhi 3563 (checked); also in the debt chapter. Recorded in `scripts/build-athkar.mjs` (TEXT_FIXES).
- Checked in Chrome at phone and computer sizes: no page cut off (0 of 57, 33 and 27), every word and verse number on
  the pages (6,606 words and 286 verses; 3,697 and 200), swipe, buttons, edge taps and arrow keys turn the right way,
  bigger then smaller text comes back to the same page, reopening lands on the same page, offline works, no sideways
  scroll.

## 2026-11-12: Al-Baqarah and Al Imran in Athkar, and three more dhikr

- **A Quran section in the Athkar tab** (between the morning/evening athkar and the duas): **Surat al-Baqarah** (286
  verses) and **Surat Al Imran** (200 verses), read in a panel in the Mushaf script and the Amiri Quran font, every verse
  numbered. Pulse remembers the verse you reached in each surah and opens there next time; A− / A+ change the size.
  Works offline once loaded (`src/components/Quran.tsx`, `src/data/quran.json`).
- **The text is checked:** the Tanzil Project's Uthmani text, compared verse by verse with Quran.com's independent text
  before it was saved (all 486 verses match); the Basmala is shown once above each surah (`scripts/build-quran.mjs`).
- **Tasbih:** three more phrases: حَسْبِيَ اللَّهُ وَنِعْمَ الْوَكِيلُ, Musa's dua (Al-Qasas 28:24) and Yunus's dua
  (Al-Anbiya 21:87), the two duas copied word for word from the Quran. Long phrases get a smaller size inside the
  circle. (الله أكبر and أستغفر الله were already there.)
- Checked in Chrome at phone and computer sizes: both surahs open with every verse, the place is kept exactly (verse 255
  stays 255 after closing, reopening and resizing), the Quran font loads, nothing scrolls sideways, and with no
  internet Al Imran still opens with all 200 verses.

## 2026-11-10: Alarms that ring like the Clock app

- **Real ringing through Apple's Clock app.** Notifications only sound once, so a "Pulse Alarms" Shortcut on the iPhone
  now copies the next 24 hours of alarms (prayer alerts and your own) into the Clock app as real alarms: loud, with
  snooze, through Silent mode. It runs every night (an automation at 00:05) and whenever you tap **Send to Clock** in
  the alarms page.
- New private alarm list for the Shortcut, `/api/alarms/clock?key=…` (one line per alarm, "Pulse Fajr 05:17"), protected
  by its own key `PULSE_CLOCK_KEY` instead of the password, since a Shortcut can't sign in (`src/app/api/alarms/clock/`,
  `src/proxy.ts`). The alarms page shows the link (**Copy Shortcut link**) and the setup steps.
- Checked: without the key, or with a wrong one, the list answers 401 even with the password lock on; with the right
  key it answers. The new card at phone and computer sizes, no sideways scroll.

## 2026-11-10: Pulse updates itself on the phone

- **New versions now reach the phone by themselves.** The offline helper opens Pulse from the copy kept on the phone,
  and the "Pulse was updated" note could be missed, so the phone kept showing an old version (the alarm bell didn't
  appear after it went live). Now, when Pulse opens, and when you come back to it after 5 minutes away, it asks
  `/api/version` which version is live; if that's newer, it switches to it at once, fetched fresh from the server.
  It tries once per new version, so it can't loop; coming back sooner just shows the note (`src/components/AppShell.tsx`,
  `public/sw.js`, `next.config.ts`).
- Checked on the Mac with two builds: the phone-kept page was the old one, Pulse switched to the new one once, the
  address was tidied, and no note or second reload followed.

## 2026-11-10: Alarms (prayer alerts and your own alarms)

- **A bell in the header** (next to Focus) and an **Alerts** button on the prayer times panel open the new alarms page.
- **Prayer alerts:** pick any of the five prayers and when they ring (on time, or 5, 10, 15 or 30 minutes before).
  They follow the London Unified times each day, through the clock changes. For days the saved timetable doesn't have
  yet (from 1 January 2027 until next year's file is built), Pulse uses the same backups as the panel.
- **Your own alarms:** a time, a name and the days they repeat; no days means once (it switches itself off after
  ringing). Up to 20, each with an on/off switch and delete.
- **They arrive as phone notifications, even with Pulse closed and the phone locked.** The server sends them at the
  right minute: Upstash QStash calls Pulse back for the next alarm due, Pulse sends a Web Push notification and sets the
  next timer. A daily check at 03:00 and opening the alarms page both put the timer back if it ever goes missing.
  Changing settings can't make an alarm ring twice. Code: `src/lib/alarms/`, `src/components/Alarms.tsx`, `public/sw.js`.
- **Honest limits, also shown in the app:** it plays the iPhone's normal notification sound **once** (it doesn't keep
  ringing like the Clock app), Silent mode or a Focus can mute it, and it needs Pulse on the Home Screen (iOS 16.4+).
- Works offline for looking: the alarms page shows the last saved copy with no internet; changes need the internet.
- Checked: the timing rules (next Fajr tonight or tomorrow, "10 min before", weekdays only, a once-only alarm already
  past, both clock changes, a day missing from the timetable) all pass; the page at phone and computer sizes in Chrome
  (opening from both places, adding, switching off and deleting alarms, offline, Reduce motion, no sideways scroll);
  the QStash-only routes refuse anything without QStash's signature, and the rest stay behind the password.
- **What you need to do (about 2 minutes, once):**
  1. In Vercel, add **Upstash Redis** (https://vercel.com/marketplace/upstash) and **Upstash QStash**
     (https://vercel.com/marketplace/upstash/upstash-qstash) to the Pulse project. Both are free and fill in their own
     settings. The two VAPID keys also go into Vercel's Environment Variables (they're already in `.env`).
  2. On your iPhone: open Pulse in Safari → Share → **Add to Home Screen**, open it from the new icon, tap the bell,
     **Turn on alarms** → **Allow**, then **Send a test**.

## 2026-10-30: Faster, fresher news and a calmer page

- **The news is always today's.** After Pulse sat closed for a while, the server could hand back its kept copy from
  days ago (it gave news from 27 October on 30 October), shown as "Updated just now". A kept copy more than 3 times its
  normal age is now never shown: Pulse waits for a fresh one (`src/lib/serverCache.ts`).
- **One slow website can't hold up the news.** Rockstar Intel now takes about 15 s to answer, and every news load
  waited for it. Each source now gets 4 s; a slower one shows its last good copy (the source's hover note says so)
  while its download finishes in the background for next time (`src/lib/news.ts`). Rockstar Intel's feed address is
  its real one now, skipping two slow redirects (`src/lib/sources.ts`). Opening Pulse with nothing kept: news on
  screen in 4.5 s instead of 11.5 s. The Refresh button: 3.4 s instead of 10.4 s.
- **Refresh really refreshes on the phone app.** The offline helper used to give up after 8 s and quietly show the old
  copy; for the Refresh button it now waits for the new one (`public/sw.js`).
- **Less work while you read.** The logo's heartbeat now beats only while Pulse is fetching, picture placeholders stop
  shimmering after 15 s, and the map's "new" rings pause when the map is scrolled away. Idle work on the page halved
  (0.74 s to 0.35 s of processing every 10 s on the Mac).
- **Local dev server fixed:** an out-of-date build cache made the page fail with a font error; it was moved aside and
  rebuilt. Backups of every changed file: `~/Projects/Pulse-backups/2026-10-30-news-lag-fix/`.
- Still empty: Gaming's "New releases" needs the free `RAWG_API_KEY` in `.env`.

## 2026-10-27: Works offline, opens instantly

- **Works with no internet.** An offline helper (`public/sw.js`, a service worker) keeps the app on the phone: its
  files are served from the phone, the page opens from the phone and refreshes in the background, and data falls back
  to the last copy when there's no connection. Athkar, duas and the tasbih are part of the app, so they always work;
  prayer times come from the year's London Unified timetable that's now part of the app too (`src/lib/prayerTable.ts`),
  so they're right every day, offline. The news shows the last copy with "offline, showing the last copy".
- **Opens instantly.** The last news, scores, markets, weather and each tab's blocks are kept on the phone
  (`src/lib/snapshot.ts`) and shown straight away, then swapped for fresh ones in the background. Tested: news cards
  on screen in about 0.2 s when reopening (they used to wait for the server), and Pulse opens in about 0.1 s offline.
- **Faster server after a quiet spell.** All the news, Transfers, AI, Gaming and the trusted-sources blocks are kept in
  Next.js's server cache (`src/lib/serverCache.ts`), which on Vercel survives a server going to sleep: the news came
  back in 0.08 s after a restart instead of 6.5 s. The Refresh button still gets a brand-new copy.
- **Home-screen app:** a manifest and icons, so "Add to Home Screen" gives Pulse its own window and icon. When a new
  version is found in the background, a small note offers **Reload**; otherwise it shows the next time Pulse opens.
- If the session ends, Pulse goes back to the password page instead of showing empty boxes.

## 2026-10-26: Pulse reloads itself after an update

- When an update goes live while Pulse is open, the phone can keep the old page, which then asks for script files
  that no longer exist and crashes. Pulse now notices (a small script at the top of the page, before the app starts,
  plus the safety nets) and **reloads itself once** to pick up the new version. If it already did so in the last
  minute it doesn't again, so it can't loop; the usual "couldn't load" note or "Pulse was updated · Reload" shows
  instead. Tested in Safari's and Chrome's engines by removing script files mid-visit.

## 2026-10-26: Safety nets, so one broken part can't take Pulse down

- Each part of the page (weather, prayer times, the map, Live TV, Athkar, markets, scores, each tab's news, Gaming,
  AI, the reader and match pages...) now has its own safety net: if it crashes, only that part shows "couldn't load
  just now" with **Try again**, and the rest keeps working. Before, one crash showed a bare "Application error" page.
- The error itself (which part, the message, where in the code, and the browser) goes to `/api/client-error`, which
  writes it to the server log (Vercel's runtime logs), so a crash on the phone can be found and fixed. Anything that
  still escapes shows "Pulse hit a problem" with the message and **Reload Pulse**.

## 2026-10-26: Prayer times fixed on the live site

- **The live site showed calculated prayer times, a few minutes off,** because the London Unified Prayer Timetable's
  server doesn't answer Vercel's data centres (it worked on the Mac, so it looked right there). The whole 2026
  timetable is now saved in `src/data/prayer-times.json` and read from there, so the live site shows East London
  Mosque's exact times (today Fajr 05:05, Dhuhr 11:50, Asr 14:15, Maghrib 16:48, Isha 18:15) without asking anyone.
- `scripts/build-prayer-times.mjs` saves whole years from the timetable (needs `LONDON_PRAYER_TIMES_KEY` in `.env`).
  2027 isn't published yet: run it in December and push. Until then, a day the file doesn't have is asked live, or
  shown as calculated times with a note under them.

## 2026-10-26: Football news mixed, Fabrizio Romano as a news source, tasbih back to 0 at Fajr

- **Fabrizio Romano is a football news source** like BBC Sport, Sky Sports and ESPN: all his posts (match news,
  quotes, stats, transfers) from his official Telegram channel, which repeats what he posts on X and Instagram. Bare
  "starting XI" posts are left out (each match's page has the line-ups). His
  posts show as post cards, with the deal stage when they're about a transfer, and **with their photo or video
  still** (it comes from the preview of the X post the channel links to): a thumbnail on the card, the whole picture
  in the reader. **His videos play inside Pulse:** opening one of his posts shows X's own embedded copy of it
  (platform.twitter.com, X's official embed, with "do not track" on), where the video plays; posts longer than X
  shows get Pulse's full text under it, and if X doesn't load within 10 seconds the reader shows Pulse's own picture
  and text instead. The Transfers tracker now reads about five days of his posts instead of three, so a busy match
  weekend doesn't push his transfer posts out. The overview's Football block takes
  the newest story from each source first, so his posts don't fill it.
- **Fabrizio's YouTube videos are gone** from the football page (the podcast and Trending on Bluesky stay), and
  Pulse no longer asks YouTube for them.
- **Football news** replaces the Transfers block on the Football tab, straight after Live now and Big matches:
  **Everything** (the default) mixes BBC Sport, Sky Sports and ESPN headlines with the last two weeks' transfer
  stories (two headlines, then a transfer story, each newest first), with the top headline as a big card; **News** shows only the headlines; **Transfers** is the tracker as before (deal
  stages and clubs). A story in both (BBC's gossip column) shows once, with its deal stage. Fabrizio's videos and
  podcast and Trending on Bluesky stay under it. The headlines are no longer at the very bottom of the tab.
- **Overview:** the separate "Latest transfer news" strip is gone; the Football block now takes turns between
  headlines and this week's transfer stories (HERE WE GO first).
- **Tasbih:** every count goes back to 0 at Fajr each day (London time, from the prayer timetable; the last Fajr time
  is remembered for when the timetable hasn't loaded yet). "Today" is now "Since Fajr", and the counters say when the
  next reset is. Counts from before this change are kept if they're from today.
- **The tasbih counter is only on the Athkar tab now:** the small one above the date and the one next to the Athkar
  card on the overview are gone. The overview's row is just **Athkar** (morning or evening, with Start / Continue).
- **London weather under the date** on the overview: the temperature, what it's like (Cloudy, Light rain...),
  feels-like, today's high and low, and one line on what's coming: "Rain likely from 15:00 (70%)", "Drying up around
  13:00", "Dry for the rest of the day", or from 8pm tomorrow's forecast. From Open-Meteo (free for personal use, no
  key, credited on the page), kept on the server for 15 minutes; if it can't load, the line is simply left out.
- **Gaming is now GTA 6 and Rainbow Six Siege only**, plus new releases:
  - **GTA 6:** what fans are spotting and the rumours from Rockstar Intel, GTA BOOM and Dexerto's GTA page, plus IGN,
    Eurogamer and PC Gamer stories that name GTA 6 (GTA Online and older GTAs are left out), and a countdown to its
    release date once RAWG has one.
  - **Rainbow Six Siege:** patch notes and events from Siege's Steam news, Dexerto's and TheGamer's Siege pages, and the
    big sites' Siege stories. Each game keeps its own two weeks of stories (or its newest, up to 90 days old, when
    it's quiet), so Siege isn't pushed out by GTA 6.
  - **What people are posting:** the most-liked English Bluesky posts of the last three days that are about each game
    (named near the start, no "I'm live" stream posts, one per person). Reddit would be the obvious place but doesn't
    let apps read it without approval.
  - **New releases** (RAWG, needs the free `RAWG_API_KEY`): out in the last three weeks and coming in the next three
    months, most anticipated first, each opening its RAWG page. Until the key is added it says so.
  - The overview's Gaming block takes turns between the two games. New route `/api/games`, behind the password lock.
- **Gaming: the community comes first.** Each game opens with **From the community**: what players post on Bluesky
  this week (a few searches each, like "GTA 6", "GTA6", "GTA VI" or "Rainbow Six Siege", "Siege X", most-liked, one
  per person) taking turns with the fan sites' finds (GTA BOOM, Rockstar Intel, Dexerto), with a fan story from the
  last two weeks as the big card. Then **Official** (Ubisoft's own Siege patch notes and events; Rockstar has no public
  feed and its Bluesky account is empty) and **From the big sites** (IGN, Eurogamer, PC Gamer, TheGamer).
- **The weather is drawn behind the whole top of the main page** (greeting, date, weather and prayer times): clouds
  drift across when it's cloudy, rain or drizzle falls when it rains, the sun glows on clear days, stars twinkle at
  night, snow falls, fog hangs, and a storm flashes now and then. It fades out at the edges, and the weather line sits
  on a frosted card so it stays easy to read. Only transform and opacity move; with Reduce motion it all stands
  still.
- **AI: what the community built comes first.** New blocks at the top of the AI tab:
  - **Built by the community:** people's own "I built / we shipped..." posts on Bluesky this week (searches like
    "built with Claude" and "I built MCP", most-liked, one per person, not jokes quoting the phrase), Show HN projects
    (moved up here) and dev.to write-ups tagged claude or mcp, taking turns.
  - **Launched on Product Hunt:** new AI products from their makers, with their one-line pitch.
  - **New open models:** models first published in the last 30 days that are trending on Hugging Face (DeepSeek,
    FLUX, MiniMax...), with what they do, who made them, likes and downloads. Adult and face-swap uploads are left out.
  - GitHub, Claude Code releases, skills, Simon Willison and Trending in AI follow, then the industry news. Lobsters
    and Reddit were left out (their rules ask apps not to read them).

## 2026-10-26: Trusted sources: Transfers tracker, AI for builders, people you trust

Sources picked by Yanis from Scout's research, each with a "why trust them" note under its block (**Why these
sources?**) and, where it matters, a neutral note on its point of view.

- **Transfers** on the Football tab, after Live now and Big matches and before the long fixture lists, plus **Latest
  transfer news** on the overview (the newest five, HERE WE GO first).
  - Sources: Fabrizio Romano's official Telegram channel, David Ornstein's Bluesky posts and stories on The Athletic,
    The Guardian's transfer window coverage (through its API) and BBC Sport's gossip column (always "Rumour").
    Fabrizio's reposts, replies, sponsored posts and line-ups/quotes are left out; Ornstein's post and his Athletic
    story about the same scoop show once.
  - **Deal stage** from Fabrizio's own wording: Interest, Talks, Bid, Advanced, Agreement, **HERE WE GO** (gold),
    Final steps, Official (only with transfer words, not "OFFICIAL: starting XI") and Off (beats everything).
    "No negotiations", "hope to get the deal done" and "❌" on injury news don't count. Checked on 138 of his
    deadline-week posts and 180 recent ones.
  - Chips with counts (All, HERE WE GO, Agreement, Advanced, Talks, Rumours, Official, Off) and a club list (ESPN's
    teams plus Man Utd, Spurs, Barça, Atlético, Inter, Milan, Juve, PSG, Bayern, BVB...).
  - Tap a post to read all of it, with its stage, clubs and "Open on Telegram" / "Open on X".
  - Fabrizio's latest long YouTube videos (they play inside Pulse), his Here We Go Podcast (plays inside Pulse) and
    the most-liked posts on Bluesky's "Premier League Football" feed.
- **The AI tab is rebuilt for builders:** New on GitHub (repos tagged mcp, mcp-server or claude-code, last 14 days,
  20+ stars, with stars, language and age), Claude Code releases (notes as plain text), Claude skills & tools (the
  newest additions to awesome-claude-code), Show HN: AI tools, Simon Willison, and Trending in AI (Latent Space's AI
  News). Tapping a repo shows **In brief** from its README. Five AI industry stories stay at the bottom.
- **Banking & Markets** and **World & Politics** get **From people you trust** (Net Interest, Matt Levine, FT
  Alphaville; Reuters, The Economist, Bellingcat) and **Trending on Bluesky** (plus Bluesky's trending news and
  politics topics on World). Reuters', The Economist's and Bellingcat's stories are also placed on the world map.
- **Reader:** posts, videos, podcast episodes, repositories and release notes open in it. A post that links to a
  story shows that story under it, or the "for subscribers" note (The Athletic, Bloomberg, FT, The Economist) or
  "Reuters doesn't let apps read it". Videos play in YouTube's own player (not by themselves under Reduce motion).
- **Respectful by design:** GitHub only through its REST API and YouTube only through its Data API (their sites ask
  apps not to read the feeds), no Reddit, paywalled sites never downloaded, and every source kept on the server
  (Telegram 5 min, Bluesky 6–10, RSS 12, Guardian 15, YouTube and Hacker News 30, GitHub 60, READMEs 6 hours) with
  the last good copy shown if one fails. The reader now also checks each site's **robots.txt** before downloading a
  page, and downloads pages without tracking tags (Al Jazeera's robots.txt asks apps not to read its tagged links).
- `.env.example`: an optional, empty `GITHUB_TOKEN` (GitHub works without it). Fabrizio's videos use the existing
  `YOUTUBE_API_KEY`; the transfer window list uses the existing `GUARDIAN_API_KEY`.
- New data routes `/api/transfers`, `/api/builders` and `/api/trusted`, behind the password lock like the others.
  No new packages.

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
