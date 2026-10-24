"use client";

// The reader: click a story and it opens in a panel (from the right on a computer, from the bottom
// on a phone) with its picture, headline, summary, source and time, and a button to read the full
// article on the publisher's site.
// Keys: j / k or the arrow keys for next / previous, o to open the article, s to save, Esc to close.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties } from "react";
import { SECTION_META, accentStyle } from "@/lib/sections";
import { readOnLabel } from "@/lib/stories";
import type { NewsItem } from "@/lib/types";
import { BookmarkIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, ExternalIcon } from "./Icons";
import { StoryImage, StoryMeta } from "./NewsList";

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
  const closing = !!state?.closing;
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => setState(null), reducedMotion ? 0 : 250);
    return () => window.clearTimeout(t);
  }, [closing, reducedMotion]);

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
  const isOpen = !!state;
  useEffect(() => {
    if (!isOpen) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [isOpen]);

  return { state, open, go, close };
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-grid min-w-[22px] place-items-center rounded-md border border-line-2 bg-surface-2 px-1.5 font-mono text-[11px] leading-5 text-ink">
      {children}
    </kbd>
  );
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
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const item = state.items[state.index];
  const total = state.items.length;
  const saved = item ? isSaved(item.id) : false;

  // Move keyboard focus into the panel when it opens.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  // Each new story starts at the top.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [item?.id]);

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
  const isPost = item.section === "x";
  const hnDiscussion = item.id.startsWith("hn-") ? `https://news.ycombinator.com/item?id=${item.id.slice(3)}` : null;

  return (
    <div className="fixed inset-0 z-50" data-state={state.closing ? "closing" : "open"} style={accentStyle(item.section)}>
      <div className="reader-backdrop absolute inset-0 bg-[#020308]/75 backdrop-blur-[3px]" onClick={onClose} aria-hidden />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reader-title"
        tabIndex={-1}
        className="reader-panel absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[26px] border-t border-line-2 bg-surface shadow-[0_-30px_80px_-20px_rgb(0_0_0/0.8)] outline-none sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[min(580px,100vw)] sm:rounded-none sm:border-l sm:border-t-0"
      >
        {/* Neon edge along the side of the panel (top edge on phones). */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[var(--accent)] opacity-70 shadow-[0_0_14px_var(--accent)] sm:inset-x-auto sm:inset-y-0 sm:left-0 sm:h-auto sm:w-px" />
        <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line-2 sm:hidden" />

        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 sm:px-6">
          <span className="chip">
            <span className="neon-dot size-1.5" aria-hidden />
            {meta.label}
          </span>
          <span className="text-[12.5px] tabular-nums text-muted" aria-live="polite">
            {state.index + 1} of {total}
          </span>
          <div className="ml-auto flex items-center gap-2">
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
            {!isPost ? <StoryImage item={item} size="lg" className="aspect-[16/9] w-full overflow-hidden" /> : null}
            <div className="space-y-5 px-5 py-6 sm:px-8 sm:py-8">
              <StoryMeta item={item} now={now} className="text-[13.5px]" />
              <h2
                id="reader-title"
                className={
                  isPost
                    ? "whitespace-pre-line text-[19px] leading-relaxed text-ink"
                    : "text-balance font-display text-[26px] font-semibold leading-[1.15] tracking-tight text-ink sm:text-[31px]"
                }
              >
                {item.title}
              </h2>
              {isPost ? (
                item.summary ? (
                  <span className="chip">{item.summary}</span>
                ) : null
              ) : item.summary ? (
                <p className="text-[17px] leading-[1.7] text-ink/85">{item.summary}</p>
              ) : (
                <p className="text-[15px] leading-relaxed text-muted">This feed only gives the headline. Open the full story to read it.</p>
              )}
              {item.publishedAt ? (
                <p className="text-[13px] text-muted">
                  Published {new Date(item.publishedAt).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a href={item.link} target="_blank" rel="noopener noreferrer" className="cta h-12 px-5 text-[15px]">
                  Read on {readOnLabel(item)}
                  <ExternalIcon className="size-4" />
                </a>
                <button type="button" onClick={() => onToggleSave(item)} aria-pressed={saved} className="pill h-12 px-4 text-[14.5px]" style={accentStyle("banking")}>
                  <BookmarkIcon filled={saved} className="size-[18px]" />
                  {saved ? "Saved" : "Save"}
                </button>
              </div>
              {hnDiscussion ? (
                <p className="text-[13.5px] text-muted">
                  Found on Hacker News.{" "}
                  <a href={hnDiscussion} target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2 hover:text-[var(--accent)]">
                    See the discussion
                  </a>
                </p>
              ) : null}
            </div>
          </article>
        </div>

        <div className="hidden items-center gap-5 border-t border-line px-6 py-3 text-[12px] text-muted sm:flex">
          <span className="flex items-center gap-1.5">
            <Kbd>j</Kbd>
            <Kbd>k</Kbd> next / previous
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>o</Kbd> open
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>s</Kbd> save
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>Esc</Kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}
