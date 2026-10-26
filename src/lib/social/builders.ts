// The AI tab's "builder finds". First what the community built and released: "I built..." posts on Bluesky, Show HN
// projects about AI tools, dev.to write-ups, Product Hunt's AI launches and new open models trending on Hugging Face.
// Then new repos on GitHub, awesome-claude-code's newest additions, Claude Code releases, Simon Willison's notes and
// Latent Space's AI News. See src/lib/sources.ts.

import { fetchJson } from "../http";
import { normalizeUrl } from "../safeUrl";
import { BUILDER_SOURCES } from "../sources";
import { decodeEntities } from "../text";
import type { BuildersResponse, NewsItem } from "../types";
import { postToItem, searchTopPosts, type BskyPost } from "./bluesky";
import { feedItems } from "./feeds";
import { awesomeAdditions, newRepos, releases, repoFromUrl } from "./github";
import { keep } from "./keep";
import { newestFirst, sourceStatus } from "./trustedItems";
import { TTL } from "./ttl";

interface HnHit {
  objectID: string;
  title?: string;
  url?: string | null;
  points?: number;
  num_comments?: number;
  created_at?: string;
}

/** Only projects whose title is about AI tools. */
const AI_TITLE = /\b(mcp|claude|agents?|llms?|ai|gpt|codex|gemini)\b/i;

/**
 * Show HN posts from the last 7 days with 10+ points, about AI tools, most points first. Hacker News' Algolia API;
 * the ">" in the filters stays written as %3E (a plain ">" gets a 400 error).
 */
async function showHn(max = 10): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { query, days, minPoints } = BUILDER_SOURCES.showHn;
  const { value, stale } = await keep("hn:showhn", TTL.hn, async () => {
    const since = Math.floor(Date.now() / 1000) - days * 86_400;
    const q = encodeURIComponent(query);
    const url =
      `https://hn.algolia.com/api/v1/search?tags=show_hn&numericFilters=created_at_i%3E${since},points%3E%3D${minPoints}` +
      `&query=${q}&optionalWords=${q}&hitsPerPage=50`;
    const d = await fetchJson<{ hits?: HnHit[] }>(url);
    return (d.hits ?? [])
      .filter((h) => h.title && AI_TITLE.test(h.title))
      .sort((a, b) => (b.points ?? 0) - (a.points ?? 0))
      .map((h): NewsItem => {
        const discussion = `https://news.ycombinator.com/item?id=${h.objectID}`;
        let link = discussion;
        try {
          const u = new URL(h.url ?? "");
          if (u.protocol === "https:" || u.protocol === "http:") link = u.toString();
        } catch {
          // no product link: the discussion it is
        }
        const repo = repoFromUrl(link);
        return {
          id: `hn-${h.objectID}`,
          title: decodeEntities(h.title!.replace(/^Show HN:\s*/i, "")),
          link,
          source: "Show HN",
          section: "ai",
          publishedAt: h.created_at ?? null,
          summary: `${h.points ?? 0} points · ${h.num_comments ?? 0} comments on Hacker News`,
          ...(repo ? { kind: "repo" as const, repo: { fullName: repo } } : {}),
          links: [...(link !== discussion ? [{ label: "Open the project", url: link }] : []), { label: "See the discussion", url: discussion }],
        };
      });
  });
  return { items: value.slice(0, max), stale };
}

/** Simon Willison's three tag feeds, merged, newest first, each post once. */
async function simon(max = 8): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { urls, name } = BUILDER_SOURCES.simon;
  const results = await Promise.allSettled(urls.map((url) => feedItems(url, { source: name, section: "ai", max: 12, keepText: true })));
  const ok = results.filter((r): r is PromiseFulfilledResult<{ items: NewsItem[]; stale: boolean }> => r.status === "fulfilled");
  if (ok.length === 0) throw (results[0] as PromiseRejectedResult).reason;
  const seen = new Set<string>();
  const items = newestFirst(ok.flatMap((r) => r.value.items)).filter((it) => {
    const key = normalizeUrl(it.link);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { items: items.slice(0, max), stale: ok.some((r) => r.value.stale) };
}

/** Someone saying they made something ("I built", "we just shipped", "I open-sourced"), not quoting the phrase. */
const MADE_IT = /\b(i|we)\s+(just\s+|finally\s+)?(built|made|shipped|launched|released|open[- ]sourced|created)\b/i;

/** Bluesky posts of people showing what they built with AI this week, most-liked first, one per person. */
async function builtPosts(max = 10): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { queries, days, minLikes } = BUILDER_SOURCES.builtPosts;
  const since = new Date(Math.floor((Date.now() - days * 86_400_000) / 3_600_000) * 3_600_000).toISOString();
  const results = await Promise.allSettled(queries.map((q) => searchTopPosts(q, since, 40)));
  const ok = results.filter((r): r is PromiseFulfilledResult<{ posts: BskyPost[]; stale: boolean }> => r.status === "fulfilled");
  if (ok.length === 0) throw (results[0] as PromiseRejectedResult).reason;
  const byUri = new Map<string, BskyPost>();
  for (const r of ok) for (const p of r.value.posts) byUri.set(p.uri, p);
  const authors = new Set<string>();
  const items: NewsItem[] = [];
  for (const p of [...byUri.values()].sort((x, y) => (y.likeCount ?? 0) - (x.likeCount ?? 0))) {
    // Leave out quoted phrases ('a post starting with "I built"') before looking for "I built", which must come early
    // (the post is about what they made, not a reply that mentions it at the end).
    const text = (p.record.text ?? "").replace(/["“”][^"“”]*["“”]/g, " ").slice(0, 200);
    if ((p.likeCount ?? 0) < minLikes || !MADE_IT.test(text) || authors.has(p.author.did)) continue;
    const item = postToItem(p, { section: "ai", title: "post", withStats: true });
    if (!item) continue;
    authors.add(p.author.did);
    items.push(item);
    if (items.length >= max) break;
  }
  return { items, stale: ok.some((r) => r.value.stale) };
}

/** dev.to write-ups tagged claude or mcp, newest first, each once. */
async function devto(max = 10): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { urls, name } = BUILDER_SOURCES.devto;
  const results = await Promise.allSettled(urls.map((url) => feedItems(url, { source: name, section: "ai", max: 12 })));
  const ok = results.filter((r): r is PromiseFulfilledResult<{ items: NewsItem[]; stale: boolean }> => r.status === "fulfilled");
  if (ok.length === 0) throw (results[0] as PromiseRejectedResult).reason;
  const seen = new Set<string>();
  const items = newestFirst(ok.flatMap((r) => r.value.items)).filter((it) => {
    const key = normalizeUrl(it.link);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { items: items.slice(0, max), stale: ok.some((r) => r.value.stale) };
}

/** Product Hunt's newest AI launches: the name, then the maker's one-line pitch. */
async function productHunt(max = 12): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { url, name } = BUILDER_SOURCES.productHunt;
  const { items, stale } = await feedItems(url, { source: name, section: "ai", max: 30, summaryFromHtml: true });
  return {
    items: items.slice(0, max).map((it) => ({ ...it, summary: it.summary?.replace(/\s*Discussion\s*\|\s*Link\s*$/i, "").trim() || undefined })),
    stale,
  };
}

interface HfModel {
  id: string;
  likes?: number;
  downloads?: number;
  createdAt?: string;
  pipeline_tag?: string;
}

/** Words for Hugging Face's task tags ("text-generation" -> "Text generation"). */
function taskName(tag: string | undefined): string | undefined {
  if (!tag) return undefined;
  const t = tag.replace(/-/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Things Pulse leaves out of "New open models" (some trending uploads are adult or face-swap tools). */
const NOT_FOR_PULSE = /uncensored|nsfw|nude|naked|porn|lewd|hentai|face.?swap|undress|abliterat/i;

/** New open models trending on Hugging Face (first published in the last 30 days), most trending first. */
async function hfModels(max = 9): Promise<{ items: NewsItem[]; stale: boolean }> {
  const { days } = BUILDER_SOURCES.hfModels;
  const { value, stale } = await keep("hf:models:trending", TTL.huggingface, () =>
    fetchJson<HfModel[]>("https://huggingface.co/api/models?sort=trendingScore&direction=-1&limit=60"),
  );
  const since = Date.now() - days * 86_400_000;
  const items = value
    .filter((m) => m.id && !NOT_FOR_PULSE.test(m.id) && m.createdAt && Date.parse(m.createdAt) >= since)
    .slice(0, max)
    .map((m): NewsItem => {
      const [org, model] = m.id.includes("/") ? [m.id.split("/")[0], m.id.split("/").slice(1).join("/")] : [undefined, m.id];
      const task = taskName(m.pipeline_tag);
      return {
        id: `hf-${m.id}`,
        title: model,
        link: `https://huggingface.co/${m.id}`,
        source: "Hugging Face",
        section: "ai",
        publishedAt: m.createdAt ?? null,
        summary: [org ? `By ${org}` : null, `${(m.likes ?? 0).toLocaleString("en-GB")} likes`, m.downloads ? `${m.downloads.toLocaleString("en-GB")} downloads` : null]
          .filter(Boolean)
          .join(" · "),
        ...(task ? { tag: task } : {}),
      };
    });
  return { items, stale };
}

export async function getBuilders(): Promise<BuildersResponse> {
  const b = BUILDER_SOURCES;
  const [built, dev, ph, models, github, skills, rel, hn, sw, latent] = await Promise.allSettled([
    builtPosts(),
    devto(),
    productHunt(),
    hfModels(),
    newRepos(),
    awesomeAdditions(),
    releases(),
    showHn(),
    simon(),
    feedItems(b.latent.url, { source: b.latent.name, section: "ai", max: 8 }),
  ]);
  const items = (r: PromiseSettledResult<{ items: NewsItem[] }>) => (r.status === "fulfilled" ? r.value.items : []);
  return {
    fetchedAt: new Date().toISOString(),
    builtPosts: items(built),
    devto: items(dev),
    productHunt: items(ph),
    models: items(models),
    github: items(github),
    skills: items(skills),
    releases: items(rel),
    showHn: items(hn),
    simon: items(sw),
    latent: items(latent),
    sources: [
      sourceStatus({ id: "bluesky-built", name: `${b.builtPosts.name}: "I built..."`, homepage: "https://bsky.app/search?q=built%20with%20Claude", why: b.builtPosts.why }, built),
      sourceStatus({ id: "devto", name: b.devto.name, homepage: b.devto.homepage, why: b.devto.why }, dev),
      sourceStatus({ id: "product-hunt", name: b.productHunt.name, homepage: b.productHunt.homepage, why: b.productHunt.why }, ph),
      sourceStatus({ id: "hf-models", name: b.hfModels.name, homepage: b.hfModels.homepage, why: b.hfModels.why }, models),
      sourceStatus({ id: "github-new", name: b.github.name, homepage: "https://github.com/topics/mcp", why: b.github.why }, github),
      sourceStatus({ id: "awesome-claude-code", name: b.skills.name, homepage: `https://github.com/${b.skills.repo}`, why: b.skills.why }, skills),
      sourceStatus({ id: "claude-code-releases", name: b.releases.name, homepage: `https://github.com/${b.releases.repo}/releases`, why: b.releases.why }, rel),
      sourceStatus({ id: "show-hn", name: b.showHn.name, homepage: "https://news.ycombinator.com/show", why: b.showHn.why }, hn),
      sourceStatus({ id: "simon-willison", name: b.simon.name, homepage: b.simon.homepage, why: b.simon.why }, sw),
      sourceStatus({ id: "latent-space", name: b.latent.name, homepage: b.latent.homepage, why: b.latent.why }, latent),
    ],
  };
}
