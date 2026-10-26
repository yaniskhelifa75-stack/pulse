// Reads a public Telegram channel through Telegram's own web preview (https://t.me/s/<channel>), which shows the
// newest 20 posts to anyone, no account needed (t.me has no robots.txt). Used for Fabrizio Romano's official channel,
// which repeats his X posts.
// - Older posts: the same page with "?before=<post number>". Pulse asks in fixed blocks of 20 (before=67700, 67680...)
//   so each block can be kept for 3 hours (old posts don't change); only the newest page is asked every 5 minutes.
// - For each post: its text (as plain text), its date, its link (https://t.me/<channel>/<number>), the link to the
//   same post on X when the footer has one, and its picture. Fabrizio's photos and videos are usually in the preview
//   of the X post the channel links to (Telegram keeps a copy on its own servers), sometimes attached to the post itself;
//   for a video, the picture is its still.
// - Left out: reposts ("RT @..."), forwarded posts, replies to other people ("@someone ..."), sponsored posts (betting
//   apps, crypto exchanges...), "New YouTube video uploaded!" notices and the odd post in Italian.

import { decodeEntities } from "../text";
import { fetchText } from "../http";
import { keep } from "./keep";
import { TTL } from "./ttl";

export interface TelegramPost {
  id: number;
  /** ISO date. */
  date: string;
  /** Plain text, with line breaks kept and the "— Fabrizio Romano (@FabrizioRomano)" footer taken off. */
  text: string;
  permalink: string;
  /** The same post on X, when the footer links to it. */
  xLink?: string;
  /** The post's photo, or its video's still (from the post itself, or from the preview of the X post it links to). */
  image?: string;
}

const BLOCK = 20;

/** Adverts and self-promotion, in the words they use. */
const ADVERT = /\b(betway\w*|kraken\w*|stake\.com|bet365|promo code|sponsored|in partnership with|download the @?\w+ app|new youtube video uploaded)\b|#ad\b/i;

const ENGLISH_WORDS = /\b(the|and|of|to|is|for|with|on|at|from|has|have|will|as|by|after|this|that|deal|here we go)\b/gi;
const ITALIAN_WORDS = /\b(il|lo|gli|di|che|non|per|con|una|del|della|delle|ma|anche|perché|già|quando|sono|è|alla|nel|nella|tutti|visite)\b/gi;

/** He sometimes posts in Italian: those are left out (the tracker reads English). */
function looksItalian(text: string): boolean {
  return (text.match(ITALIAN_WORDS)?.length ?? 0) > (text.match(ENGLISH_WORDS)?.length ?? 0);
}

function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      // Emoji are pictures with the character inside: keep the character.
      .replace(/<i class="emoji"[^>]*>\s*<b>([\s\S]*?)<\/b>\s*<\/i>/gi, "$1")
      .replace(/<[^>]+>/g, ""),
  );
}

/** The footer every post ends with: " — Fabrizio Romano (@FabrizioRomano)" and the date. */
function stripFooter(text: string): string {
  return text.replace(/\n?[ \t]*—[ \t]*[^\n]*\(@\w+\)[\s\S]*$/, "");
}

function tidy(text: string): string {
  return text
    .replace(/https?:\/\/t\.co\/\w+/g, "") // X's picture and video links, which open nothing useful here
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A background-image url in the element whose class starts with `cls` (Telegram draws photos as backgrounds). */
function backgroundOf(chunk: string, cls: string): string | undefined {
  const m = chunk.match(new RegExp(`class="${cls}[^"]*"[^>]*?background-image:url\\('(https://[^']+)'\\)`));
  return m ? decodeEntities(m[1]) : undefined;
}

/** The post's own photo or video still first, then the picture in its link preview. */
function pictureOf(chunk: string): string | undefined {
  return (
    backgroundOf(chunk, "tgme_widget_message_photo_wrap") ??
    backgroundOf(chunk, "tgme_widget_message_video_thumb") ??
    backgroundOf(chunk, "link_preview_image") ??
    backgroundOf(chunk, "link_preview_right_image")
  );
}

/** Posts on one page of the web preview, oldest first. */
export function parseTelegramPage(html: string, channel: string, xHandle: string): TelegramPost[] {
  const out: TelegramPost[] = [];
  const xLink = new RegExp(`https://(?:x|twitter)\\.com/${xHandle}/status/\\d+`, "i");
  for (const chunk of html.split('<div class="tgme_widget_message_wrap').slice(1)) {
    const post = chunk.match(/data-post="[^"/]+\/(\d+)"/);
    if (!post) continue;
    if (/tgme_widget_message_forwarded_from|service_message/.test(chunk)) continue; // forwarded posts, "channel created"...
    const textHtml = chunk.match(/<div class="tgme_widget_message_text js-message_text"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    const date = chunk.match(/<time datetime="([^"]+)"/)?.[1];
    if (!textHtml || !date || !Number.isFinite(Date.parse(date))) continue;
    const text = tidy(stripFooter(htmlToText(textHtml)));
    if (!text) continue;
    if (/^RT @/i.test(text) || /^@\w/.test(text) || ADVERT.test(text) || /^\{\{\w+\}\}$/.test(text) || looksItalian(text)) continue;
    const id = Number(post[1]);
    out.push({
      id,
      date: new Date(date).toISOString(),
      text,
      permalink: `https://t.me/${channel}/${id}`,
      xLink: textHtml.match(xLink)?.[0],
      image: pictureOf(chunk),
    });
  }
  return out;
}

async function page(channel: string, xHandle: string, before?: number): Promise<TelegramPost[]> {
  const url = `https://t.me/s/${encodeURIComponent(channel)}${before ? `?before=${before}` : ""}`;
  const html = await fetchText(url, { timeoutMs: 10_000, headers: { Accept: "text/html" } });
  if (!html.includes("tgme_widget_message")) throw new Error("Telegram sent no posts");
  return parseTelegramPage(html, channel, xHandle);
}

/**
 * The channel's recent posts, newest first: the newest page plus `older` blocks of 20 before it. Ten blocks is about
 * five days of Fabrizio's posts (fewer on a busy match weekend), so his transfer posts aren't pushed out by match posts.
 */
export async function telegramPosts(channel: string, xHandle: string, older = 10): Promise<{ posts: TelegramPost[]; stale: boolean }> {
  const first = await keep(`tg:${channel}:new`, TTL.telegram, () => page(channel, xHandle));
  const byId = new Map(first.value.map((p) => [p.id, p]));
  const lowest = first.value.length ? Math.min(...first.value.map((p) => p.id)) : 0;
  // Blocks of 20 that line up on round numbers, so the same block is asked for (and kept) all day.
  let before = Math.ceil(lowest / BLOCK) * BLOCK;
  for (let i = 0; i < older && before > BLOCK; i++, before -= BLOCK) {
    try {
      const { value } = await keep(`tg:${channel}:before:${before}`, TTL.telegramOlder, () => page(channel, xHandle, before));
      for (const p of value) if (!byId.has(p.id)) byId.set(p.id, p);
    } catch {
      break; // an older block didn't load: show what we have
    }
  }
  return { posts: [...byId.values()].sort((a, b) => b.id - a.id), stale: first.stale };
}
