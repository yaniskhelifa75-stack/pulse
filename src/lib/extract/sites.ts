// A few sources need a nudge to find the article text:
// - TechCrunch, PC Gamer and the BBC: we know which part of their page holds the story.
// - ESPN: its web pages turn automated visits away, but its free public API gives the same story text
//   (ESPN+ stories are marked "premium", and those are left alone).

import { fetchJson } from "../http";

function hostOf(u: URL): string {
  return u.hostname.toLowerCase().replace(/^www\./, "");
}

/** The element that holds the story on sites whose layout we know, or null. */
export function siteContainer(u: URL, doc: Document): Element | null {
  const host = hostOf(u);
  if (host === "techcrunch.com") return doc.querySelector(".wp-block-post-content");
  if (host === "pcgamer.com") return doc.querySelector("#article-body");
  if (host === "bbc.co.uk" || host === "bbc.com") return doc.querySelector("main article") ?? doc.querySelector("article");
  return null;
}

// ---------- ESPN ----------

interface EspnStory {
  type?: string;
  premium?: boolean;
  headline?: string;
  description?: string;
  story?: string;
}

export type EspnResult =
  | { kind: "ok"; html: string; headline?: string }
  | { kind: "video" | "paywall" | "notext"; description?: string };

/** ESPN story pages and match reports, read through ESPN's API. Null when the link isn't one of those. */
export async function espnArticle(u: URL): Promise<EspnResult | null> {
  if (!/^espn\.(com|co\.uk|in|com\.au)$/.test(hostOf(u))) return null;
  const story = u.pathname.match(/\/story\/_\/id\/(\d{5,12})/);
  const report = u.pathname.match(/\/(?:report|match|game|commentary|lineups|matchstats)\/_\/gameId\/(\d{5,12})/);
  let s: EspnStory | undefined;
  if (story) {
    const data = await fetchJson<{ headlines?: EspnStory[] }>(`https://content.core.api.espn.com/v1/sports/news/${story[1]}`, { timeoutMs: 7_000 });
    s = data.headlines?.[0];
  } else if (report) {
    const data = await fetchJson<{ article?: EspnStory }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${report[1]}`, { timeoutMs: 7_000 });
    s = data.article;
  } else {
    return null;
  }
  if (!s) return { kind: "notext" };
  if (s.premium) return { kind: "paywall", description: s.description };
  if (/^(media|video)$/i.test(s.type ?? "")) return { kind: "video", description: s.description };
  if (!s.story) return { kind: "notext", description: s.description };
  return { kind: "ok", html: cleanEspnStory(s.story), headline: s.headline };
}

/** ESPN marks where its videos and photos go with tags like <video1> and <photo2>: drop those, and the "MADRID -- " dateline. */
export function cleanEspnStory(story: string): string {
  return story.replace(/<\/?(?:video|photo|inline|alsosee|embed)\d*\s*\/?>/gi, "").replace(/(<p>\s*)[A-Z][A-Z .,'’-]{2,40}\s--[\s\u00a0]/, "$1");
}
