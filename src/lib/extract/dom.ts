// Turns a web page into plain article text. Steps:
// 1. stripHeavy: throw away scripts, styles, icons and comments (often 70-80% of a page), so reading is fast.
// 2. parseDocument: read the HTML with linkedom, a small and fast HTML reader for servers.
//    (Everything goes through this one function, so a different reader could be swapped in here.)
// 3. toBlocks: walk the article and keep only paragraphs, subheadings, quotes and lists, as plain text.
//    Pictures, captions, adverts, "related stories", share buttons and newsletter boxes are skipped.

import { parseHTML } from "linkedom";
import { cleanText } from "../text";
import type { ArticleBlock } from "../types";

export const MAX_ARTICLE_CHARS = 30_000;

export function stripHeavy(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|noscript|template|iframe|object|canvas)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(link|meta|source|track|input)\b[^>]*>/gi, (m) => (/^<meta/i.test(m) ? m : ""));
}

/** Reads HTML into a document. A piece of HTML (like a feed's article text) is wrapped into a whole page first. */
export function parseDocument(html: string): Document {
  const whole = /<html[\s>]/i.test(html) ? html : `<!doctype html><html><head></head><body>${html}</body></html>`;
  return parseHTML(whole).document as unknown as Document;
}

// ---------- from a document to plain-text blocks ----------

const BLOCK_TAGS = new Set([
  "P", "DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE", "NAV", "FIGURE", "FIGCAPTION",
  "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "UL", "OL", "LI", "PRE", "TABLE", "FORM", "HR", "DL", "DT", "DD",
  "DETAILS", "SUMMARY", "ADDRESS", "FIELDSET", "CENTER", "DIALOG", "MENU",
]);

/** Never part of the story text. */
const SKIP_TAGS = new Set([
  "FIGURE", "FIGCAPTION", "ASIDE", "NAV", "FOOTER", "FORM", "BUTTON", "SELECT", "INPUT", "TEXTAREA", "LABEL", "TABLE",
  "SCRIPT", "STYLE", "NOSCRIPT", "SVG", "IFRAME", "VIDEO", "AUDIO", "PICTURE", "IMG", "OBJECT", "EMBED", "CANVAS",
  "TEMPLATE", "DIALOG", "MENU", "SUMMARY",
]);

/** Class names, ids and labels that mark adverts, promos, captions, bylines and other page furniture. */
const SKIP_NAMES =
  /(^|[\s_:-])(ad|ads|adslot|advert|advertisement|sponsored|promo|promos|promotion|related|recommended|recirc|newsletter|subscribe|signup|caption|credit|credits|share|sharing|social|byline|bylines|author-bio|bio|tags|tag-list|breadcrumbs?|comments?|outbrain|taboola|cta|jw-player|video-player|player|twitter-tweet|instagram-media|tiktok-embed|read-more|more-stories|most-read|sidebar|toolbar|popup|modal|paywall|inline-ad|affiliate|disclaimer|links-block|topic-list|carousel|gallery|product|products|deals?|quiz|kwizly|widget|hawk)([\s_:-]|$)/i;

const HEADING = /^H[2-6]$/;

type El = Element;

/** Inside a sentence only clearly invisible or non-text things are left out (a class name alone could drop words). */
function skipInline(el: El): boolean {
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") return true;
  return /display\s*:\s*none/i.test(el.getAttribute("style") ?? "");
}

function skipElement(el: El): boolean {
  if (skipInline(el)) return true;
  const names = `${el.getAttribute("class") ?? ""} ${el.getAttribute("id") ?? ""} ${el.getAttribute("data-component") ?? ""} ${el.getAttribute("data-testid") ?? ""} ${el.getAttribute("role") ?? ""}`;
  if (/(^|\s)(complementary|navigation|banner|contentinfo|dialog)(\s|$)/.test(el.getAttribute("role") ?? "")) return true;
  return SKIP_NAMES.test(names);
}

/** An element's text, leaving out anything skipped inside it. Line breaks become "\n". */
function textOf(el: El): string {
  let out = "";
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 3) out += (n as Text).data;
    else if (n.nodeType === 1) {
      const c = n as El;
      if (c.tagName === "BR") out += "\n";
      else if (BLOCK_TAGS.has(c.tagName)) out += skipElement(c) ? " " : ` ${textOf(c)} `;
      else if (!skipInline(c)) out += textOf(c);
    }
  }
  return out;
}

/** How much of an element's text is links. Lists of links are "related stories" or "watch on our app" boxes. */
function linkDensity(el: El): number {
  const all = cleanText(textOf(el)).length;
  if (!all) return 0;
  let linked = 0;
  for (const a of Array.from(el.querySelectorAll("a"))) linked += cleanText(textOf(a)).length;
  return linked / all;
}

/** Lines that are page furniture, not story: "Advertisement", "Image source, Getty", "Published 3 hours ago"... */
const BOILERPLATE_START =
  /^(advertisement|sponsored|read more|read next|related( articles| stories| topics)?|more on this story|more:|watch:|listen:|read:|also read|recommended|sign up|subscribe|follow us|click here|image (credit|source|caption)|photo:|picture:|credit:|getty images|share this|copy link|published|updated:?|last updated|this article (was|is|first)|thanks for reading|by subscribing|download the|enable javascript|you can contact|mentioned in this article|follow topics and authors|most read|top stories|editor'?s note:|©|copyright|techcrunch event|save up to|register now|get the latest|join our|listen to|watch the|follow .{2,40} on bbc sounds)/i;
const BOILERPLATE_ANYWHERE =
  /(all rights reserved|sign up (for|to) (our|the)|newsletters?\b.{0,40}(inbox|sign up|subscribe)|subscribe to (our|the)|follow (him|her|them|us) on|give (him|her|them) a follow|you can contact or verify|is a (freelance|staff|senior|contributing) (writer|reporter|editor)|bsky\.social|enable cookies|javascript is (disabled|required)|affiliate commission|we may earn)/i;

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

class BlockList {
  blocks: ArticleBlock[] = [];
  private seen = new Set<string>();
  private chars = 0;

  get full(): boolean {
    return this.chars >= MAX_ARTICLE_CHARS;
  }

  add(kind: ArticleBlock["kind"], raw: string): void {
    if (this.full) return;
    const parts = kind === "pre" ? [raw] : raw.split(/\n\s*\n/);
    for (const part of parts) {
      const text = kind === "pre" ? part.replace(/^\s*\n|\s+$/g, "") : cleanText(part);
      if (!text || !this.keep(kind, text)) continue;
      const key = normKey(text);
      if (!key || this.seen.has(key)) continue;
      this.seen.add(key);
      this.blocks.push({ kind, text });
      this.chars += text.length;
    }
  }

  private keep(kind: ArticleBlock["kind"], text: string): boolean {
    if (kind === "pre") return text.length >= 8;
    if (kind === "h") return text.length >= 2 && text.length <= 140 && !BOILERPLATE_START.test(text) && !/^(comments?|share|advertisement|related|latest|follow)\b/i.test(text);
    if (BOILERPLATE_START.test(text)) return false;
    if (text.length < 260 && BOILERPLATE_ANYWHERE.test(text)) return false;
    if (kind === "li") return text.length >= 12;
    // Very short lines without a full stop are labels or links ("Advertisement", "No posts", "Image: Microsoft").
    if (text.length < 30 && !/[.!?"”’)]$/.test(text)) return false;
    return /[\p{L}\p{N}]/u.test(text);
  }

  /** Tidy the end: a subheading with nothing after it, or a short label like "Pre-match and post-match content". */
  finish(): ArticleBlock[] {
    for (;;) {
      const last = this.blocks[this.blocks.length - 1];
      if (!last || !(last.kind === "h" || (last.text.length < 80 && !/[.!?"”’)]$/.test(last.text)))) break;
      this.blocks.pop();
    }
    return this.blocks;
  }
}

function walk(el: El, list: BlockList, isRoot: boolean): void {
  let inline = "";
  const flush = () => {
    if (inline.trim()) list.add("p", inline);
    inline = "";
  };
  for (const n of Array.from(el.childNodes)) {
    if (list.full) break;
    if (n.nodeType === 3) {
      inline += (n as Text).data;
      continue;
    }
    if (n.nodeType !== 1) continue;
    const c = n as El;
    const tag = c.tagName;
    if (tag === "BR") {
      inline += "\n";
      continue;
    }
    if (!BLOCK_TAGS.has(tag)) {
      if (!skipInline(c)) inline += textOf(c);
      continue;
    }
    flush();
    if (skipElement(c)) continue;
    if (tag === "HEADER" && !isRoot) continue; // the article's own headline and byline: the reader shows those already
    if (tag === "H1") continue;
    if (tag === "P") {
      // A paragraph that is mostly links is a "see also" box, not story text.
      const links = linkDensity(c);
      if (!(links > 0.8 || (links > 0.5 && cleanText(textOf(c)).length < 160))) list.add("p", textOf(c));
    }
    else if (HEADING.test(tag)) list.add("h", textOf(c));
    else if (tag === "BLOCKQUOTE") list.add("quote", textOf(c).replace(/\n/g, " "));
    else if (tag === "PRE") list.add("pre", c.textContent ?? "");
    else if (tag === "UL" || tag === "OL") {
      if (linkDensity(c) >= 0.5) continue; // a list of links
      for (const li of Array.from(c.children)) {
        if (li.tagName !== "LI" || skipElement(li)) continue;
        if (Array.from(li.children).some((x) => x.tagName === "P" || x.tagName === "DIV")) walk(li, list, false);
        else list.add("li", textOf(li).replace(/\n/g, " "));
      }
    } else if (tag === "HR") continue;
    else walk(c, list, false);
  }
  flush();
}

/** The story inside `root` as plain-text blocks (at most 30,000 characters). */
export function toBlocks(root: Element): ArticleBlock[] {
  const list = new BlockList();
  walk(root, list, true);
  return list.finish();
}

/** Structured-data article text (plain text with line breaks, or HTML) as blocks. */
export function textToBlocks(body: string): ArticleBlock[] {
  if (/<p[\s>]/i.test(body)) return toBlocks(parseDocument(body).body);
  const list = new BlockList();
  for (const para of body.split(/\n+/)) list.add("p", para);
  return list.finish();
}

export function countWords(blocks: ArticleBlock[]): number {
  return blocks.reduce((n, b) => n + (b.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu)?.length ?? 0), 0);
}
