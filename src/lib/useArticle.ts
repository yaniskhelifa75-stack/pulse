"use client";

// Asks the server for a story's text and key points, so the reader can show the article inside Pulse.
// Each article is fetched once per page visit (the same way useArticleImage.ts works), and the next and
// previous stories can be fetched ahead of time, so moving with j / k feels instant.
// Links that can't be read (videos, subscriber-only sites, live pages...) are recognised from the address
// alone and never fetched.

import { useCallback, useEffect, useState } from "react";
import { classifyLink } from "./linkKinds";
import type { ArticleResponse } from "./types";

const known = new Map<string, ArticleResponse>();
const pending = new Map<string, Promise<ArticleResponse>>();

function failed(link: string): ArticleResponse {
  return { status: "unavailable", url: link, reason: "failed" };
}

function load(link: string): Promise<ArticleResponse> {
  const hit = known.get(link);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(link);
  if (!p) {
    p = fetch(`/api/article?url=${encodeURIComponent(link)}`)
      .then((r) => (r.ok ? (r.json() as Promise<ArticleResponse>) : failed(link)))
      .then((res) => {
        // "Couldn't load" isn't remembered, so opening the story again (or Try again) asks again.
        if (!(res.status === "unavailable" && res.reason === "failed")) known.set(link, res);
        return res;
      })
      .catch(() => failed(link))
      .finally(() => pending.delete(link));
    pending.set(link, p);
  }
  return p;
}

/** The answer straight away, without asking the server, when the address alone says it can't be read. */
function instant(link: string): ArticleResponse | undefined {
  const kind = classifyLink(link);
  if (kind !== "article") return { status: "unavailable", url: link, reason: kind };
  return known.get(link);
}

/** Fetch a story ahead of time (the reader does this for the next and previous stories). */
export function prefetchArticle(link: string | undefined): void {
  if (!link || instant(link) || pending.has(link)) return;
  void load(link);
}

/** The article for `link`: undefined while loading, then the text or why it can't be shown. */
export function useArticle(link: string | null): { article: ArticleResponse | undefined; retry: () => void } {
  const [found, setFound] = useState<{ link: string; article: ArticleResponse } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!link || instant(link)) return;
    let live = true;
    void load(link).then((article) => {
      if (live) setFound({ link, article }); // ignore answers for a story you've already moved past
    });
    return () => {
      live = false;
    };
  }, [link, attempt]);

  const retry = useCallback(() => {
    setFound(null);
    setAttempt((a) => a + 1);
  }, []);

  if (!link) return { article: undefined, retry };
  const now = instant(link);
  if (now) return { article: now, retry };
  return { article: found?.link === link ? found.article : undefined, retry };
}
