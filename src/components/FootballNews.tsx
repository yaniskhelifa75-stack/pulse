"use client";

// The Football tab's news block, under Scores & fixtures:
// - Everything (the default): the news (BBC Sport, Sky Sports, ESPN and all of Fabrizio Romano's posts) mixed with the
//   last two weeks' transfer stories (Fabrizio, David Ornstein, The Guardian, BBC gossip): two news stories, then a
//   transfer story. The top headline with a picture leads; posts show as posts, with their deal-stage badge.
// - News: the news only. Transfers: the transfer tracker (stage chips, club filter).
// - Under all three: Fabrizio's podcast, Trending on Bluesky and "Why these sources?".
// Also overviewFootball(), the overview's Football block: the lead headline, then headlines and the latest transfer
// stories taking turns.

import { useMemo, useState } from "react";
import { normalizeUrl } from "@/lib/safeUrl";
import { mixedTop, newest, splitLead } from "@/lib/stories";
import type { NewsItem, TransfersResponse } from "@/lib/types";
import { ChevronDownIcon } from "./Icons";
import { LeadCard, LeadSkeleton, RowCard, RowSkeleton } from "./NewsList";
import { useOpenReader } from "./Reader";
import { PostCard, QuietLine } from "./Social";
import { TransferExtras, TransferList, WHY, latestTransfers } from "./Transfers";

const STEP = 12;
const NONE: NewsItem[] = [];
/** Everything mixes in transfer stories from the last two weeks (older ones are under Transfers); the overview, the last week. */
const MIX_TRANSFER_AGE = 14 * 86_400_000;
const OVERVIEW_TRANSFER_AGE = 7 * 86_400_000;

type Mode = "all" | "news" | "transfers";

const SOURCES_SUB: Record<Mode, string> = {
  all: "News from BBC Sport, Sky Sports, ESPN and Fabrizio Romano, mixed with transfer news from Fabrizio, David Ornstein, The Guardian and BBC gossip.",
  news: "BBC Sport, Sky Sports, ESPN and Fabrizio Romano. Newest first.",
  transfers: "Fabrizio Romano, David Ornstein, The Guardian and BBC gossip, each story marked with how far the deal has got.",
};

function keys(it: NewsItem): string[] {
  return [normalizeUrl(it.link), it.title.trim().toLowerCase()];
}

/**
 * Headlines and the last two weeks' transfer stories in one list: two headlines, then a transfer story, and so on,
 * each newest first (after a weekend of match reports, newest-first alone would push every transfer story far down).
 * A story in both (BBC's gossip column is in BBC Sport's feed too) is shown once, as the transfer story, which has
 * the deal stage and clubs.
 */
export function mixFootball(news: NewsItem[], transfers: TransfersResponse | null): NewsItem[] {
  const since = transfers ? Date.parse(transfers.fetchedAt) - MIX_TRANSFER_AGE : 0;
  const moves = (transfers?.items ?? NONE).filter((it) => !it.publishedAt || Date.parse(it.publishedAt) >= since).sort(newest);
  const taken = new Set(moves.flatMap(keys));
  const heads = news.filter((it) => !keys(it).some((k) => taken.has(k))).sort(newest);
  const out: NewsItem[] = [];
  let n = 0;
  let t = 0;
  while (n < heads.length || t < moves.length) {
    if ((out.length % 3 === 2 && t < moves.length) || n >= heads.length) out.push(moves[t++]);
    else out.push(heads[n++]);
  }
  return out;
}

/** The overview's Football block: the lead headline, then four more where headlines and this week's transfers take turns. */
export function overviewFootball(news: NewsItem[], transfers: TransfersResponse | null): NewsItem[] {
  // The newest story from each source first, so Fabrizio's (frequent) posts don't take every row.
  const firsts = mixedTop(news, 4, 1);
  const { lead, rest: others } = splitLead(firsts);
  if (!lead) return [];
  const rest = [...others, ...mixedTop(news, 8).filter((it) => !firsts.includes(it))];
  const inNews = new Set([lead, ...rest].flatMap(keys)); // a story both lists have shows as the headline
  const since = transfers ? Date.parse(transfers.fetchedAt) - OVERVIEW_TRANSFER_AGE : 0;
  const fresh = (transfers?.items ?? NONE).filter(
    (it) => it.publishedAt && Date.parse(it.publishedAt) >= since && !keys(it).some((k) => inNews.has(k)),
  );
  const moves = latestTransfers(fresh, 2);
  const rows: NewsItem[] = [];
  let n = 0;
  let t = 0;
  while (rows.length < 4 && (n < rest.length || t < moves.length)) {
    if ((rows.length % 2 === 1 && t < moves.length) || n >= rest.length) rows.push(moves[t++]);
    else rows.push(rest[n++]);
  }
  return [lead, ...rows];
}

/** Posts (Fabrizio's) and stories from the transfer sources get the post card: who, when, the deal stage, the text. */
export function showsAsPost(it: NewsItem, transfers: TransfersResponse | null): boolean {
  return it.kind === "post" || !!transfers?.items.includes(it);
}

/** The big card at the top: the newest headline with a picture (not a post or transfer story, which would lose its badge). */
function pickLead(list: NewsItem[], transfers: TransfersResponse | null): { lead: NewsItem | undefined; rest: NewsItem[] } {
  const story = (it: NewsItem) => !showsAsPost(it, transfers);
  const lead = list.slice(0, 8).find((it) => it.image && story(it)) ?? list.find(story) ?? list[0];
  return { lead, rest: list.filter((it) => it !== lead) };
}

/** The news, with Fabrizio's transfer posts swapped for their copy in the tracker, which has the deal stage and clubs. */
function withStages(news: NewsItem[], transfers: TransfersResponse | null): NewsItem[] {
  if (!transfers) return news;
  const byKey = new Map(transfers.items.flatMap((it) => keys(it).map((k) => [k, it] as const)));
  return news.map((it) => keys(it).map((k) => byKey.get(k)).find(Boolean) ?? it);
}

interface Props {
  news: NewsItem[];
  newsLoaded: boolean;
  transfers: TransfersResponse | null;
  transfersError: string | null;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}

export function FootballNews({ news, newsLoaded, transfers, transfersError, now, isSaved, onToggleSave }: Props) {
  const open = useOpenReader();
  const [mode, setMode] = useState<Mode>("all");
  const [shown, setShown] = useState(STEP);
  const moves = transfers?.items ?? NONE;
  const mixed = useMemo(() => mixFootball(news, transfers), [news, transfers]);
  const newsOnly = useMemo(() => withStages(news, transfers), [news, transfers]);
  const { lead, rest } = useMemo(() => pickLead(mode === "news" ? newsOnly : mixed, transfers), [mode, newsOnly, mixed, transfers]);
  const visible = rest.slice(0, shown);
  const context = lead ? [lead, ...visible] : visible;

  const modes: { id: Mode; label: string; count: number }[] = [
    { id: "all", label: "Everything", count: mixed.length },
    { id: "news", label: "News", count: news.length },
    { id: "transfers", label: "Transfers", count: moves.length },
  ];

  return (
    <section id="football-news" data-zone="football-news" className="mb-12 scroll-mt-40" aria-labelledby="football-news-heading">
      <div className="mb-4">
        <h2 id="football-news-heading" className="flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-tight sm:text-[21px]">
          <span className="neon-dot size-2" aria-hidden />
          Football news
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{SOURCES_SUB[mode]}</p>
      </div>

      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Show">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setMode(m.id);
              setShown(STEP);
            }}
            aria-pressed={mode === m.id}
            className="pill px-3 py-1.5 text-[13.5px] sm:px-4 sm:py-2 sm:text-[14px]"
          >
            {m.label}
            <span className="tabular-nums text-faint">{m.count}</span>
          </button>
        ))}
      </div>

      {mode === "transfers" ? (
        <TransferList data={transfers} error={transfersError} now={now} isSaved={isSaved} onToggleSave={onToggleSave} />
      ) : !newsLoaded && !moves.length ? (
        <>
          <LeadSkeleton horizontal />
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <RowSkeleton key={i} />
            ))}
          </div>
        </>
      ) : !lead ? (
        <QuietLine>Couldn&apos;t load football news just now. Pulse will try again at the next refresh.</QuietLine>
      ) : (
        <>
          <LeadCard item={lead} horizontal index={0} onOpen={() => open(context, 0)} saved={isSaved(lead.id)} now={now} onToggleSave={onToggleSave} />
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((it, i) =>
              showsAsPost(it, transfers) ? (
                <PostCard key={it.id} item={it} list={context} index={i + 1} now={now} saved={isSaved(it.id)} onToggleSave={onToggleSave} why={WHY[it.source]} />
              ) : (
                <RowCard key={it.id} item={it} index={i + 1} onOpen={() => open(context, i + 1)} saved={isSaved(it.id)} now={now} onToggleSave={onToggleSave} />
              ),
            )}
          </div>
          {rest.length > shown ? (
            <div className="mt-5 flex justify-center">
              <button type="button" onClick={() => setShown((n) => n + STEP)} className="pill group px-5 py-2.5 text-[14px]">
                Show {Math.min(STEP, rest.length - shown)} more
                <span className="text-faint">({rest.length - shown} left)</span>
                <ChevronDownIcon className="size-4 transition-transform duration-300 group-hover:translate-y-0.5" />
              </button>
            </div>
          ) : null}
        </>
      )}

      {transfers ? <TransferExtras data={transfers} now={now} isSaved={isSaved} onToggleSave={onToggleSave} /> : null}
    </section>
  );
}
