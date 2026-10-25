// Reads the facts a page states about itself, before the page is cleaned up: its structured data (JSON-LD,
// the block search engines read) and its link-preview tags. That tells us if a page is a video, a live
// blog or for subscribers only, and some sites (Sky Sports) put the whole article text in there.

import { attr } from "../articleImage";
import { decodeEntities } from "../text";

export interface PageMeta {
  /** Every structured-data type on the page, e.g. ["NewsArticle", "VideoObject"]. */
  types: string[];
  /** The main story object's own type, when there is one. */
  mainType?: string;
  /** Full article text from the structured data (plain text, or sometimes HTML). */
  articleBody?: string;
  headline?: string;
  /** false when the page says it's for subscribers only. */
  free?: boolean;
  ogType?: string;
  ogTitle?: string;
  description?: string;
  /** No article on the page, only a video or a TV episode. */
  isVideo: boolean;
  /** A live blog that keeps changing. */
  isLive: boolean;
}

const ARTICLE_TYPES = /^(Article|NewsArticle|ReportageNewsArticle|AnalysisNewsArticle|OpinionNewsArticle|ReviewNewsArticle|BackgroundNewsArticle|BlogPosting|Report|TechArticle|ScholarlyArticle|SocialMediaPosting|Review)$/;
const VIDEO_TYPES = /^(VideoObject|TVEpisode|Clip|Movie|AudioObject|PodcastEpisode|RadioEpisode)$/;

type Obj = Record<string, unknown>;

function typesOf(o: Obj): string[] {
  const t = o["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string");
}

function collect(value: unknown, out: Obj[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    value.forEach((v) => collect(v, out));
    return;
  }
  const o = value as Obj;
  if (o["@graph"]) collect(o["@graph"], out);
  if (o["@type"]) out.push(o);
}

function isFalse(v: unknown): boolean {
  return v === false || (typeof v === "string" && v.trim().toLowerCase() === "false");
}

function metaContent(html: string, names: string[]): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, "property") ?? attr(tag, "name"))?.toLowerCase();
    if (key && names.includes(key)) {
      const content = attr(tag, "content")?.trim();
      if (content) return decodeEntities(content);
    }
  }
  return undefined;
}

export function readMeta(html: string): PageMeta {
  const objects: Obj[] = [];
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collect(JSON.parse(m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, "")), objects);
    } catch {
      // a broken block on the page: skip it
    }
  }
  const types = objects.flatMap(typesOf);
  const articles = objects.filter((o) => typesOf(o).some((t) => ARTICLE_TYPES.test(t)));
  const live = objects.find((o) => typesOf(o).includes("LiveBlogPosting"));
  const main = articles[0] ?? live ?? objects.find((o) => typesOf(o).some((t) => VIDEO_TYPES.test(t)));

  // The longest article text, if a site gives several copies.
  const bodies = articles.map((o) => o.articleBody).filter((b): b is string => typeof b === "string");
  const articleBody = bodies.sort((a, b) => b.length - a.length)[0];

  const ogType = metaContent(html, ["og:type"])?.toLowerCase();
  const headline = typeof main?.headline === "string" ? decodeEntities(main.headline) : undefined;
  return {
    types,
    mainType: main ? typesOf(main)[0] : undefined,
    articleBody,
    headline,
    free: main && (isFalse(main.isAccessibleForFree) || articles.some((o) => isFalse(o.isAccessibleForFree))) ? false : undefined,
    ogType,
    ogTitle: metaContent(html, ["og:title", "twitter:title"]),
    description: metaContent(html, ["og:description", "description", "twitter:description"]),
    // Only a video page when there's no article on it at all: Sky and Al Jazeera articles also list the videos they embed.
    isVideo: articles.length === 0 && !live && (types.some((t) => VIDEO_TYPES.test(t)) || !!ogType?.startsWith("video")),
    isLive: !!live && articles.length === 0,
  };
}
