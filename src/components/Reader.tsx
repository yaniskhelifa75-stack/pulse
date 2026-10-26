"use client";

// The reader: click a story and it opens in a panel (from the right on a computer, from the bottom
// on a phone) with its picture, headline and the article itself, read inside Pulse: an "In brief" box
// with the key points, then the full story (see ArticleBody.tsx). A small link at the bottom still opens
// the original on the publisher's site. The next and previous stories load in the background.
// Posts, videos, podcast episodes, repositories and release notes open here too: a video plays in YouTube's own
// player at the top, a Fabrizio Romano post shows X's own copy of it (so its video plays here; see XPost.tsx), a
// transfer post shows its deal stage, and the links at the bottom say where they go ("Open on Telegram", "Open on X",
// "Open on GitHub"...).
// Keys: j / k or the arrow keys for next / previous, o to open the original, s to save, Esc to close.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { SECTION_META, accentStyle } from "@/lib/sections";
import { readOnLabel, readsArticle } from "@/lib/stories";
import type { NewsItem } from "@/lib/types";
import { prefetchArticle } from "@/lib/useArticle";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { ArticleView, PlainText } from "./ArticleBody";
import { BookmarkIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, ExternalIcon } from "./Icons";
import { PostPhoto, StoryImage, StoryMeta } from "./NewsList";
import { StageBadge } from "./StageBadge";
import { Kbd, Sheet, useCloseAfterAnimation, useScrollLock } from "./Sheet";
import { XPost, xStatusId } from "./XPost";

export type OpenReader = (items: NewsItem[], index: number) => void;

const ReaderContext = createContext<OpenReader>(() => {});
export const ReaderProvider = ReaderContext.Provider;

/** Cards call this to open the reader on a list of stories, starting at `index`. */
export function useOpenReader(): OpenReader {
  return useContext(ReaderContext);
}

export interface ReaderState {
  items: NewsItem[];
  index: number;
  /** Which way we last moved, so the new story slides in from the right side. */
  dir: 1 | -1;
  closing: boolean;
}

export function useReaderState(reducedMotion: boolean) {
  const [state, setState] = useState<ReaderState | null>(null);
  const originRef = useRef<HTMLElement | null>(null);
  const restoreIdRef = useRef<string | null>(null);

  const open = useCallback<OpenReader>((items, index) => {
    if (items.length === 0) return;
    originRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    restoreIdRef.current = null;
    setState({ items, index: Math.max(0, Math.min(index, items.length - 1)), dir: 1, closing: false });
  }, []);

  const go = useCallback((delta: 1 | -1) => {
    setState((s) => {
      if (!s || s.closing) return s;
      const i = s.index + delta;
      if (i < 0 || i >= s.items.length) return s;
      return { ...s, index: i, dir: delta };
    });
  }, []);

  const close = useCallback(() => {
    setState((s) => {
      if (!s || s.closing) return s;
      restoreIdRef.current = s.items[s.index]?.id ?? "";
      return { ...s, closing: true };
    });
  }, []);

  // Let the slide-out animation play, then remove the panel.
  useCloseAfterAnimation(!!state?.closing, reducedMotion, () => setState(null));

  // Once it's gone, put keyboard focus back on the card you were reading (or whatever opened it).
  // If you're still on the story you opened, that's the exact card or map row you clicked, even when
  // the same story is shown in two places on the page.
  useEffect(() => {
    if (state || restoreIdRef.current === null) return;
    const id = restoreIdRef.current;
    restoreIdRef.current = null;
    const origin = originRef.current;
    if (origin?.isConnected && origin.closest<HTMLElement>("[data-story-id]")?.dataset.storyId === id) {
      origin.focus();
      return;
    }
    const card = Array.from(document.querySelectorAll<HTMLElement>("[data-story-id]")).find((el) => el.dataset.storyId === id);
    const target = card?.querySelector<HTMLElement>("a[data-story-link], [data-story-open]") ?? origin;
    target?.focus();
  }, [state]);

  // No page scrolling behind the panel.
  useScrollLock(!!state);

  return { state, open, go, close };
}

export function Reader({
  state,
  now,
  isSaved,
  onToggleSave,
  onGo,
  onClose,
}: {
  state: ReaderState;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
  onGo: (delta: 1 | -1) => void;
  onClose: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const item = state.items[state.index];
  const total = state.items.length;
  const saved = item ? isSaved(item.id) : false;

  // Each new story starts at the top.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [item?.id]);

  // Once you've settled on a story, load the next and previous ones in the background.
  const { items, index } = state;
  useEffect(() => {
    const t = window.setTimeout(() => {
      // Only stories the reader looks up (not videos, podcasts or posts that came with their text).
      for (const near of [items[index + 1], items[index - 1]]) if (near && readsArticle(near)) prefetchArticle(near.link);
    }, 400);
    return () => window.clearTimeout(t);
  }, [items, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !item) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      switch (e.key) {
        case "Escape":
          e.preventDefault();
          onClose();
          break;
        case "j":
        case "ArrowDown":
        case "ArrowRight":
          e.preventDefault();
          onGo(1);
          break;
        case "k":
        case "ArrowUp":
        case "ArrowLeft":
          e.preventDefault();
          onGo(-1);
          break;
        case "o":
          e.preventDefault();
          window.open(item.link, "_blank", "noopener,noreferrer");
          break;
        case "s":
          e.preventDefault();
          onToggleSave(item);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose, onGo, onToggleSave]);

  if (!item) return null;
  const meta = SECTION_META[item.section];
  const hnDiscussion = item.id.startsWith("hn-") && !item.links?.some((l) => l.url.includes("news.ycombinator.com")) ? `https://news.ycombinator.com/item?id=${item.id.slice(3)}` : null;
  const links = item.links?.length ? item.links : [{ label: "Open the original", url: item.link }];
  const xId = xStatusId(item);

  return (
    <Sheet closing={state.closing} onClose={onClose} labelledBy="reader-title" style={accentStyle(item.section)}>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 sm:px-6">
        <span className="chip">
          <span className="neon-dot size-1.5" aria-hidden />
          {meta.label}
        </span>
        <span className="text-[12.5px] tabular-nums text-muted" aria-live="polite">
          {state.index + 1} of {total}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            className="icon-btn size-9"
            onClick={() => onToggleSave(item)}
            aria-pressed={saved}
            aria-label={saved ? "Remove from saved (s)" : "Save for later (s)"}
            title={saved ? "Saved (s)" : "Save (s)"}
            style={accentStyle("banking")}
          >
            <BookmarkIcon filled={saved} className={`size-[18px] ${saved ? "text-banking" : ""}`} />
          </button>
          <button type="button" className="icon-btn size-9" onClick={() => onGo(-1)} disabled={state.index === 0} aria-label="Previous story (k)" title="Previous (k)">
            <ChevronUpIcon />
          </button>
          <button type="button" className="icon-btn size-9" onClick={() => onGo(1)} disabled={state.index === total - 1} aria-label="Next story (j)" title="Next (j)">
            <ChevronDownIcon />
          </button>
          <button type="button" className="icon-btn size-9" onClick={onClose} aria-label="Close reader (Esc)" title="Close (Esc)">
            <CloseIcon />
          </button>
        </div>
      </div>

      <div ref={bodyRef} className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
        <article key={item.id} className="reader-swap" style={{ ["--dir" as string]: state.dir } as CSSProperties}>
          {xId ? null : <ReaderMedia item={item} />}
          <div className="space-y-5 px-5 py-6 sm:px-8 sm:py-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <StoryMeta item={item} now={now} className="text-[13.5px]" />
              {item.handle ? <span className="text-[13px] text-faint">{item.handle}</span> : null}
              {item.stage ? <StageBadge stage={item.stage} /> : null}
              {item.tag && item.kind !== "post" ? <span className="chip">{item.tag}</span> : null}
            </div>
            {xId ? (
              <XPostBody item={item} xId={xId} />
            ) : (
              <>
                <h2 id="reader-title" className={TITLE}>
                  {item.title}
                </h2>
                <ArticleView item={item} />
              </>
            )}
            {item.publishedAt ? (
              <p className="text-[13px] text-muted">
                Published {new Date(item.publishedAt).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
              </p>
            ) : null}
            {item.clubs?.length ? (
              <p className="text-[13px] text-muted">
                Clubs: <span className="text-ink/90">{item.clubs.join(", ")}</span>
              </p>
            ) : null}
            {hnDiscussion ? (
              <p className="text-[13.5px] text-muted">
                Found on Hacker News.{" "}
                <a href={hnDiscussion} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2 hover:text-[var(--accent)]">
                  See the discussion
                </a>
              </p>
            ) : null}
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-line pt-4 text-[13px] text-muted">
              <span>From {item.kind === "post" ? `${item.source}${item.handle ? ` (${item.handle})` : ""}` : readOnLabel(item)}</span>
              {links.map((l) => (
                <span key={l.url} className="inline-flex items-center gap-1.5">
                  <span aria-hidden>·</span>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ink/90 underline-offset-2 hover:text-[var(--accent)] hover:underline">
                    {l.label}
                    <ExternalIcon className="size-3" />
                  </a>
                </span>
              ))}
            </p>
          </div>
        </article>
      </div>

      <div className="hidden items-center gap-5 border-t border-line px-6 py-3 text-[12px] text-muted sm:flex">
        <span className="flex items-center gap-1.5">
          <Kbd>j</Kbd>
          <Kbd>k</Kbd> next / previous
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>o</Kbd> original
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>s</Kbd> save
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd> close
        </span>
      </div>
    </Sheet>
  );
}

const TITLE = "text-balance font-display text-[26px] font-semibold leading-[1.15] tracking-tight text-ink sm:text-[31px]";
/** X shows about this much of a post before "Show more" (which opens X); longer posts get Pulse's full copy under it. */
const X_SHOWS = 260;

/**
 * A post copied from X (Fabrizio Romano's): X's own copy of it, where its video plays. Pulse's full text goes under it
 * when the post is longer than X shows, and Pulse's own picture and text replace it if X doesn't load.
 */
function XPostBody({ item, xId }: { item: NewsItem; xId: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const text = item.body ?? item.title;
  if (state === "failed") {
    return (
      <>
        {item.image ? (
          <PostPhoto
            key={item.image}
            src={item.image}
            frameClassName="flex min-h-48 w-full justify-center rounded-[14px] bg-black/40"
            imgClassName="max-h-[60vh] w-auto max-w-full object-contain"
          />
        ) : null}
        <h2 id="reader-title" className={TITLE}>
          {item.title}
        </h2>
        <ArticleView item={item} />
      </>
    );
  }
  return (
    <>
      <h2 id="reader-title" className="sr-only">
        {item.title}
      </h2>
      <XPost id={xId} title={item.title} onState={setState} />
      {state === "ready" && text.length > X_SHOWS ? (
        <div className="space-y-3">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">The whole post</h3>
          <PlainText text={text} />
        </div>
      ) : null}
    </>
  );
}

/**
 * The top of the reader: YouTube's own player for a video (youtube-nocookie.com, starts when you open it unless
 * Reduce motion is on), a post's photo (whole, not cropped), the story's or episode's picture, or nothing for a post,
 * a repository or release notes that came without one.
 */
function ReaderMedia({ item }: { item: NewsItem }) {
  const reduced = useReducedMotion();
  if (item.kind === "video" && item.videoId) {
    // Under Reduce motion it waits for you to press play, like Live TV.
    const params = new URLSearchParams({ autoplay: reduced ? "0" : "1", playsinline: "1", rel: "0", modestbranding: "1" });
    return (
      <div className="relative aspect-[16/9] w-full overflow-hidden bg-black">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.videoId)}?${params}`}
          title={`${item.title}, on YouTube`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full border-0"
        />
      </div>
    );
  }
  if (item.kind && !item.image) return null;
  // A post's photo (or its video's still) is shown whole: it's often tall, and cropping would cut it.
  if (item.kind === "post" && item.image) {
    return (
      <PostPhoto
        key={item.image}
        src={item.image}
        frameClassName="flex min-h-48 w-full justify-center bg-black/40"
        imgClassName="max-h-[60vh] w-auto max-w-full object-contain"
      />
    );
  }
  // Podcast artwork is square: shown small, not cropped to a wide picture.
  if (item.kind === "podcast") return <StoryImage item={item} size="md" className="mx-5 mt-6 aspect-square w-32 overflow-hidden rounded-2xl sm:mx-8 sm:w-40" />;
  return <StoryImage item={item} size="lg" className="aspect-[16/9] w-full overflow-hidden" />;
}
