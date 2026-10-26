"use client";

// Pieces shared by the trusted-sources blocks (Transfers, the AI tab's builder finds, "From people you trust" and
// "Trending on Bluesky"): the deal-stage badge, a source's round badge, a post card, a compact row, Bluesky's
// trending topics and the "Why these sources?" notes. Tapping a card opens it in the reader.

import type { CSSProperties, ReactNode } from "react";
import { timeAgo } from "@/lib/format";
import { accentStyle } from "@/lib/sections";
import type { FeedSourceStatus, NewsItem, TrendTopic } from "@/lib/types";
import { useOpenReader } from "./Reader";
import { RepoFacts } from "./ArticleBody";
import { ExternalIcon } from "./Icons";
import { PostPhoto, SaveButton, StoryLink } from "./NewsList";
import { StageBadge } from "./StageBadge";

export { StageBadge };

/** Letters for each source's round badge. Others get the first letters of their name ("Ron Filipkowski" -> "RF"). */
const INITIALS: Record<string, string> = {
  "Fabrizio Romano": "FR",
  "David Ornstein": "DO",
  "The Athletic": "DO",
  "The Guardian": "G",
  "BBC Sport gossip": "BBC",
  "Net Interest": "NI",
  "Matt Levine": "ML",
  "FT Alphaville": "FT",
  Reuters: "R",
  "The Economist": "E",
  Bellingcat: "B",
  GitHub: "GH",
  "awesome-claude-code": "AC",
  "Claude Code releases": "CC",
  "Show HN": "HN",
  "Simon Willison": "SW",
  "Latent Space AI News": "LS",
};

export function initialsOf(source: string): string {
  if (INITIALS[source]) return INITIALS[source];
  const words = source.replace(/^(the|@)\s*/i, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  return words.slice(0, 2).map((w) => (w.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase()).join("") || "•";
}

export function SourceAvatar({ source, className = "" }: { source: string; className?: string }) {
  const letters = initialsOf(source);
  return (
    <span aria-hidden className={`source-avatar ${letters.length > 2 ? "text-[10px]" : "text-[12px]"} ${className}`}>
      {letters}
    </span>
  );
}

function Meta({ item, now, why, children }: { item: NewsItem; now: number; why?: string; children?: ReactNode }) {
  const ago = timeAgo(item.publishedAt, now);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted">
      <span className="font-semibold text-ink/90" title={why}>
        {item.source}
      </span>
      {ago ? (
        <>
          <span aria-hidden className="text-faint">
            •
          </span>
          <time dateTime={item.publishedAt ?? undefined} title={item.publishedAt ? new Date(item.publishedAt).toLocaleString() : undefined}>
            {ago}
          </time>
        </>
      ) : null}
      {children}
    </div>
  );
}

export interface CardProps {
  item: NewsItem;
  /** The list it's part of, so j / k in the reader move through it. */
  list: NewsItem[];
  index: number;
  now: number;
  saved: boolean;
  onToggleSave: (item: NewsItem) => void;
  /** Why the source is trusted, shown when hovering its name. */
  why?: string;
  className?: string;
}

/** A transfer post or a trending post: who, when, the stage, the text (with its picture beside it), the clubs. */
export function PostCard({ item, list, index, now, saved, onToggleSave, why, className = "" }: CardProps) {
  const open = useOpenReader();
  return (
    <article data-story-id={item.id} className={`card rise flex gap-3 p-4 ${className}`} style={accentStyle(item.section, { ["--i" as string]: Math.min(index, 10) } as CSSProperties)}>
      <SourceAvatar source={item.source} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Meta item={item} now={now} why={why}>
            {item.stage ? <StageBadge stage={item.stage} /> : null}
          </Meta>
          <SaveButton item={item} saved={saved} onToggleSave={onToggleSave} className="-mr-2 -mt-1.5" />
        </div>
        <div className="mt-1.5 flex items-start gap-3">
          <h3 className="line-clamp-5 min-w-0 flex-1 whitespace-pre-line text-[15px] leading-snug text-ink">
            <StoryLink item={item} onOpen={() => open(list, index)} />
          </h3>
          {item.image ? (
            <PostPhoto key={item.image} src={item.image} frameClassName="size-[72px] shrink-0 rounded-xl sm:size-20" imgClassName="size-full object-cover" />
          ) : null}
        </div>
        {item.clubs?.length ? (
          <p className="mt-2 truncate text-[12px] text-faint">
            <span className="sr-only">Clubs: </span>
            {item.clubs.slice(0, 4).join(" · ")}
          </p>
        ) : null}
        {item.tag ? <p className="mt-2 text-[12px] text-faint">{item.tag}</p> : null}
      </div>
    </article>
  );
}

/** A compact row: badge, source and time, headline, a line or two of summary (and a repo's stars and language). */
export function CompactRow({ item, list, index, now, saved, onToggleSave, why, className = "" }: CardProps) {
  const open = useOpenReader();
  return (
    <article data-story-id={item.id} className={`card rise flex gap-3 p-3.5 ${className}`} style={accentStyle(item.section, { ["--i" as string]: Math.min(index, 10) } as CSSProperties)}>
      <SourceAvatar source={item.source} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Meta item={item} now={now} why={why}>
            {item.tag ? <span className="chip max-w-full truncate">{item.tag}</span> : null}
          </Meta>
          <SaveButton item={item} saved={saved} onToggleSave={onToggleSave} className="-mr-2 -mt-1.5" />
        </div>
        <h3 className={`mt-1 line-clamp-2 font-display text-[15.5px] font-semibold leading-snug tracking-tight text-ink ${item.kind === "repo" && item.repo?.stars !== undefined ? "break-all" : ""}`}>
          <StoryLink item={item} onOpen={() => open(list, index)} />
        </h3>
        {item.summary ? <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-muted">{item.summary}</p> : null}
        {item.repo?.stars !== undefined ? <RepoFacts item={item} className="mt-1.5" /> : null}
      </div>
    </article>
  );
}

/** A small block heading inside a section ("From people you trust", "New on GitHub"...). */
export function MiniHeader({ id, title, sub, action }: { id: string; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-tight sm:text-[21px]">
          <span className="neon-dot size-2" aria-hidden />
          {title}
        </h2>
        {sub ? <p className="mt-1 text-[13px] leading-relaxed text-muted">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Shimmer rows while a block loads. */
export function LoadingRows({ count = 4, tall = false }: { count?: number; tall?: boolean }) {
  return (
    <div className="grid gap-3" aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`shimmer rounded-[18px] border border-line ${tall ? "h-[120px]" : "h-[86px]"}`} />
      ))}
    </div>
  );
}

export function QuietLine({ children }: { children: ReactNode }) {
  return <p className="rounded-[18px] border border-line bg-surface/70 px-5 py-5 text-[14px] text-muted">{children}</p>;
}

/** Bluesky's trending topics: each opens its topic feed on Bluesky. */
export function TopicList({ topics }: { topics: TrendTopic[] }) {
  if (topics.length === 0) return null;
  return (
    <ul className="grid gap-2">
      {topics.map((t) => (
        <li key={t.url}>
          <a href={t.url} target="_blank" rel="noopener noreferrer" className="topic-row group">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-ink">{t.name}</span>
                {t.status === "hot" || t.status === "trending" ? <span className="chip">{t.status === "hot" ? "Hot" : "Trending"}</span> : null}
              </span>
              {t.description ? <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted">{t.description}</span> : null}
            </span>
            <span className="shrink-0 text-right text-[12px] tabular-nums text-faint">
              {t.posts ? `${t.posts.toLocaleString("en-GB")} posts` : ""}
              <ExternalIcon className="ml-1 inline size-3" />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function statusLine(s: FeedSourceStatus, now: number): string {
  if (!s.ok) return s.hint ? `Not loading. ${s.hint}` : `Not loading just now (${s.error ?? "error"})`;
  const parts = [`${s.count} ${s.count === 1 ? "item" : "items"}`];
  if (s.newest) parts.push(`newest ${timeAgo(s.newest, now)}`);
  if (s.stale) parts.push("showing the last copy");
  return parts.join(" · ");
}

/** "Why these sources?": each source's one-line note, its point of view where it matters, and whether it's loading. */
export function SourceNotes({ sources, now, title = "Why these sources?" }: { sources: FeedSourceStatus[]; now: number; title?: string }) {
  if (sources.length === 0) return null;
  return (
    <details className="source-notes">
      <summary>{title}</summary>
      <ul className="mt-3 grid gap-3">
        {sources.map((s) => (
          <li key={s.id} className="text-[13.5px] leading-relaxed">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-ink hover:underline">
                {s.name}
                <ExternalIcon className="size-3 text-faint" />
              </a>
              <span className={`text-[12px] ${s.ok ? "text-faint" : "text-down"}`}>{statusLine(s, now)}</span>
            </div>
            {s.why ? <p className="text-muted">{s.why}</p> : null}
            {s.leaning ? <p className="text-[12.5px] text-faint">Point of view: {s.leaning}</p> : null}
          </li>
        ))}
      </ul>
    </details>
  );
}
