"use client";

// The article inside the reader: an "In brief" box with the key points, the reading time, then the story
// itself (the first few paragraphs, with "Read the full story" for the rest). While it loads you see the
// feed's summary and placeholder bars. When a story can't be shown (a video, a subscriber-only site...),
// you get the feed's summary and a short note saying why.
// Article text is always shown as plain text, never as the publisher's HTML.

import { useRef, useState, type ReactNode, type RefObject } from "react";
import { publisherName } from "@/lib/stories";
import type { ArticleBlock, NewsItem, UnavailableReason } from "@/lib/types";
import { useArticle } from "@/lib/useArticle";
import { AlertIcon, ChevronDownIcon, ExternalIcon, KeyIcon, LockIcon, PlayIcon } from "./Icons";

const PREVIEW_BLOCKS = 5;

function norm(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** The key points box. Also used for match reports. */
export function InBrief({ points, caption = "Key sentences picked from the article automatically" }: { points: string[]; caption?: string }) {
  if (points.length === 0) return null;
  return (
    <section className="brief" aria-labelledby="brief-heading">
      <h3 id="brief-heading" className="brief__title">
        In brief
      </h3>
      <ul className="brief__list">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <p className="brief__caption">{caption}</p>
    </section>
  );
}

/** Paragraphs, subheadings, quotes and lists, as plain text. Lists are put back together. */
function Blocks({ blocks, focusIndex, focusRef }: { blocks: ArticleBlock[]; focusIndex?: number; focusRef?: RefObject<HTMLElement | null> }) {
  // The block that gets keyboard focus after "Read the full story".
  const grab = (hit: boolean) =>
    hit && focusRef
      ? {
          tabIndex: -1,
          ref: (el: HTMLElement | null) => {
            focusRef.current = el;
          },
        }
      : {};
  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "li") {
      const start = i;
      const items: string[] = [];
      while (i < blocks.length && blocks[i].kind === "li") items.push(blocks[i++].text);
      i--;
      out.push(
        <ul key={start} {...grab(focusIndex !== undefined && focusIndex >= start && focusIndex <= i)}>
          {items.map((t, j) => (
            <li key={j}>{t}</li>
          ))}
        </ul>,
      );
      continue;
    }
    const props = grab(i === focusIndex);
    if (b.kind === "h") out.push(<h3 key={i} {...props}>{b.text}</h3>);
    else if (b.kind === "quote") out.push(<blockquote key={i} {...props}>{b.text}</blockquote>);
    else if (b.kind === "pre") out.push(<pre key={i} {...props}>{b.text}</pre>);
    else out.push(<p key={i} {...props}>{b.text}</p>);
  }
  return <>{out}</>;
}

/** The story text: the first few paragraphs, fading out, and a button for the rest. Also used for match reports. */
export function StoryText({ blocks, label = "Read the full story" }: { blocks: ArticleBlock[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const firstNewRef = useRef<HTMLElement | null>(null);
  const collapsible = blocks.length > PREVIEW_BLOCKS + 2;
  if (!collapsible || open) {
    return (
      <div className="story">
        <Blocks blocks={blocks} focusRef={firstNewRef} focusIndex={open ? PREVIEW_BLOCKS : undefined} />
      </div>
    );
  }
  return (
    <div>
      <div className="story story--clipped">
        <Blocks blocks={blocks.slice(0, PREVIEW_BLOCKS)} />
      </div>
      <button
        type="button"
        className="pill group mt-1 px-4 py-2 text-[14px]"
        aria-expanded={false}
        onClick={() => {
          setOpen(true);
          // Put keyboard focus on the first paragraph that just appeared.
          requestAnimationFrame(() => firstNewRef.current?.focus({ preventScroll: true }));
        }}
      >
        {label}
        <ChevronDownIcon className="size-4 transition-transform duration-300 group-hover:translate-y-0.5" />
      </button>
    </div>
  );
}

function Bar({ className }: { className: string }) {
  return <div className={`shimmer rounded-full ${className}`} />;
}

function LoadingArticle() {
  return (
    <div aria-hidden className="space-y-6">
      <div className="brief space-y-3">
        <Bar className="h-2.5 w-20" />
        <Bar className="h-3.5 w-11/12" />
        <Bar className="h-3.5 w-10/12" />
        <Bar className="h-3.5 w-9/12" />
      </div>
      <div className="space-y-3">
        <Bar className="h-3.5 w-full" />
        <Bar className="h-3.5 w-11/12" />
        <Bar className="h-3.5 w-full" />
        <Bar className="h-3.5 w-7/12" />
      </div>
    </div>
  );
}

const NOTES: Record<UnavailableReason, { icon: "play" | "lock" | "alert" | "key"; title: (src: string) => string; text: (src: string) => string; link?: (src: string) => string }> = {
  video: {
    icon: "play",
    title: () => "This one's a video",
    text: () => "Pulse can't play videos here, so here's what the feed says about it.",
    link: (src) => `Watch it on ${src}`,
  },
  paywall: {
    icon: "lock",
    title: (src) => `For ${src} subscribers`,
    text: (src) => `${src} keeps this story for subscribers, so Pulse only shows the summary from its feed.`,
    link: (src) => `Open it on ${src}`,
  },
  blocked: {
    icon: "lock",
    title: (src) => `${src} doesn't let apps read it`,
    text: () => "So Pulse shows the summary from the feed instead.",
    link: (src) => `Open it on ${src}`,
  },
  live: {
    icon: "play",
    title: () => "This is a live page",
    text: (src) => `It keeps changing through the day, so it's best followed on ${src}.`,
    link: (src) => `Follow it on ${src}`,
  },
  discussion: {
    icon: "alert",
    title: () => "This is a discussion thread",
    text: () => "It's a page of comments on Hacker News rather than an article.",
    link: () => "See the discussion",
  },
  unsupported: {
    icon: "alert",
    title: () => "Not a web article",
    text: () => "This link is a post or a file (like a PDF), so there's no article text to show here.",
    link: (src) => `Open it on ${src}`,
  },
  needskey: {
    icon: "key",
    title: (src) => `Reading ${src} here needs a key`,
    text: (src) => `Pulse reads ${src} only through its official API, which needs the free GUARDIAN_API_KEY in .env. Until then, here's the summary.`,
    link: (src) => `Open it on ${src}`,
  },
  notext: {
    icon: "alert",
    title: () => "No article text found",
    text: () => "Pulse couldn't find the story's text on this page.",
    link: (src) => `Open it on ${src}`,
  },
  failed: {
    icon: "alert",
    title: () => "Couldn't load the article",
    text: () => "The site didn't answer in time. Check your connection, then try again.",
  },
};

function Note({ reason, source, link, onRetry }: { reason: UnavailableReason; source: string; link: string; onRetry: () => void }) {
  const n = NOTES[reason];
  const Icon = n.icon === "play" ? PlayIcon : n.icon === "lock" ? LockIcon : n.icon === "key" ? KeyIcon : AlertIcon;
  return (
    <div className="article-note" role="status">
      <span className="article-note__icon" aria-hidden>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-ink">{n.title(source)}</p>
        <p>{n.text(source)}</p>
        {reason === "failed" ? (
          <button type="button" onClick={onRetry} className="pill mt-2">
            Try again
          </button>
        ) : n.link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 pt-1 font-medium text-ink underline underline-offset-2 hover:text-[var(--accent)]">
            {n.link(source)}
            <ExternalIcon className="size-3.5" />
          </a>
        ) : null}
      </div>
    </div>
  );
}

/** Everything under the headline in the reader. */
export function ArticleView({ item }: { item: NewsItem }) {
  const { article, retry } = useArticle(item.link);
  const source = publisherName(item);
  const summary = item.summary;
  const firstBlock = article?.status === "ok" ? article.blocks[0]?.text : undefined;
  // Many feeds' summary is the article's first sentence: don't show it twice.
  const summaryRepeats = !!summary && !!firstBlock && norm(firstBlock).startsWith(norm(summary).slice(0, 80));
  const standfirst = summary && !summaryRepeats ? <p className="text-[17px] leading-[1.7] text-ink/85">{summary}</p> : null;

  if (!article) {
    return (
      <div className="space-y-6" aria-busy="true">
        {standfirst}
        <p className="sr-only" role="status">
          Loading the article
        </p>
        <LoadingArticle />
      </div>
    );
  }

  if (article.status === "unavailable") {
    const fallback = summary || article.description;
    return (
      <div className="space-y-5">
        {fallback ? <p className="text-[17px] leading-[1.7] text-ink/85">{fallback}</p> : null}
        <Note reason={article.reason} source={source} link={item.link} onRetry={retry} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {standfirst}
      <InBrief points={article.keyPoints} />
      <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-muted">
        {article.minutes} min read
      </p>
      <StoryText blocks={article.blocks} />
    </div>
  );
}
