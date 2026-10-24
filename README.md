# Pulse

Your personal news dashboard: one dark-mode page with live feeds for football, AI, banking & markets,
world news, gaming and X.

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
   - `X_BEARER_TOKEN` (optional): your X token, for the Live from X tab.
4. Click **Deploy**. You get an address like `pulse-something.vercel.app`. Open it on your phone, enter the
   password, and use "Add to Home Screen" to get an app icon.

To change the password later: Vercel → your project → Settings → Environment Variables, edit `PULSE_PASSWORD`,
then Deployments → Redeploy. Every browser has to enter the new password.

On your Mac, `npm run dev` still works exactly as before, with no password.

## What's on the dashboard

| Section | What it shows | Where it comes from (all free, no key) |
| --- | --- | --- |
| Football | News, live scores and fixtures for the Premier League, LaLiga and Champions League | BBC Sport, Sky Sports and ESPN news; scores from ESPN's public scoreboard (the same data the claudinho tool uses) |
| AI | Latest AI news | The Verge AI, TechCrunch AI, Hugging Face blog, Hacker News (AI stories with 30+ points) |
| Banking & Markets | Deals, M&A, banks and stocks, plus a FTSE 100 / S&P 500 / Nasdaq ticker | FT Mergers & Acquisitions, NYT DealBook, CNBC Finance, Investing and Earnings; ticker from Yahoo Finance |
| World & Politics | Top world news | BBC World, Reuters (through Google News, because Reuters has no public RSS feed), Al Jazeera |
| Gaming | Gaming news | IGN, Eurogamer, PC Gamer |
| Live from X | Latest X posts for each topic | X API (needs a key, see below) |

Features:

- **World news map** at the top of the "All" tab (and the World & Politics tab): a glowing dot on each country in
  the major news (World & Politics, plus Markets stories that name a country). Bigger dot = more stories; a rippling
  ring = a new story in the last 2 hours. Hover a dot for the top headline, click it (or a row in **Hotspots**) for
  that place's stories, then click a story to read it. Switch between the last 6 hours, 24 hours or 3 days.
- Refreshes by itself every 5 minutes, and the **Refresh** button updates everything right away.
  While a match is live, scores update every minute.
- Every story is a card with the publisher's own picture (or a neon tile with the source's initial when the feed
  has no picture), the headline, a short summary when the feed gives one, the source and how long ago it was published.
- **Click a story** to open it in the reader panel, then **Read on ...** opens the original article.
  In the reader: `j` / `k` (or the arrow keys) for next / previous, `o` to open the article, `s` to save, `Esc` to close.
  Cmd-click (or Ctrl-click) a headline to skip the reader and open the article straight away.
- **Search** box at the top (press `/` to jump to it). It searches the section you're in, or everything on the "All" tab.
- **Filter by section** with the tabs under the search box. `j` / `k` also move between stories on the page.
- **Focus** button (or press `f`): dims everything except the part of the page you're reading.
- **Save** any story with the bookmark icon. Saved items are in the "Saved" tab and stay there after
  you close the browser (they're stored in this browser only).
- If your Mac or phone is set to **Reduce motion**, Pulse keeps everything still (no sliding, scrolling or pulsing).

## Live from X (needs a key)

X doesn't let anyone read posts for free. To turn this section on:

1. Get a **bearer token** at https://developer.x.com. Reading posts needs the paid **Basic** plan or higher.
2. In this folder, copy `.env.example` to a new file called `.env`.
3. Put your token after `X_BEARER_TOKEN=` in `.env` and save.
4. Stop Pulse (`Ctrl + C`) and start it again with `npm run dev`.

The `.env` file stays on your Mac and is never shown on the page.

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

- Some publishers (FT, NYT) have paywalls, so a few articles may ask you to sign in or subscribe.
- Market prices come from Yahoo Finance and may be delayed by up to 15 minutes.
- If a source is down, its name shows in red at the bottom of its card and in the "Sources" box. The rest keeps working.

## Tech

Next.js 16 + React 19 + Tailwind CSS 4, written in TypeScript. The server side (`src/app/api/*`) downloads the
feeds, so the browser never talks to the news sites directly. Main files:

- `src/components/Dashboard.tsx`: the page (tabs, search, cards, saved)
- `src/components/NewsMap.tsx`, `src/lib/geo/`: the world news map and the place finder
- `src/lib/news.ts`, `scores.ts`, `markets.ts`, `x.ts`: download and tidy each kind of data
- `src/lib/sources.ts`: the list of sources, competitions, indexes and X topics
