Build me a personal news dashboard web app called "Pulse" in this folder.
I'm a beginner, so explain each step simply and tell me exactly how to run it.

## What it is
One dark-mode dashboard that shows my daily life feeds, updated live.

## Sections (each one a card/tab)
1. Football: latest news, live scores and fixtures (Premier League, LaLiga, Champions League). Use the claudinho MCP / @claudinho/cli for scores, and RSS feeds (BBC Sport, Sky Sports, ESPN) for news.
2. AI: latest AI news (The Verge AI, TechCrunch AI, Hugging Face blog, Hacker News).
3. Banking & Markets: investment banking deals, M&A and stock news, plus a small ticker for major indexes (FTSE 100, S&P 500, Nasdaq) using a free API.
4. World & Politics: top world news (BBC World, Reuters, Al Jazeera).
5. Gaming: gaming news (IGN, Eurogamer, PC Gamer).
6. Live from X: a feed of the latest X posts for each topic. Use the X API if I give a key; otherwise leave a clear placeholder and tell me what I need.

## Features
- Auto-refresh every 5 minutes, with a manual refresh button.
- Each item: headline, source, time ago, and a link that opens the article.
- Search box and filter by section.
- Save/bookmark items.
- Looks good on Mac and phone.

## Tech
- Next.js + Tailwind, simple and clean.
- Prefer free sources (RSS) with no API keys. Put any keys in a .env file, never in the code.
- Add a README with how to run it (`npm install`, `npm run dev`).

## Rules
- Only real sources and real links. Never fake news items.
- Build it step by step and test it works before telling me it's done.
