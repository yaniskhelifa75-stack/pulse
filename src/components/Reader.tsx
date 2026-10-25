"use client";

// The reader: click a story and it opens in a panel (from the right on a computer, from the bottom
// on a phone) with its picture, headline and the article itself, read inside Pulse: an "In brief" box
// with the key points, then the full story (see ArticleBody.tsx). A small link at the bottom still opens
// the original on the publisher's site. The next and previous stories load in the background.
// Keys: j / k or the arrow keys for next / previous, o to open the original, s to save, Esc to close.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { SECTION_META, accentStyle } from "@/lib/sections";
import { readOnLabel } from "@/lib/stories";
import type { NewsItem } from "@/lib/types";
import { prefetchArticle } from "@/lib/useArticle";
import { ArticleView } from "./ArticleBody";
import { BookmarkIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, ExternalIcon } from "./Icons";
import { StoryImage, StoryMeta } from "./NewsList";
import { Kbd, Sheet, useCloseAfterAnimation, useScrollLock } from "./Sheet";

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
      prefetchArticle(items[index + 1]?.link);
      prefetchArticle(items[index - 1]?.link);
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
  const hnDiscussion = item.id.startsWith("hn-") ? `https://news.ycombinator.com/item?id=${item.id.slice(3)}` : null;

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
          <StoryImage item={item} size="lg" className="aspect-[16/9] w-full overflow-hidden" />
          <div className="space-y-5 px-5 py-6 sm:px-8 sm:py-8">
            <StoryMeta item={item} now={now} className="text-[13.5px]" />
            <h2 id="reader-title" className="text-balance font-display text-[26px] font-semibold leading-[1.15] tracking-tight text-ink sm:text-[31px]">
              {item.title}
            </h2>
            <ArticleView item={item} />
            {item.publishedAt ? (
              <p className="text-[13px] text-muted">
                Published {new Date(item.publishedAt).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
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
            <p className="border-t border-line pt-4 text-[13px] text-muted">
              From {readOnLabel(item)} ·{" "}
              <a href={item.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-ink/90 underline-offset-2 hover:text-[var(--accent)] hover:underline">
                Open the original
                <ExternalIcon className="size-3" />
              </a>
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
