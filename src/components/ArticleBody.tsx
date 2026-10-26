"use client";

// The article inside the reader: an "In brief" box with the key points, the reading time, then the story
// itself (the first few paragraphs, with "Read the full story" for the rest). While it loads you see the
// feed's summary and placeholder bars. When a story can't be shown (a video, a subscriber-only site...),
// you get the feed's summary and a short note saying why.
// Things that aren't plain articles get their own view:
// - a post (Fabrizio Romano on Telegram, Bluesky): the whole post; when it links to a story, that story under it
//   (or the "for subscribers" / "doesn't let apps read it" note, for The Athletic, Bloomberg, Reuters...);
// - a GitHub repository: its details, then "In brief" and the README, read through GitHub's API;
// - release notes: the list of changes; a podcast episode: a player and its description; a video: its description.
// Article text is always shown as plain text, never as the publisher's HTML.

import { useRef, useState, type ReactNode, type RefObject } from "react";
import { sameText, textBlocks } from "@/lib/plainText";
import { publisherName, readsArticle } from "@/lib/stories";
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
  limited: {
    icon: "alert",
    title: (src) => `${src}'s free limit is used up for now`,
    text: (src) => `Without a key, ${src} lets Pulse ask 60 times an hour. It works again within the hour (or add a GITHUB_TOKEN to .env).`,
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

/** For a post that links to a story the reader can't show: say so, and point to the post above instead of a summary. */
const POST_NOTES: Partial<Record<UnavailableReason, (src: string) => string>> = {
  paywall: (src) => `${src} keeps this story for subscribers, so Pulse shows the post about it instead.`,
  blocked: (src) => `${src} doesn't let apps read its articles, so Pulse shows its post about it instead.`,
};

function Note({ reason, source, link, onRetry, fromPost }: { reason: UnavailableReason; source: string; link: string; onRetry: () => void; fromPost?: boolean }) {
  const n = NOTES[reason];
  const text = (fromPost && POST_NOTES[reason]?.(source)) || n.text(source);
  const Icon = n.icon === "play" ? PlayIcon : n.icon === "lock" ? LockIcon : n.icon === "key" ? KeyIcon : AlertIcon;
  return (
    <div className="article-note" role="status">
      <span className="article-note__icon" aria-hidden>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-ink">{n.title(source)}</p>
        <p>{text}</p>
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
  switch (item.kind) {
    case "post":
      return <PostView item={item} />;
    case "repo":
      return <RepoView item={item} />;
    case "release":
      return item.body ? <StoryText blocks={textBlocks(item.body)} label="Show all the changes" /> : <p className="text-[15px] text-muted">These release notes are empty.</p>;
    case "podcast":
      return <PodcastView item={item} />;
    case "video":
      return item.body ? <PlainText text={item.body} /> : null;
    default:
      return <ArticleFlow item={item} />;
  }
}

/** Plain text with its paragraphs and line breaks (posts, descriptions). */
export function PlainText({ text, skipFirst }: { text: string; skipFirst?: string }) {
  let blocks = textBlocks(text);
  // The first paragraph is already the headline: don't show it twice.
  if (skipFirst && blocks[0] && sameText(blocks[0].text.replace(/\s+/g, " "), skipFirst)) blocks = blocks.slice(1);
  if (blocks.length === 0) return null;
  return (
    <div className="story space-y-0 whitespace-pre-line">
      <Blocks blocks={blocks} />
    </div>
  );
}

/** A post: all of it, and the story it links to (if any) under it. */
function PostView({ item }: { item: NewsItem }) {
  const linked = readsArticle(item);
  const summaryIsPost = !!item.summary && !!item.body && sameText(item.body.replace(/\s+/g, " "), item.summary);
  return (
    <div className="space-y-6">
      {item.body ? <PlainText text={item.body} skipFirst={item.title} /> : null}
      {linked ? (
        <section aria-label="The story this post links to" className="space-y-4 border-t border-line pt-5">
          <h3 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">The story it links to</h3>
          <ArticleFlow item={item} showSummary={!summaryIsPost} fromPost />
        </section>
      ) : null}
    </div>
  );
}

function RepoView({ item }: { item: NewsItem }) {
  const r = item.repo;
  return (
    <div className="space-y-6">
      <div className="repo-card">
        {/* The repo's name, unless it's already the headline (Show HN and the awesome list name the project instead). */}
        {r && r.fullName !== item.title ? <p className="mb-2 font-mono text-[14px] text-ink">{r.fullName}</p> : null}
        {item.summary && !item.summary.includes(" points · ") ? <p className="text-[15.5px] leading-relaxed text-ink/85">{item.summary}</p> : null}
        <RepoFacts item={item} className="mt-3" />
        {r?.topics?.length ? (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Topics">
            {r.topics.map((t) => (
              <li key={t} className="chip">
                {t}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <ArticleFlow item={item} showSummary={false} briefCaption="Key sentences picked from the README automatically" readme />
    </div>
  );
}

/** How old a repository is: "new today", "1 day old", "11 days old", "3 weeks old"... */
function ageText(iso: string, now: number): string {
  const days = Math.floor((now - Date.parse(iso)) / 86_400_000);
  if (!Number.isFinite(days)) return "";
  if (days < 1) return "new today";
  if (days < 21) return `${days} ${days === 1 ? "day" : "days"} old`;
  if (days < 60) return `${Math.floor(days / 7)} weeks old`;
  return `${Math.floor(days / 30)} months old`;
}

/** "★ 2,786 · Python · 10 days old" for a repository. */
export function RepoFacts({ item, className = "" }: { item: NewsItem; className?: string }) {
  const r = item.repo;
  if (!r || (r.stars === undefined && !r.language && !r.createdAt)) return null;
  const age = r.createdAt ? ageText(r.createdAt, Date.now()) : "";
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted ${className}`}>
      {r.stars !== undefined ? (
        <span className="font-semibold text-ink/90">
          <span aria-hidden className="text-banking">★ </span>
          {r.stars.toLocaleString("en-GB")}
          <span className="sr-only"> stars</span>
        </span>
      ) : null}
      {r.language ? <span>{r.language}</span> : null}
      {age ? <span>{age}</span> : null}
    </p>
  );
}

function PodcastView({ item }: { item: NewsItem }) {
  return (
    <div className="space-y-5">
      {item.audio ? (
        // The episode's own audio file from the podcast's feed, played by the browser. Nothing loads until you press play.
        <audio controls preload="none" src={item.audio} className="w-full" aria-label={`Play ${item.title}`}>
          <a href={item.audio}>Open the audio file</a>
        </audio>
      ) : null}
      {item.body ? <PlainText text={item.body} /> : null}
    </div>
  );
}

/** The article itself, read through /api/article (also used for a post's linked story and a repository's README). */
export function ArticleFlow({
  item,
  showSummary = true,
  briefCaption,
  fromPost,
  readme,
}: {
  item: NewsItem;
  showSummary?: boolean;
  briefCaption?: string;
  fromPost?: boolean;
  readme?: boolean;
}) {
  const { article, retry } = useArticle(item.link);
  const source = publisherName(item);
  const summary = showSummary ? item.summary : undefined;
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
    // A README too short to summarise isn't a problem worth a warning.
    if (readme && article.reason === "notext") return <p className="text-[14.5px] text-muted">Its README is too short for key points: open it on GitHub to see it.</p>;
    return (
      <div className="space-y-5">
        {fallback ? <p className="text-[17px] leading-[1.7] text-ink/85">{fallback}</p> : null}
        <Note reason={article.reason} source={source} link={item.link} onRetry={retry} fromPost={fromPost} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {standfirst}
      <InBrief points={article.keyPoints} caption={briefCaption} />
      <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-muted">
        {article.minutes} min read
      </p>
      <StoryText blocks={article.blocks} label={readme ? "Read the whole README" : undefined} />
    </div>
  );
}
