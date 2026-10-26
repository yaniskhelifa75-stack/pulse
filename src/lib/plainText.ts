// Turns the plain text Pulse keeps for posts and release notes back into blocks for the reader: paragraphs are
// separated by a blank line, list items start with "• " and headings with "## " (see blocksToText in
// src/lib/social/github.ts). Line breaks inside a paragraph are kept (Fabrizio's line-ups, lists of names...).
// Safe to use in the browser.

import type { ArticleBlock } from "./types";

export function textBlocks(text: string | undefined): ArticleBlock[] {
  if (!text) return [];
  const out: ArticleBlock[] = [];
  for (const para of text.split(/\n\s*\n/)) {
    const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (lines.every((l) => l.startsWith("• "))) lines.forEach((l) => out.push({ kind: "li", text: l.slice(2) }));
    else if (lines.length === 1 && lines[0].startsWith("## ")) out.push({ kind: "h", text: lines[0].slice(3) });
    else out.push({ kind: "p", text: lines.join("\n") });
  }
  return out;
}

/** Same words, ignoring case, spacing, punctuation and a trailing "…". */
export function sameText(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/…$/, "").replace(/[^\p{L}\p{N}]+/gu, "");
  const x = norm(a);
  const y = norm(b);
  return x.length > 0 && (x === y || x.startsWith(y) || y.startsWith(x));
}
