"use client";

// The transfer parts of the Football tab's news block (src/components/FootballNews.tsx):
// - TransferList: stories from Fabrizio Romano, David Ornstein, The Guardian and BBC gossip, newest first, each with its
//   deal stage (HERE WE GO in gold) and the clubs it names. Chips filter by stage (with counts), and a list picks a club.
// - TransferExtras: Fabrizio's podcast and what's trending on Bluesky's Premier League feed, then "Why these
//   sources?" (why each one is trusted, and whether it's loading).
// - latestTransfers: the newest few, HERE WE GO first (the overview's Football block mixes them in).
// Data from /api/transfers (see src/lib/social/transfers.ts).

import { useMemo, useState } from "react";
import { timeAgo } from "@/lib/format";
import { STAGE_CHIPS } from "@/lib/stages";
import { TRANSFER_EXTRAS, TRANSFER_SOURCES } from "@/lib/sources";
import type { NewsItem, TransfersResponse } from "@/lib/types";
import { ChevronDownIcon, PlayIcon } from "./Icons";
import { StoryLink } from "./NewsList";
import { useOpenReader } from "./Reader";
import { LoadingRows, PostCard, QuietLine, SourceNotes, TopicList } from "./Social";

const STEP = 10;
export const WHY: Record<string, string> = Object.fromEntries(TRANSFER_SOURCES.map((s) => [s.name, s.why]));

interface Props {
  data: TransfersResponse | null;
  error: string | null;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}

export function TransferList({ data, error, now, isSaved, onToggleSave }: Props) {
  const [chip, setChip] = useState("all");
  const [club, setClub] = useState("");
  const [shown, setShown] = useState(STEP);
  const items = useMemo(() => data?.items ?? [], [data]);

  // Clubs named in the stories, most mentioned first.
  const clubs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of items) for (const c of it.clubs ?? []) counts.set(c, (counts.get(c) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [items]);

  const forClub = useMemo(() => (club ? items.filter((it) => it.clubs?.includes(club)) : items), [items, club]);
  const chipCounts = useMemo(
    () => Object.fromEntries(STAGE_CHIPS.map((c) => [c.id, c.stages ? forClub.filter((it) => it.stage && c.stages!.includes(it.stage)).length : forClub.length])),
    [forClub],
  );
  const active = STAGE_CHIPS.find((c) => c.id === chip) ?? STAGE_CHIPS[0];
  const list = useMemo(() => (active.stages ? forClub.filter((it) => it.stage && active.stages!.includes(it.stage)) : forClub), [forClub, active]);
  const visible = list.slice(0, shown);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by deal stage">
        {STAGE_CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setChip(c.id);
              setShown(STEP);
            }}
            aria-pressed={chip === c.id}
            title={c.hint}
            className={`pill ${c.id === "herewego" ? "pill--gold" : ""} ${chipCounts[c.id] === 0 && chip !== c.id ? "opacity-60" : ""}`}
          >
            {c.label}
            <span className="tabular-nums text-faint">{chipCounts[c.id]}</span>
          </button>
        ))}
      </div>

      <label className="mb-5 flex max-w-xs items-center gap-2 text-[13px] text-muted">
        Club
        <select
          value={club}
          onChange={(e) => {
            setClub(e.target.value);
            setShown(STEP);
          }}
          className="h-9 min-w-0 flex-1 rounded-xl border border-line-2 bg-surface px-3 text-[14px] text-ink focus:border-[color-mix(in_srgb,var(--accent)_70%,transparent)] focus:outline-none"
        >
          <option value="">All clubs</option>
          {clubs.map(([name, n]) => (
            <option key={name} value={name}>
              {name} ({n})
            </option>
          ))}
        </select>
      </label>

      {!data ? (
        error ? (
          <QuietLine>Couldn&apos;t load transfer news just now ({error}). Pulse will try again at the next refresh.</QuietLine>
        ) : (
          <LoadingRows count={4} tall />
        )
      ) : list.length === 0 ? (
        <QuietLine>
          {items.length === 0
            ? "No transfer stories from these sources in the last two months."
            : `Nothing ${active.id === "all" ? "" : `at "${active.label}" `}${club ? `for ${club} ` : ""}right now. Outside the transfer windows (summer and January) deals are rarer.`}
        </QuietLine>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visible.map((it, i) => (
              <PostCard key={it.id} item={it} list={visible} index={i} now={now} saved={isSaved(it.id)} onToggleSave={onToggleSave} why={WHY[it.source]} />
            ))}
          </div>
          {list.length > shown ? (
            <div className="mt-5 flex justify-center">
              <button type="button" onClick={() => setShown((n) => n + STEP)} className="pill group px-5 py-2.5 text-[14px]">
                Show {Math.min(STEP, list.length - shown)} more
                <span className="text-faint">({list.length - shown} left)</span>
                <ChevronDownIcon className="size-4 transition-transform duration-300 group-hover:translate-y-0.5" />
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

export function TransferExtras({ data, now, isSaved, onToggleSave }: { data: TransfersResponse; now: number; isSaved: (id: string) => boolean; onToggleSave: (item: NewsItem) => void }) {
  const open = useOpenReader();
  const { podcast, trending, topics } = data;
  return (
    <>
      <div className="mt-10 space-y-10">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">Trending on Bluesky</h3>
            <p className="mb-3 text-[12.5px] leading-relaxed text-faint">
              Most-liked recent posts in the{" "}
              <a href={TRANSFER_EXTRAS.trending.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
                {TRANSFER_EXTRAS.trending.name}
              </a>{" "}
              feed, made by a Bluesky user. Not checked by Pulse.
            </p>
            {trending.length ? (
              <div className="grid gap-3">
                {trending.map((t, i) => (
                  <PostCard key={t.id} item={t} list={trending} index={i} now={now} saved={isSaved(t.id)} onToggleSave={onToggleSave} />
                ))}
              </div>
            ) : topics.length ? (
              <TopicList topics={topics} />
            ) : (
              <p className="text-[13.5px] text-muted">Nothing trending in the last two days.</p>
            )}
          </div>

          {podcast.length ? (
            <div>
              <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">The Here We Go Podcast</h3>
              <p className="mb-3 text-[12.5px] text-faint">Fabrizio Romano&apos;s podcast. Tap an episode to listen here.</p>
              <ul className="grid gap-2">
                {podcast.map((p, i) => (
                  <li key={p.id} data-story-id={p.id} className="podcast-row">
                    <PlayIcon className="size-4 shrink-0 text-[var(--accent)]" />
                    <span className="min-w-0 flex-1">
                      <StoryLink item={p} onOpen={() => open(podcast, i)} className="line-clamp-2 text-[14px] font-medium leading-snug text-ink" />
                    </span>
                    <span className="shrink-0 text-[12px] text-faint">{timeAgo(p.publishedAt, now)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
      <SourceNotes sources={data.sources} now={now} />
    </>
  );
}

/** The newest few transfer stories, HERE WE GO ones first. */
export function latestTransfers(items: NewsItem[], max = 5): NewsItem[] {
  const recent = items.slice(0, 20);
  const herewego = recent.filter((it) => it.stage === "herewego");
  return [...herewego, ...recent.filter((it) => it.stage !== "herewego")].slice(0, max);
}
