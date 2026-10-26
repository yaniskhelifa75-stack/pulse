"use client";

// Story cards: a big "lead" card, grid "tiles" and compact "rows", plus loading skeletons.
// Clicking a card opens the reader panel. Cmd/Ctrl-click or middle-click still opens the original article.

import { useState, type CSSProperties, type MouseEvent } from "react";
import { timeAgo } from "@/lib/format";
import { SECTION_META, accentStyle } from "@/lib/sections";
import { hashString, imageCandidates, sourceInitial } from "@/lib/stories";
import type { NewsItem } from "@/lib/types";
import { useArticleImage } from "@/lib/useArticleImage";
import { BookmarkIcon, ChevronDownIcon } from "./Icons";

type ImgSize = "sm" | "md" | "lg";

/**
 * The feed's own picture, or else the article page's main photo once it's been found. While looking,
 * or if there's no photo or it fails to load, a neon tile with the source's initial.
 */
export function StoryImage({ item, size, className = "" }: { item: NewsItem; size: ImgSize; className?: string }) {
  const pagePhoto = useArticleImage(item);
  const candidates = imageCandidates(item.image ?? pagePhoto, size);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const src = candidates[attempt];
  if (!src) return <NeonTile item={item} size={size} className={className} />;
  return (
    <div className={`${loaded ? "bg-surface-2" : "shimmer"} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- news images come from many publishers' servers */}
      <img
        key={src}
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(false);
          setAttempt((a) => a + 1);
        }}
        className={`card__img block size-full object-cover ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

/**
 * A post's own picture (a photo, or a video's still): a thumbnail on post cards, the whole picture in the reader.
 * Left out if it doesn't load (Telegram's picture links don't last forever, and saved posts keep theirs).
 * Give it `key={src}` so a new picture starts fresh.
 */
export function PostPhoto({ src, frameClassName = "", imgClassName = "" }: { src: string; frameClassName?: string; imgClassName?: string }) {
  const [state, setState] = useState<"loading" | "ok" | "failed">("loading");
  if (state === "failed") return null;
  return (
    <span aria-hidden className={`block overflow-hidden ${state === "ok" ? "bg-surface-2" : "shimmer"} ${frameClassName}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- pictures come from Telegram's and Bluesky's servers */}
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setState("ok")}
        onError={() => setState("failed")}
        className={`block transition-opacity duration-300 ${state === "ok" ? "opacity-100" : "opacity-0"} ${imgClassName}`}
      />
    </span>
  );
}

export function NeonTile({ item, size, className = "" }: { item: NewsItem; size: ImgSize; className?: string }) {
  const h = hashString(item.source);
  const letter = sourceInitial(item.source);
  const big = size === "lg" ? "text-[72px] sm:text-[96px]" : size === "md" ? "text-[52px]" : letter.length > 2 ? "text-[20px]" : "text-[28px]";
  return (
    <div aria-hidden className={`neon-tile ${className}`} style={{ ["--tx" as string]: `${12 + (h % 76)}%` }}>
      <span className={`neon-tile__letter ${big}`}>{letter}</span>
      {size !== "sm" ? (
        <span className="absolute bottom-3 left-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink/70">{item.source}</span>
      ) : null}
    </div>
  );
}

export function StoryMeta({ item, now, showSection, className = "" }: { item: NewsItem; now: number; showSection?: boolean; className?: string }) {
  const meta = SECTION_META[item.section];
  const ago = timeAgo(item.publishedAt, now);
  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted ${className}`}>
      {showSection ? (
        <span className="chip">
          <span className="neon-dot size-1.5" aria-hidden />
          {meta.short}
        </span>
      ) : null}
      <span className="font-semibold text-ink/90">{item.source}</span>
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
    </div>
  );
}

function shortTitle(t: string): string {
  return t.length > 90 ? `${t.slice(0, 87)}…` : t;
}

export function SaveButton({
  item,
  saved,
  onToggleSave,
  className = "",
}: {
  item: NewsItem;
  saved: boolean;
  onToggleSave: (item: NewsItem) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onToggleSave(item)}
      aria-pressed={saved}
      aria-label={saved ? `Remove "${shortTitle(item.title)}" from saved` : `Save "${shortTitle(item.title)}"`}
      title={saved ? "Remove from saved" : "Save for later"}
      className={`relative z-[3] grid size-9 shrink-0 place-items-center rounded-full transition-colors ${
        saved ? "text-banking" : "text-faint hover:bg-surface-3 hover:text-ink"
      } ${className}`}
    >
      <BookmarkIcon filled={saved} className="size-[18px]" />
    </button>
  );
}

/** Left click opens the reader; anything with a modifier key (or middle-click) behaves like a normal link. */
function readerClick(onOpen: () => void) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen();
  };
}

export function StoryLink({ item, onOpen, className = "" }: { item: NewsItem; onOpen: () => void; className?: string }) {
  return (
    <a
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      data-story-link
      aria-haspopup="dialog"
      onClick={readerClick(onOpen)}
      className={`stretched decoration-1 underline-offset-4 ${className}`}
    >
      {item.title}
    </a>
  );
}

export interface StoryCardProps {
  item: NewsItem;
  now: number;
  saved: boolean;
  onToggleSave: (item: NewsItem) => void;
  onOpen: () => void;
  /** Show which section the story is from (search results and Saved). */
  showSection?: boolean;
  /** Position within the batch that just appeared, for the staggered entrance. */
  index?: number;
}

function cardStyle(item: NewsItem, index: number): CSSProperties {
  return accentStyle(item.section, { ["--i" as string]: Math.min(index, 10) });
}

/** The big story at the top of a section. `horizontal` puts the picture on the left on wide screens. */
export function LeadCard({ item, now, saved, onToggleSave, onOpen, showSection, index = 0, horizontal }: StoryCardProps & { horizontal?: boolean }) {
  return (
    <article
      data-story-id={item.id}
      style={cardStyle(item, index)}
      className={`card rise flex flex-col ${horizontal ? "lg:flex-row" : ""}`}
    >
      <StoryImage
        item={item}
        size="lg"
        className={`card__media aspect-[16/9] w-full rounded-t-[17px] ${
          horizontal ? "lg:aspect-auto lg:min-h-[340px] lg:w-[56%] lg:shrink-0 lg:rounded-l-[17px] lg:rounded-tr-none" : ""
        }`}
      />
      <div className={`flex flex-1 flex-col gap-3 p-5 sm:p-6 ${horizontal ? "lg:justify-center lg:p-8" : ""}`}>
        <div className="flex items-start justify-between gap-3">
          <StoryMeta item={item} now={now} showSection={showSection} className="pt-1.5" />
          <SaveButton item={item} saved={saved} onToggleSave={onToggleSave} className="-mr-2 -mt-0.5" />
        </div>
        <h3 className="text-balance font-display text-[22px] font-semibold leading-[1.18] tracking-tight text-ink sm:text-[26px] lg:text-[28px]">
          <StoryLink item={item} onOpen={onOpen} />
        </h3>
        {item.summary ? <p className="line-clamp-2 text-[15.5px] leading-relaxed text-muted sm:text-[16px]">{item.summary}</p> : null}
      </div>
    </article>
  );
}

/** A grid card: picture on top, headline, one or two lines of summary. */
export function TileCard({ item, now, saved, onToggleSave, onOpen, showSection, index = 0 }: StoryCardProps) {
  return (
    <article data-story-id={item.id} style={cardStyle(item, index)} className="card rise flex flex-col">
      <StoryImage item={item} size="md" className="card__media aspect-[16/9] w-full rounded-t-[17px]" />
      <div className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <StoryMeta item={item} now={now} showSection={showSection} className="pt-2" />
          <SaveButton item={item} saved={saved} onToggleSave={onToggleSave} className="-mr-2" />
        </div>
        <h3 className="line-clamp-3 font-display text-[17.5px] font-semibold leading-snug tracking-tight text-ink">
          <StoryLink item={item} onOpen={onOpen} />
        </h3>
        {item.summary ? <p className="line-clamp-2 text-[14.5px] leading-relaxed text-muted">{item.summary}</p> : null}
      </div>
    </article>
  );
}

/** A compact card: small picture on the left, headline on the right. */
export function RowCard({ item, now, saved, onToggleSave, onOpen, showSection, index = 0 }: StoryCardProps) {
  return (
    <article data-story-id={item.id} style={cardStyle(item, index)} className="card rise flex gap-3.5 p-3 sm:gap-4">
      <StoryImage item={item} size="sm" className="card__media aspect-[4/3] w-[92px] shrink-0 self-start rounded-xl sm:w-[116px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2">
          <StoryMeta item={item} now={now} showSection={showSection} className="pt-1.5" />
          <SaveButton item={item} saved={saved} onToggleSave={onToggleSave} className="-mr-1 -mt-1" />
        </div>
        <h3 className="line-clamp-3 font-display text-[15.5px] font-semibold leading-snug tracking-tight text-ink">
          <StoryLink item={item} onOpen={onOpen} />
        </h3>
        {item.summary ? (
          <div className="hidden sm:block">
            <p className="line-clamp-1 text-[13.5px] text-muted">{item.summary}</p>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export function ShowMore({ remaining, step, onClick }: { remaining: number; step: number; onClick: () => void }) {
  return (
    <div className="mt-8 flex justify-center">
      <button type="button" onClick={onClick} className="pill group px-5 py-2.5 text-[14px]">
        Show {Math.min(step, remaining)} more
        <span className="text-faint">({remaining} left)</span>
        <ChevronDownIcon className="size-4 transition-transform duration-300 group-hover:translate-y-0.5" />
      </button>
    </div>
  );
}

// ---------- loading skeletons (shimmer) ----------

function Bar({ className }: { className: string }) {
  return <div className={`shimmer rounded-full ${className}`} />;
}

export function LeadSkeleton({ horizontal }: { horizontal?: boolean }) {
  return (
    <div aria-hidden className={`overflow-hidden rounded-[18px] border border-line bg-surface ${horizontal ? "lg:flex" : ""}`}>
      <div className={`shimmer aspect-[16/9] w-full ${horizontal ? "lg:aspect-auto lg:min-h-[340px] lg:w-[56%]" : ""}`} />
      <div className="flex-1 space-y-3 p-5 sm:p-6 lg:self-center">
        <Bar className="h-3 w-32" />
        <Bar className="h-6 w-11/12" />
        <Bar className="h-6 w-8/12" />
        <Bar className="h-3.5 w-10/12" />
      </div>
    </div>
  );
}

export function RowSkeleton() {
  return (
    <div aria-hidden className="flex gap-4 rounded-[18px] border border-line bg-surface p-3">
      <div className="shimmer aspect-[4/3] w-[92px] shrink-0 rounded-xl sm:w-[116px]" />
      <div className="flex-1 space-y-2.5 pt-1">
        <Bar className="h-2.5 w-24" />
        <Bar className="h-4 w-11/12" />
        <Bar className="h-4 w-7/12" />
      </div>
    </div>
  );
}

export function TileSkeleton() {
  return (
    <div aria-hidden className="overflow-hidden rounded-[18px] border border-line bg-surface">
      <div className="shimmer aspect-[16/9] w-full" />
      <div className="space-y-2.5 p-4 sm:p-5">
        <Bar className="h-2.5 w-28" />
        <Bar className="h-4 w-11/12" />
        <Bar className="h-4 w-8/12" />
      </div>
    </div>
  );
}
