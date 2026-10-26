"use client";

// The AI tab, rebuilt for builders: what the community built first, AI industry news at the bottom.
// - Built by the community: people's "I built..." posts on Bluesky, Show HN projects and dev.to write-ups, taking turns.
// - Launched on Product Hunt (new AI products) and New open models (trending on Hugging Face, last 30 days).
// - New on GitHub: new repos tagged mcp, mcp-server or claude-code, most stars first.
// - Claude Code releases, and awesome-claude-code's newest skills and tools.
// - Simon Willison's hands-on notes, and Trending in AI: Latent Space's daily AI News.
// - AI industry news: five of the usual AI stories (The Verge, TechCrunch, Hugging Face, Hacker News).
// Tapping anything opens it in the reader (a repo shows "In brief" from its README; releases show their notes).
// Data from /api/builders (see src/lib/social/builders.ts).

import { useMemo, useState } from "react";
import { BUILDER_SOURCES } from "@/lib/sources";
import { mixedTop } from "@/lib/stories";
import type { BuildersResponse, NewsItem } from "@/lib/types";
import { ChevronDownIcon } from "./Icons";
import { RowCard, RowSkeleton } from "./NewsList";
import { useOpenReader } from "./Reader";
import { CompactRow, LoadingRows, MiniHeader, PostCard, QuietLine, SourceNotes } from "./Social";

interface Props {
  data: BuildersResponse | null;
  error: string | null;
  now: number;
  news: NewsItem[];
  newsLoaded: boolean;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}

function Rows({
  items,
  data,
  error,
  now,
  isSaved,
  onToggleSave,
  why,
  first = 6,
  grid = false,
  empty,
}: {
  items: NewsItem[];
  data: BuildersResponse | null;
  error: string | null;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
  /** Why the source is trusted (one for the list, or one per item when it mixes sources). */
  why: string | ((item: NewsItem) => string);
  first?: number;
  grid?: boolean;
  empty: string;
}) {
  const [all, setAll] = useState(false);
  if (!data) return error ? <QuietLine>Couldn&apos;t load this just now ({error}).</QuietLine> : <LoadingRows count={3} />;
  if (items.length === 0) return <QuietLine>{empty}</QuietLine>;
  const shown = all ? items : items.slice(0, first);
  return (
    <>
      <div className={grid ? "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-3"}>
        {shown.map((it, i) =>
          it.kind === "post" ? (
            <PostCard key={it.id} item={it} list={shown} index={i} now={now} saved={isSaved(it.id)} onToggleSave={onToggleSave} why={typeof why === "function" ? why(it) : why} />
          ) : (
            <CompactRow key={it.id} item={it} list={shown} index={i} now={now} saved={isSaved(it.id)} onToggleSave={onToggleSave} why={typeof why === "function" ? why(it) : why} />
          ),
        )}
      </div>
      {items.length > first ? (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="pill group mt-4">
          {all ? "Show fewer" : `Show all ${items.length}`}
          <ChevronDownIcon className={`size-4 transition-transform duration-300 ${all ? "rotate-180" : ""}`} />
        </button>
      ) : null}
    </>
  );
}

export function BuildersView({ data, error, now, news, newsLoaded, isSaved, onToggleSave }: Props) {
  const open = useOpenReader();
  const b = BUILDER_SOURCES;
  const row = { data, error, now, isSaved, onToggleSave };
  const industry = useMemo(() => mixedTop(news, 5), [news]);
  // Built by the community: Bluesky posts, Show HN projects and dev.to write-ups take turns.
  const built = useMemo(() => {
    const lists = [data?.builtPosts ?? [], data?.showHn ?? [], data?.devto ?? []];
    const out: NewsItem[] = [];
    for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) out.push(l[i]);
    return out;
  }, [data]);

  return (
    <div className="space-y-12">
      <div className="grid gap-12 xl:grid-cols-2 xl:gap-8">
        <section data-zone="built" aria-labelledby="ai-built" className="min-w-0">
          <MiniHeader
            id="ai-built"
            title="Built by the community"
            sub="What people made with AI this week: their own posts on Bluesky, Show HN projects and dev.to write-ups."
          />
          <Rows
            {...row}
            items={built}
            why={(it) => (it.source === "Show HN" ? b.showHn.why : it.source === b.devto.name ? b.devto.why : b.builtPosts.why)}
            first={7}
            empty="Nothing new from the community this week."
          />
        </section>
        <section data-zone="launches" aria-labelledby="ai-launches" className="min-w-0">
          <MiniHeader id="ai-launches" title="Launched on Product Hunt" sub="New AI products from their makers, newest first." />
          <Rows {...row} items={data?.productHunt ?? []} why={b.productHunt.why} first={7} empty="No AI launches on Product Hunt lately." />
        </section>
      </div>

      <section data-zone="models" aria-labelledby="ai-models">
        <MiniHeader id="ai-models" title="New open models" sub="Released in the last 30 days and trending on Hugging Face, from labs and the community." />
        <Rows {...row} items={data?.models ?? []} why={b.hfModels.why} grid first={6} empty="No new models trending on Hugging Face right now." />
      </section>

      <section data-zone="github" aria-labelledby="ai-github">
        <MiniHeader id="ai-github" title="New on GitHub" sub="Repos tagged mcp, mcp-server or claude-code from the last 14 days, most stars first." />
        <Rows {...row} items={data?.github ?? []} why={b.github.why} grid empty="No new repos with these topics in the last 14 days." />
      </section>

      <div className="grid gap-12 xl:grid-cols-2 xl:gap-8">
        <section data-zone="releases" aria-labelledby="ai-releases" className="min-w-0">
          <MiniHeader id="ai-releases" title="Claude Code releases" sub="Anthropic's release notes, newest first." />
          <Rows {...row} items={data?.releases ?? []} why={b.releases.why} first={4} empty="No releases found." />
        </section>
        <section data-zone="skills" aria-labelledby="ai-skills" className="min-w-0">
          <MiniHeader id="ai-skills" title="Claude skills & tools" sub="The newest additions to the awesome-claude-code list." />
          <Rows {...row} items={data?.skills ?? []} why={b.skills.why} first={5} empty="No new additions to the list lately." />
        </section>
      </div>

      <div className="grid gap-12 xl:grid-cols-2 xl:gap-8">
        <section data-zone="simon" aria-labelledby="ai-simon" className="min-w-0">
          <MiniHeader id="ai-simon" title="Simon Willison" sub="Hands-on notes on Claude Code, MCP and skills." />
          <Rows {...row} items={data?.simon ?? []} why={b.simon.why} first={5} empty="No new posts on these topics." />
        </section>
        <section data-zone="latent" aria-labelledby="ai-latent" className="min-w-0">
          <MiniHeader id="ai-latent" title="Trending in AI" sub="Latent Space's daily AI News: what AI builders are talking about. Put together with the help of AI." />
          <Rows {...row} items={data?.latent ?? []} why={b.latent.why} first={4} empty="No AI News issues lately." />
        </section>
      </div>

      {data ? <SourceNotes sources={data.sources} now={now} title="Where these come from" /> : null}

      <section data-zone="stories" aria-labelledby="ai-industry">
        <MiniHeader id="ai-industry" title="AI industry news" sub="The Verge, TechCrunch, Hugging Face and Hacker News." />
        {!newsLoaded ? (
          <div className="grid gap-3">
            {[0, 1, 2].map((i) => (
              <RowSkeleton key={i} />
            ))}
          </div>
        ) : industry.length ? (
          <div className="grid gap-3 xl:grid-cols-2">
            {industry.map((it, i) => (
              <RowCard key={it.id} item={it} index={i} onOpen={() => open(industry, i)} saved={isSaved(it.id)} now={now} onToggleSave={onToggleSave} />
            ))}
          </div>
        ) : (
          <QuietLine>Couldn&apos;t reach these sources just now. Pulse will try again at the next refresh.</QuietLine>
        )}
      </section>
    </div>
  );
}
