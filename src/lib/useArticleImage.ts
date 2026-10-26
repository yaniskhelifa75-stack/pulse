"use client";

// For stories whose feed has no picture: asks the server for the article's main photo, so the card
// can show it instead of the neon letter tile. Each article is looked up once per page visit.

import { useEffect, useState } from "react";
import { isApiOnly } from "./linkKinds";
import type { NewsItem } from "./types";

const known = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();

function lookup(link: string): Promise<string | null> {
  if (known.has(link)) return Promise.resolve(known.get(link) ?? null);
  let p = pending.get(link);
  if (!p) {
    p = fetch(`/api/article-image?url=${encodeURIComponent(link)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ image: string | null }>) : { image: null }))
      .then(({ image }) => {
        known.set(link, image);
        return image;
      })
      // A network hiccup isn't remembered, so the next card or refresh tries again.
      .catch(() => null)
      .finally(() => pending.delete(link));
    pending.set(link, p);
  }
  return p;
}

/** The article's photo when the feed didn't give one; undefined while looking or if there is none. */
export function useArticleImage(item: NewsItem): string | undefined {
  // The Guardian's and GitHub's pages are never downloaded, and posts, videos, podcasts and releases have no
  // article page to look in, so there's nothing to look up for those.
  const wanted = !item.image && !item.kind && !isApiOnly(item.link);
  const [found, setFound] = useState<{ link: string; image: string | null } | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void lookup(item.link).then((image) => {
      if (live) setFound({ link: item.link, image });
    });
    return () => {
      live = false;
    };
  }, [wanted, item.link]);

  if (!wanted) return undefined;
  if (found?.link === item.link) return found.image ?? undefined;
  return known.get(item.link) ?? undefined;
}
