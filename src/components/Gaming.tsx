"use client";

// The Gaming tab: GTA 6 and Rainbow Six Siege only, then new releases.
// - Each game: first the community (players' Bluesky posts and the fan sites' finds and rumours, taking turns), then
//   the makers' own updates (Siege's patch notes), then the big gaming sites. GTA 6 also counts down to its release
//   date, when RAWG has one.
// - New releases: out in the last three weeks and coming in the next three months (RAWG; needs RAWG_API_KEY, and
//   says so if it's missing). Each opens the game's page on RAWG.
// Stories come with the other news (/api/news); the posts and releases from /api/games.
// Also overviewGaming(), the overview's Gaming block: GTA 6 leads, then the two games take turns.

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { GAMES } from "@/lib/sources";
import { mixedTop, splitLead } from "@/lib/stories";
import type { GameId, GameRelease, GamesResponse, NewsItem } from "@/lib/types";
import { ChevronDownIcon, ExternalIcon } from "./Icons";
import { LeadCard, LeadSkeleton, RowCard, RowSkeleton } from "./NewsList";
import { useOpenReader } from "./Reader";
import { MiniHeader, PostCard, QuietLine, SourceNotes } from "./Social";

const ORDER: GameId[] = ["gta6", "r6"];
const SUB: Record<GameId, string> = {
  gta6: "Players' posts and fan finds first (GTA BOOM, Rockstar Intel, Dexerto), then the big sites. Rockstar has no public news feed.",
  r6: "Players' posts and fan finds first (Dexerto), then Ubisoft's own updates and the big sites.",
};

const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const londonDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });

/** Whole days from today (London) to a "YYYY-MM-DD" date: 0 today, negative if it's passed. */
function daysUntil(date: string, now: number): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${londonDay.format(now)}T00:00:00Z`)) / 86_400_000);
}

interface Props {
  news: NewsItem[];
  newsLoaded: boolean;
  games: GamesResponse | null;
  gamesError: string | null;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}

export function GamingView({ news, newsLoaded, games, gamesError, now, isSaved, onToggleSave }: Props) {
  return (
    <div className="space-y-14">
      <div className="grid gap-12 xl:grid-cols-2 xl:gap-8">
        {ORDER.map((g) => (
          <GameBlock
            key={g}
            game={g}
            stories={news.filter((it) => it.game === g)}
            newsLoaded={newsLoaded}
            people={games?.people[g] ?? null}
            releaseDate={g === "gta6" ? games?.releases.gta6 : undefined}
            now={now}
            isSaved={isSaved}
            onToggleSave={onToggleSave}
          />
        ))}
      </div>
      <Releases games={games} error={gamesError} now={now} />
      {games ? <SourceNotes sources={games.sources} now={now} title="Where the posts and releases come from" /> : null}
    </div>
  );
}

/** The overview's Gaming block: the newest GTA 6 story with a picture leads, then GTA 6 and Siege take turns. */
export function overviewGaming(items: NewsItem[]): NewsItem[] {
  const gta = splitLead(mixedTop(items.filter((it) => it.game === "gta6"), 6));
  const siege = mixedTop(items.filter((it) => it.game === "r6"), 4);
  const lead = gta.lead ?? siege[0];
  if (!lead) return [];
  const a = gta.rest;
  const b = siege.filter((it) => it !== lead);
  const rows: NewsItem[] = [];
  while (rows.length < 4 && (a.length || b.length)) {
    const next = rows.length % 2 === 0 ? (a.shift() ?? b.shift()) : (b.shift() ?? a.shift());
    if (next) rows.push(next);
  }
  return [lead, ...rows];
}

function Countdown({ date, now }: { date: string; now: number }) {
  if (!now) return null;
  const days = daysUntil(date, now);
  const text = days > 1 ? `Out ${longFmt.format(Date.parse(date))} · ${days} days to go` : days === 1 ? "Out tomorrow" : days === 0 ? "Out today" : "Out now";
  return <span className="chip tabular-nums">{text}</span>;
}

/** Two lists taking turns (one from each, newest first in each), then whatever is left of the longer one. */
function takeTurns(a: NewsItem[], b: NewsItem[]): NewsItem[] {
  const out: NewsItem[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]) out.push(a[i]);
    if (b[i]) out.push(b[i]);
  }
  return out;
}

/** Stories and posts as compact cards, `step` at a time. `before` are the cards already shown above (the reader's list). */
function StoryList({
  items,
  before = [],
  step,
  now,
  isSaved,
  onToggleSave,
}: {
  items: NewsItem[];
  before?: NewsItem[];
  step: number;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}) {
  const open = useOpenReader();
  const [shown, setShown] = useState(step);
  const visible = items.slice(0, shown);
  const context = [...before, ...visible];
  return (
    <>
      <div className="grid gap-3">
        {visible.map((it, i) =>
          it.kind === "post" ? (
            <PostCard key={it.id} item={it} list={context} index={before.length + i} now={now} saved={isSaved(it.id)} onToggleSave={onToggleSave} />
          ) : (
            <RowCard key={it.id} item={it} index={before.length + i} onOpen={() => open(context, before.length + i)} saved={isSaved(it.id)} now={now} onToggleSave={onToggleSave} />
          ),
        )}
      </div>
      {items.length > shown ? (
        <div className="mt-4 flex justify-center">
          <button type="button" onClick={() => setShown((n) => n + step * 2)} className="pill group px-5 py-2.5 text-[14px]">
            Show more
            <span className="text-faint">({items.length - shown} left)</span>
            <ChevronDownIcon className="size-4 transition-transform duration-300 group-hover:translate-y-0.5" />
          </button>
        </div>
      ) : null}
    </>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">{title}</h3>
      {note ? <p className="mb-3 text-[12.5px] leading-relaxed text-faint">{note}</p> : <div className="mb-3" />}
      {children}
    </div>
  );
}

/**
 * One game: first what the community is saying (players' Bluesky posts and the fan sites' finds, taking turns, the
 * newest fan story with a picture on top), then the game's makers' own updates, then the big gaming sites.
 */
function GameBlock({
  game,
  stories,
  newsLoaded,
  people,
  releaseDate,
  now,
  isSaved,
  onToggleSave,
}: {
  game: GameId;
  stories: NewsItem[];
  newsLoaded: boolean;
  people: NewsItem[] | null;
  releaseDate?: string;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}) {
  const open = useOpenReader();
  const name = GAMES[game].name;
  const minute = Math.floor(now / 60_000); // "the last two weeks" only needs the time to the minute
  const { lead, community, official, press } = useMemo(() => {
    const fans = splitLead(stories.filter((it) => it.voice === "community"));
    // Only a story from the last two weeks gets the big card; otherwise players' posts lead.
    const recent = !!fans.lead?.publishedAt && minute * 60_000 - Date.parse(fans.lead.publishedAt) < 14 * 86_400_000;
    const rest = recent || !fans.lead ? fans.rest : [fans.lead, ...fans.rest];
    return {
      lead: recent ? fans.lead : undefined,
      community: takeTurns(people ?? [], rest),
      official: stories.filter((it) => it.voice === "official"),
      press: stories.filter((it) => it.voice !== "community" && it.voice !== "official"),
    };
  }, [stories, people, minute]);
  const loading = !newsLoaded || people === null;

  return (
    <section data-zone={`game-${game}`} className="min-w-0 space-y-8" aria-labelledby={`game-${game}-heading`}>
      <MiniHeader id={`game-${game}-heading`} title={name} sub={SUB[game]} action={releaseDate ? <Countdown date={releaseDate} now={now} /> : undefined} />

      <Group title="From the community" note={`What players are posting about ${name} on Bluesky this week (most-liked, not checked by Pulse) and what fan sites pick up.`}>
        {lead ? (
          <div className="mb-3">
            <LeadCard item={lead} index={0} onOpen={() => open([lead, ...community.slice(0, 6)], 0)} saved={isSaved(lead.id)} now={now} onToggleSave={onToggleSave} />
          </div>
        ) : null}
        {community.length ? (
          <StoryList items={community} before={lead ? [lead] : []} step={6} now={now} isSaved={isSaved} onToggleSave={onToggleSave} />
        ) : loading ? (
          <div className="grid gap-3">
            {[0, 1, 2].map((i) => (
              <RowSkeleton key={i} />
            ))}
          </div>
        ) : lead ? null : (
          <QuietLine>Nothing from the community about {name} this week.</QuietLine>
        )}
      </Group>

      {official.length ? (
        <Group title="Official" note="The game's makers' own updates: patch notes, events and new seasons.">
          <StoryList items={official} step={3} now={now} isSaved={isSaved} onToggleSave={onToggleSave} />
        </Group>
      ) : null}

      {press.length ? (
        <Group title="From the big sites">
          <StoryList items={press} step={3} now={now} isSaved={isSaved} onToggleSave={onToggleSave} />
        </Group>
      ) : !newsLoaded ? (
        <LeadSkeleton />
      ) : null}
    </section>
  );
}

/** A smaller copy of RAWG's picture: its CDN crops on request ("/media/crop/600/400/games/..."). */
function smallImage(url: string | undefined): string | undefined {
  return url?.replace("://media.rawg.io/media/games/", "://media.rawg.io/media/crop/600/400/games/");
}

function ReleaseCard({ g, now, index }: { g: GameRelease; now: number; index: number }) {
  const days = now ? daysUntil(g.released, now) : null;
  const when = days === null ? dayFmt.format(Date.parse(g.released)) : days === 0 ? "Out today" : days === 1 ? "Tomorrow" : dayFmt.format(Date.parse(g.released));
  const platforms = g.platforms.map((p) => (p === "Apple Macintosh" ? "Mac" : p)).filter((p) => p !== "Linux").slice(0, 4);
  return (
    <article className="card rise relative w-[230px] shrink-0 snap-start overflow-hidden" style={{ ["--i" as string]: Math.min(index, 10) } as CSSProperties}>
      <div className="aspect-[16/9] w-full bg-surface-2">
        {g.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- release art comes from RAWG's servers
          <img src={smallImage(g.image)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="block size-full object-cover" />
        ) : null}
      </div>
      <div className="p-3">
        <p className="flex items-center justify-between gap-2 text-[12px] font-semibold tabular-nums text-[var(--accent)]">
          {when}
          {g.metacritic ? <span className="chip px-1.5 py-0 text-[11px]">{g.metacritic}</span> : null}
        </p>
        <h4 className="mt-1 line-clamp-2 text-[14.5px] font-semibold leading-snug text-ink">
          <a href={g.url} target="_blank" rel="noopener noreferrer" className="stretched hover:underline">
            {g.name}
          </a>
        </h4>
        {platforms.length ? <p className="mt-1.5 truncate text-[12px] text-faint">{platforms.join(" · ")}</p> : null}
      </div>
    </article>
  );
}

function ReleaseRow({ title, list, now }: { title: string; list: GameRelease[]; now: number }) {
  if (!list.length) return null;
  return (
    <div>
      <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">{title}</h3>
      <div className="scroll-thin -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:scroll-px-0 sm:px-0">
        {list.map((g, i) => (
          <ReleaseCard key={g.id} g={g} now={now} index={i} />
        ))}
      </div>
    </div>
  );
}

function Releases({ games, error, now }: { games: GamesResponse | null; error: string | null; now: number }) {
  const r = games?.releases;
  return (
    <section data-zone="releases" aria-labelledby="releases-heading">
      <MiniHeader
        id="releases-heading"
        title="New releases"
        sub="Out in the last three weeks and coming in the next three months, the most anticipated first."
        action={
          r?.configured ? (
            <a href="https://rawg.io/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12.5px] text-faint hover:text-ink">
              Data from RAWG
              <ExternalIcon className="size-3" />
            </a>
          ) : undefined
        }
      />
      {!games ? (
        error ? (
          <QuietLine>Couldn&apos;t load new releases just now ({error}).</QuietLine>
        ) : (
          <div className="flex gap-3 overflow-hidden" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="shimmer h-[210px] w-[230px] shrink-0 rounded-[18px]" />
            ))}
          </div>
        )
      ) : r?.hint ? (
        <QuietLine>{r.hint}</QuietLine>
      ) : (
        <div className="space-y-8">
          <ReleaseRow title="Out now" list={r?.outNow ?? []} now={now} />
          <ReleaseRow title="Coming soon" list={r?.comingSoon ?? []} now={now} />
        </div>
      )}
    </section>
  );
}
