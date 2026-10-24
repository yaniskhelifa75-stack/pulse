"use client";

import { useState } from "react";
import { timeAgo } from "@/lib/format";
import { accentStyle } from "@/lib/sections";
import type { NewsItem, XPost, XResponse } from "@/lib/types";
import { AlertIcon, KeyIcon } from "./Icons";
import { SaveButton, StoryLink } from "./NewsList";
import { useOpenReader } from "./Reader";

/** Turn an X post into the same shape as a news item, so it can be saved, searched and read in the reader. */
export function xPostToItem(p: XPost): NewsItem {
  return {
    id: `x-${p.id}`,
    title: p.text,
    link: p.link,
    source: `@${p.handle}`,
    section: "x",
    publishedAt: p.createdAt,
    summary: p.topic,
  };
}

function Notice({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rise relative overflow-hidden rounded-[18px] border border-x/35 bg-[color-mix(in_srgb,var(--color-x)_7%,var(--color-surface))] p-5" style={accentStyle("x")}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-x/70 shadow-[0_0_14px_var(--color-x)]" />
      <div className="flex items-start gap-4">
        <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl border border-x/40 bg-x/10 text-x shadow-[0_0_18px_-6px_var(--color-x)]">{icon}</span>
        <div className="min-w-0 text-[14.5px] leading-relaxed text-muted">{children}</div>
      </div>
    </div>
  );
}

export function XPlaceholder({ compact = false }: { compact?: boolean }) {
  return (
    <Notice icon={<KeyIcon className="size-5" />}>
      <p className="font-semibold text-ink">Not connected yet: an X API key is needed</p>
      <p className="mt-1">
        X doesn&apos;t offer a free way to read posts. This section starts working as soon as an X API bearer token is added to the{" "}
        <code className="rounded bg-surface-3 px-1 py-0.5 font-mono text-[12.5px] text-ink">.env</code> file. No posts are shown until then.
      </p>
      {!compact ? (
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>
            Get a bearer token from{" "}
            <a className="text-ink underline underline-offset-2" href="https://developer.x.com" target="_blank" rel="noopener noreferrer">
              developer.x.com
            </a>{" "}
            (reading posts needs the paid Basic plan or higher).
          </li>
          <li>
            Put it in the <code className="font-mono text-[12.5px] text-ink">.env</code> file as{" "}
            <code className="font-mono text-[12.5px] text-ink">X_BEARER_TOKEN=...</code> (see <code className="font-mono text-[12.5px] text-ink">.env.example</code>).
          </li>
          <li>Restart Pulse. Posts for football, AI, markets, world and gaming will appear here.</li>
        </ol>
      ) : null}
    </Notice>
  );
}

export function XFeed({
  data,
  now,
  isSaved,
  onToggleSave,
  query,
  limit,
}: {
  data: XResponse | null;
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
  query: string;
  limit?: number;
}) {
  const [topic, setTopic] = useState("all");
  const open = useOpenReader();
  if (!data) return <div className="shimmer h-28 rounded-[18px]" aria-hidden />;
  if (!data.configured) return <XPlaceholder compact={limit !== undefined} />;

  const q = query.trim().toLowerCase();
  let posts = data.posts.filter((p) => topic === "all" || p.topic === topic);
  if (q) posts = posts.filter((p) => `${p.text} ${p.author} ${p.handle}`.toLowerCase().includes(q));
  if (limit) posts = posts.slice(0, limit);
  const items = posts.map(xPostToItem);

  return (
    <div style={accentStyle("x")}>
      {limit === undefined && data.posts.length > 0 ? (
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter X posts by topic">
          {["all", ...data.topics.map((t) => t.label)].map((t) => (
            <button key={t} type="button" onClick={() => setTopic(t)} aria-pressed={topic === t} className="pill">
              {t === "all" ? "All topics" : t}
            </button>
          ))}
        </div>
      ) : null}
      {data.error ? (
        <div className="mb-4">
          <Notice icon={<AlertIcon className="size-5" />}>
            <p className="font-semibold text-ink">X isn&apos;t sending posts right now</p>
            <p className="mt-1">{data.error}</p>
          </Notice>
        </div>
      ) : null}
      {posts.length === 0 ? (
        data.error ? null : <p className="py-3 text-[14px] text-muted">No posts to show.</p>
      ) : (
        <div className={`grid grid-cols-1 gap-4 ${limit ? "md:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3"}`}>
          {posts.map((p, i) => {
            const item = items[i];
            return (
              <article
                key={p.id}
                data-story-id={item.id}
                className="card rise flex flex-col gap-3 p-4 sm:p-5"
                style={accentStyle("x", { ["--i" as string]: Math.min(i, 10) })}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-x/15 font-display text-[15px] font-semibold text-x">
                      {(p.author.match(/[A-Za-z0-9]/)?.[0] ?? "@").toUpperCase()}
                    </span>
                    <div className="min-w-0 text-[13px]">
                      <div className="truncate font-semibold text-ink">{p.author}</div>
                      <div className="truncate text-muted">
                        @{p.handle} · {timeAgo(p.createdAt, now)}
                      </div>
                    </div>
                  </div>
                  <SaveButton item={item} saved={isSaved(item.id)} onToggleSave={onToggleSave} className="-mr-2" />
                </div>
                <p className="line-clamp-5 whitespace-pre-line text-[15px] leading-relaxed text-ink">
                  <StoryLink item={item} onOpen={() => open(items, i)} />
                </p>
                <span className="chip self-start">{p.topic}</span>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
