// "Key points": picks an article's most important sentences, with no AI and no key. It never writes
// anything new; every point is one of the article's own sentences, shown in the order they appear.
//
// How a sentence scores:
// - its words: words that come up again and again in the article count for more (common words like
//   "the" or "said" are ignored, and "goals"/"goal" count as the same word); words from the headline
//   count 1.5x. The total is divided by the square root of the sentence's length, so long sentences
//   don't win just by being long;
// - plus: sharing words with the headline, being near the top (news puts the main facts first), being
//   the first sentence of the article or of a paragraph, and containing a number;
// - minus: questions, and sentences that start with "He", "This", "But"...
//   (they don't make sense on their own).
// Sentences of 8-48 words qualify (not ones ending in ":", which introduce something else). Short pieces get 3 points, longer ones 4 or 5, very short ones none.
// Near-copies of a point already picked (or of the headline) are skipped.
// Pure TypeScript, safe to use in the browser.

import type { ArticleBlock } from "./types";

const STOPWORDS = new Set(
  (
    "a about above after again against all almost also although always am among an and another any are around as at " +
    "be became because become been before being below between both but by can could did do does doing done down during " +
    "each either else enough even ever every few for from further get gets getting got had has have having he her here " +
    "hers herself him himself his how however i if in into is it its itself just last least less like made make makes " +
    "many may me might more most much must my myself never new no nor not now of off often on once one only or other " +
    "our ours ourselves out over own per put quite rather really said same say says see seen she should since so some " +
    "still such take than that the their theirs them themselves then there these they this those though through thus " +
    "to too told under until up upon us very via was way we well were what when where whether which while who whom " +
    "whose why will with within without would yet you your yours yourself also according added adds including " +
    "s t ll re ve d m don didn doesn isn wasn aren weren won wouldn couldn shouldn can't it's he's she's they're " +
    "we're i'm that's there's what's mr mrs ms dr year years time times week day days going go goes went come came"
  ).split(/\s+/),
);

const ABBREVIATIONS =
  "Mr|Mrs|Ms|Mx|Dr|Prof|St|Jr|Sr|vs|etc|Inc|Ltd|Co|Corp|Gen|Gov|Sen|Rep|Lt|Col|Capt|Sgt|Mt|Ft|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Rev|Hon|Pres|approx|Fig|Ave|Rd|Univ|Dept|No";
const DOT = "․"; // a stand-in for full stops that don't end a sentence

/** Splits a paragraph into sentences without breaking on "Mr.", "U.S.", "J. K." or "3.5". */
export function splitSentences(text: string): string[] {
  const protectedText = text
    .replace(/\b(?:[A-Za-z]\.){2,}/g, (m) => m.replace(/\./g, DOT)) // U.S. U.K. a.m.
    .replace(new RegExp(`\\b(${ABBREVIATIONS})\\.`, "g"), `$1${DOT}`)
    .replace(/\b(e\.g|i\.e)\./gi, (m) => m.replace(/\./g, DOT))
    .replace(/\b([A-Z])\.(?=\s?[A-Z])/g, `$1${DOT}`) // initials: J. K. Rowling
    .replace(/(\d)\.(\d)/g, `$1${DOT}$2`); // 3.5, $1.2bn, 2.30pm
  return protectedText
    .split(/(?<=[.!?…]["'”’)\]]*)\s+(?=["'“‘(\[]?[\p{Lu}\p{N}£$€])/u)
    .map((s) => s.replaceAll(DOT, ".").trim())
    .filter(Boolean);
}

function stem(word: string): string {
  let w = word.replace(/['’]s$/, "");
  if (w.length > 5 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith("es")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w;
}

export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [])
    .filter((w) => !STOPWORDS.has(w) && (w.length > 1 || /\d/.test(w)))
    .map(stem);
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let both = 0;
  for (const t of a) if (b.has(t)) both++;
  return both / (a.size + b.size - both);
}

/** Opening a quote without closing it (or the other way round) looks broken once a sentence stands alone. */
function balanceQuotes(s: string): string {
  const opens = (s.match(/“/g) ?? []).length;
  const closes = (s.match(/”/g) ?? []).length;
  if (opens > closes) return `${s}”`;
  if (closes > opens) return `“${s}`;
  if ((s.match(/"/g) ?? []).length % 2 === 1) {
    // Is the odd quote mark closing a quote that began in the previous sentence ('...grow," said Neville')
    // or opening one that carries on into the next?
    const i = s.lastIndexOf('"');
    const closing = i > 0 && /[\p{L}\p{N}.,!?…]/u.test(s[i - 1]) && (i === s.length - 1 || /\s/.test(s[i + 1]));
    return closing ? `"${s}` : `${s}"`;
  }
  return s;
}

const DANGLING = /^["“‘']?(he|she|they|it|this|that|these|those|his|her|their|its|but|and|or|so|however|also|meanwhile|still|yet|instead|then|there|here|such|both|which|who|moreover|furthermore|indeed|plus|nevertheless|otherwise)\b/i;
const JUNK = /(^(update|updated|editor['’]?s note|correction|clarification)\b|click|subscribe|sign up|newsletter|cookie|©|getty images|image credit|read more|follow us|watch the video|listen to|download|terms of service|privacy policy|affiliate|commission|representation or warrant|forward-looking statements|investment advice|not intended to provide|past performance)/i;

interface Candidate {
  text: string;
  order: number;
  para: number;
  /** The first sentence of its paragraph. */
  first: boolean;
  words: number;
  set: Set<string>;
  list: string[];
  score: number;
}

/** How many points to show for an article of this many words. */
function howMany(words: number): number {
  if (words < 120) return 0;
  if (words < 350) return 3;
  if (words < 900) return 4;
  return 5;
}

export function keyPoints(blocks: ArticleBlock[], title: string): string[] {
  const totalWords = blocks.reduce((n, b) => n + b.text.split(/\s+/).length, 0);
  const want = howMany(totalWords);
  if (want === 0) return [];

  const cleanTitle = title.replace(/\s+[-|–—]\s+[^-|–—]{2,40}$/, ""); // "Headline - BBC Sport" -> "Headline"
  const titleSet = new Set(tokens(cleanTitle));

  const candidates: Candidate[] = [];
  let para = -1;
  let order = 0;
  for (const b of blocks) {
    if (b.kind !== "p" && b.kind !== "quote") continue;
    para++;
    splitSentences(b.text).forEach((text, i) => {
      const words = text.split(/\s+/).length;
      const list = tokens(text);
      if (words < 8 || words > 48 || list.length < 3 || JUNK.test(text) || /:\s*$/.test(text)) return;
      candidates.push({ text, order: order++, para, first: i === 0, words, set: new Set(list), list, score: 0 });
    });
  }
  if (candidates.length < 2) return [];

  // How often each word comes up across the article.
  const freq = new Map<string, number>();
  for (const c of candidates) for (const t of c.list) freq.set(t, (freq.get(t) ?? 0) + 1);
  const weight = (t: string) => Math.log(1 + (freq.get(t) ?? 0)) * (titleSet.has(t) ? 1.5 : 1);

  for (const c of candidates) {
    let sum = 0;
    for (const t of c.set) sum += weight(t);
    let score = sum / Math.sqrt(Math.max(c.set.size, 4));
    let overlap = 0;
    for (const t of c.set) if (titleSet.has(t)) overlap++;
    score += (2 * overlap) / Math.max(titleSet.size, 1);
    score += 1.2 * Math.max(0, 1 - c.para / 6); // near the top
    if (c.para === 0 && c.first) score += 0.8; // the article's opening sentence
    else if (c.first) score += 0.25; // a paragraph's opening sentence
    if (/\d/.test(c.text)) score += 0.15;
    if (/\?["”’)]?$/.test(c.text)) score -= 1.2;
    if (DANGLING.test(c.text)) score -= 1.5;
    if (/^[\p{Ll}]/u.test(c.text)) score -= 1; // starts mid-sentence
    c.score = score;
  }

  const picked: Candidate[] = [];
  for (const c of [...candidates].sort((a, b) => b.score - a.score)) {
    if (picked.length >= want) break;
    if (jaccard(c.set, titleSet) >= 0.6) continue; // just repeats the headline
    if (picked.some((p) => jaccard(p.set, c.set) >= 0.5)) continue;
    picked.push(c);
  }
  if (picked.length < 2) return [];
  return picked.sort((a, b) => a.order - b.order).map((c) => balanceQuotes(c.text));
}
