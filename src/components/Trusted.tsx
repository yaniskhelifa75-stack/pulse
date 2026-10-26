"use client";

// "From people you trust" and "Trending on Bluesky" on Banking & Markets and World & Politics.
// - From people you trust: Net Interest, Matt Levine and FT Alphaville (Markets); Reuters, The Economist and
//   Bellingcat (World), newest first. Subscriber-only ones show their summary and a note in the reader.
// - Trending on Bluesky: the most-liked recent posts from a Bluesky feed, and on World & Politics, Bluesky's own
//   trending news and politics topics.
// - "Why these sources?" says why each is trusted and, where it matters, its point of view.
// Data from /api/trusted?section=... (see src/lib/social/trusted.ts).

import { useState } from "react";
import { TRUSTED_SECTIONS } from "@/lib/sources";
import type { NewsItem, TrustedResponse } from "@/lib/types";
import { ChevronDownIcon } from "./Icons";
import { CompactRow, LoadingRows, MiniHeader, PostCard, QuietLine, SourceNotes, TopicList } from "./Social";

const FIRST = 6;

export function TrustedBlocks({
  section,
  data,
  error,
  now,
  isSaved,
  onToggleSave,
}: {
  section: "banking" | "world";
  data: TrustedResponse | null;
  error: string | null;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}) {
  const [all, setAll] = useState(false);
  const conf = TRUSTED_SECTIONS[section];
  const why = Object.fromEntries(conf.sources.map((s) => [s.name, s.why]));
  const trusted = data?.trusted ?? [];
  const shown = all ? trusted : trusted.slice(0, FIRST);
  const names = conf.sources.map((s) => s.name).join(", ").replace(/, ([^,]*)$/, " and $1");

  return (
    <div className="mb-12 grid gap-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-8">
      <section data-zone="trusted" aria-labelledby={`${section}-trusted`} className="min-w-0">
        <MiniHeader id={`${section}-trusted`} title="From people you trust" sub={`${names}, newest first.`} />
        {!data ? (
          error ? <QuietLine>Couldn&apos;t load these just now ({error}). Pulse will try again at the next refresh.</QuietLine> : <LoadingRows count={4} />
        ) : trusted.length === 0 ? (
          <QuietLine>Nothing new from these sources in the last two weeks.</QuietLine>
        ) : (
          <>
            <div className="grid gap-3">
              {shown.map((it, i) => (
                <CompactRow key={it.id} item={it} list={shown} index={i} now={now} saved={isSaved(it.id)} onToggleSave={onToggleSave} why={why[it.source]} />
              ))}
            </div>
            {trusted.length > FIRST ? (
              <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="pill group mt-4">
                {all ? "Show fewer" : `Show all ${trusted.length}`}
                <ChevronDownIcon className={`size-4 transition-transform duration-300 ${all ? "rotate-180" : ""}`} />
              </button>
            ) : null}
          </>
        )}
        {data ? <SourceNotes sources={data.sources} now={now} /> : null}
      </section>

      <section data-zone="trending" aria-labelledby={`${section}-trending`} className="min-w-0">
        <MiniHeader id={`${section}-trending`} title="Trending on Bluesky" />
        <p className="-mt-2 mb-4 text-[12.5px] leading-relaxed text-faint">
          Most-liked posts of the last two days in the{" "}
          <a href={conf.trending.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
            {conf.trending.name}
          </a>{" "}
          feed, made by a Bluesky user. Not checked by Pulse, and they can be opinions.
        </p>
        {!data ? (
          error ? null : <LoadingRows count={3} tall />
        ) : data.trending.length ? (
          <div className="grid gap-3">
            {data.trending.map((t, i) => (
              <PostCard key={t.id} item={t} list={data.trending} index={i} now={now} saved={isSaved(t.id)} onToggleSave={onToggleSave} />
            ))}
          </div>
        ) : (
          <p className="text-[13.5px] text-muted">Nothing trending in this feed right now.</p>
        )}
        {data?.topics.length ? (
          <div className="mt-8">
            <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">Trending topics</h3>
            <p className="mb-3 text-[12.5px] text-faint">Bluesky&apos;s own list of what people are talking about in news and politics.</p>
            <TopicList topics={data.topics} />
          </div>
        ) : null}
      </section>
    </div>
  );
}
