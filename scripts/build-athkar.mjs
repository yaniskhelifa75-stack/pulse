// One-off generator for the Athkar tab's text (src/data/athkar.json). You don't need to run it: the result is
// already in the project, and Pulse never calls hisnmuslim.com while it runs. It's kept so the text can be
// rebuilt the same way, and so anyone can see exactly what was (and wasn't) changed.
//
// Source: Hisn al-Muslim (حصن المسلم) by Sa'id ibn Ali ibn Wahf al-Qahtani, from the book's official site's
// public JSON API (https://www.hisnmuslim.com/api/ar/husn_ar.json and .../api/ar/{chapter}.json).
//
// The book's Arabic is kept exactly as the API gives it: nothing is retyped or re-vocalised, and the Quranic
// passages in ﴿ ﴾ are never touched (the script checks this). Only spaces at the very start or end of an item are
// trimmed, and two typing slips in the site's data are put right (TEXT_FIXES: a wrong vowel in items 98 and 136). The only real change is splitting chapter 27 (أذكار الصباح والمساء) into two lists,
// the way the book's own notes describe:
//   - Morning: every item except the evening-only one (97). The book's bracketed evening notes
//     ("[وإذا أمسى قال: ...]") are removed.
//   - Evening: every item except the morning-only ones (93, 94, 95 say "إذا أصبح"; 96 is "مائة مرة في اليوم",
//     kept in the morning list only so it doesn't read as 200 a day). For the six items whose note gives the
//     evening wording, only the words the note changes are swapped (see EVENING below); every other word keeps
//     the book's own marks.
// If the book's text is ever different from what this script expects, it stops with an error instead of
// guessing.
//
// To rebuild (needs Node 20 or newer, and an internet connection):
//   node scripts/build-athkar.mjs

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://www.hisnmuslim.com/api/ar";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "athkar.json");

const ATTRIBUTION = "من كتاب حصن المسلم لسعيد بن علي بن وهف القحطاني";
const MORNING_EVENING_TITLE = "أذكار الصباح والمساء";

/** The daily-life chapters for the Duas section, picked by their exact titles in the book's index, in the order shown. */
const DUA_TITLES = [
  "أذكار الاستيقاظ من النوم",
  "الذكر عند الخروج من المنزل",
  "الذكر عند دخول المنزل",
  "الأذكار بعد السلام من الصلاة",
  "دعاء الركوب",
  "دعاء السفر",
  "دعاء الهم والحزن",
  "دعاء الكرب",
  "دعاء قضاء الدين",
  "دعاء صلاة الاستخارة",
  "أذكار النوم",
];

const EVENING_ONLY = [97]; // "(ثلاثَ مرَّاتٍ إذا أمسى)"
const MORNING_ONLY = [93, 94, 95, 96]; // "إذا أصبح" (93-95) and "مائة مرة في اليوم" (96)

/**
 * The evening wording, word for word from the book's notes. Each line: [the book's morning words, the evening
 * words, how many times the morning words appear in that item]. The script refuses to run if a count is off.
 */
const EVENING = {
  // Note: [وإذا أمسى قال: أمسينا وأمسى الملك للَّه] [وإذا أمسى قال: رب أسألك خير ما في هذه الليلة، وخير ما بعدها، وأعوذ بك من شر ما في هذه الليلة، وشر ما بعدها.]
  77: [
    ["أَصْبَحْنَا وَأَصْبَحَ", "أَمْسَيْنَا وَأَمْسَى", 1],
    ["هَذَا الْيَوْمِ", "هَذِهِ اللَّيْلَةِ", 2],
    ["بَعْدَهُ", "بَعْدَهَا", 2],
  ],
  // Note: [وإذا أمسى قال: اللَّهم بك أمسينا، وبك أصبحنا، وبك نحيا، وبك نموت، وإليك المصير.]
  78: [
    ["بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا", "بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا", 1],
    ["النُّشُورُ", "الْمَصِيرُ", 1],
  ],
  // Note: [وإذا أمسى قال: اللَّهم إني أمسيت...]
  80: [["أَصْبَحْتُ", "أَمْسَيْتُ", 1]],
  // Note: [وإذا أمسى قال: اللَّهم ما أمسى بي...]
  81: [["أَصْبَحَ بِي", "أَمْسَى بِي", 1]],
  // Note: [وإذا أمسى قال: أمسينا وأمسى الملك للَّه ربّ العالمين اللَّهم إني أسألك خير هذه الليلة: فتحها، ونصرها، ونورها، وبركتها، وهداها، وأعوذ بك من شر ما فيها، وشر ما بعدها.]
  89: [
    ["أَصْبَحْنَا وَأَصْبَحَ", "أَمْسَيْنَا وَأَمْسَى", 1],
    ["هَذَا الْيَوْمِ", "هَذِهِ اللَّيْلَةِ", 1],
    ["فَتْحَهُ", "فَتْحَهَا", 1],
    ["وَنَصْرَهُ", "وَنَصْرَهَا", 1],
    ["وَنورَهُ", "وَنورَهَا", 1],
    ["وَبَرَكَتَهُ", "وَبَرَكَتَهَا", 1],
    ["وَهُدَاهُ", "وَهُدَاهَا", 1],
    ["فِيهِ", "فِيهَا", 1],
    ["بَعْدَهُ", "بَعْدَهَا", 1],
  ],
  // Note: [وإذا أمسى قال: أمسينا على فطرة الإسلام...]
  90: [["أَصْبَحْنا", "أَمْسَيْنَا", 1]],
};

/** Evening words the book itself spells with full marks somewhere: [word, chapter, item] (checked below). */
const BOOK_SPELLED = [
  ["أَمْسَيْنَا", 27, 78],
  ["الْمَصِيرُ", 28, 101],
  ["هَذِهِ", 15, 25],
  ["فِيهَا", 1, 4],
];

/**
 * Where the API's REPEAT number disagrees with the count the book's own text gives, the book's text wins.
 * Item 83 says "(سَبْعَ مَرّاتٍ)" (seven times), but its REPEAT is 1 in both the Arabic and English editions.
 */
const COUNT_FIXES = { 83: 7 };

/**
 * Typing slips in the site's data, put right (each must be found exactly once, and is listed when the script runs).
 * Item 136 ("اللَّهُمَّ اكْفِنِي بِحَلاَلِكَ عَنْ حَرَامِكَ...", at-Tirmidhi 3563) has "بِفَضْلِكِ", a kasra on the kaf, which
 * addresses Allah as feminine; the hadith reads "بِفَضْلِكَ", like "بِحَلاَلِكَ" and "حَرَامِكَ" in the same line.
 * Item 98 (morning and evening) has "نَبَيِّنَا", a fatha on the ba; "our Prophet" is "نَبِيِّنَا", with a kasra.
 */
const TEXT_FIXES = {
  98: [["نَبَيِّنَا", "نَبِيِّنَا"]],
  136: [["بِفَضْلِكِ", "بِفَضْلِكَ"]],
};

function fixedText(id, text) {
  let out = text;
  for (const [from, to] of TEXT_FIXES[id] ?? []) {
    if (countOf(out, from) !== 1) fail(`Item ${id}: "${from}" should appear once (the slip may be fixed at the source now)`);
    out = out.replace(from, to);
  }
  return out;
}

// ---------- helpers ----------

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "Pulse athkar builder (one-off)" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const text = await res.text();
  return JSON.parse(text.replace(/^﻿/, "")); // the files start with a byte-order mark
}

/** A chapter file is { "<chapter title>": [items] }. */
async function getChapter(id) {
  const data = await getJson(`${API}/${id}.json`);
  const [title, items] = Object.entries(data)[0];
  if (!Array.isArray(items)) throw new Error(`Chapter ${id}: unexpected shape`);
  return { title, items };
}

function fail(msg) {
  throw new Error(msg);
}

function countOf(text, part) {
  return text.split(part).length - 1;
}

/** Every Quranic passage (between ﴿ and ﴾), in order. */
function quranParts(text) {
  return text.match(/﴿[^﴾]*﴾|﴾[^﴿]*﴿/g) ?? [];
}

/** Base letters only, for reading the book's count notes: marks and tatweel removed, hamza forms of alif made plain. */
function plain(text) {
  return text.replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا");
}

const NUMBER_WORDS = { ثلاث: 3, اربع: 4, سبع: 7, عشر: 10, مائة: 100 };

/** The count the book's text gives for a morning/evening item ("ثلاث مرات" = 3...), or 1 if it gives none. */
function spokenCount(text) {
  const m = plain(text).match(/(ثلاث|اربع|سبع|عشر|مائة)\s+مر(?:ات|ة)/);
  return m ? NUMBER_WORDS[m[1]] : 1;
}

/** Marks written the way the book writes them: shadda first, then its vowel (e.g. "لَّ" is lam, shadda, fatha). */
function sameMarkOrder(word) {
  return !/[ً-ِْ]ّ/.test(word) && !/[ٕٔ]/.test(word);
}

function repeatOf(item) {
  const n = Number(item.REPEAT);
  if (!Number.isInteger(n) || n < 1) fail(`Item ${item.ID}: odd REPEAT ${item.REPEAT}`);
  return n;
}

/** The book's bracketed evening notes, e.g. "[ وإذا أمسى قال: ...]" (all of them, for removing; and "has one?"). */
const EVENING_NOTE = /\s*\[\s*وإذا أمسى[^\]]*\]/g;
const HAS_EVENING_NOTE = /\[\s*وإذا أمسى/;

// ---------- build ----------

const index = await getJson(`${API}/husn_ar.json`);
const chapters = Object.values(index)[0];
if (!Array.isArray(chapters) || chapters.length < 100) fail("The index doesn't look like the book's table of contents");
const byTitle = new Map(chapters.map((c) => [c.TITLE, c.ID]));

// 1. Morning and evening (chapter 27).
const meId = byTitle.get(MORNING_EVENING_TITLE) ?? fail(`"${MORNING_EVENING_TITLE}" is not in the index`);
const me = await getChapter(meId);
if (me.title !== MORNING_EVENING_TITLE) fail(`Chapter ${meId} is called "${me.title}"`);
const ids = me.items.map((it) => it.ID);
if (me.items.length !== 24 || ids[0] !== 75 || ids.at(-1) !== 98) fail(`Chapter ${meId}: expected 24 items, 75 to 98; got ${ids.join(", ")}`);

const withNotes = me.items.filter((it) => HAS_EVENING_NOTE.test(it.ARABIC_TEXT)).map((it) => it.ID);
if (withNotes.join() !== Object.keys(EVENING).join()) fail(`Items with evening notes are ${withNotes.join(", ")}, expected ${Object.keys(EVENING).join(", ")}`);

const morning = [];
const evening = [];
const fixed = [];
for (const it of me.items) {
  const source = fixedText(it.ID, it.ARABIC_TEXT.trim());
  const repeat = COUNT_FIXES[it.ID] ?? repeatOf(it);
  const spoken = spokenCount(source);
  if (spoken !== repeat) fail(`Item ${it.ID}: REPEAT is ${it.REPEAT} but the text says ${spoken} (add it to COUNT_FIXES only if the book's text is right)`);
  if (COUNT_FIXES[it.ID]) fixed.push(`${it.ID}: REPEAT ${it.REPEAT} -> ${repeat}, as the text says`);
  if (TEXT_FIXES[it.ID]) fixed.push(`${it.ID}: ${TEXT_FIXES[it.ID].map(([a, b]) => `${a} -> ${b}`).join(", ")}`);

  const text = source.replace(EVENING_NOTE, "").trim();
  if (quranParts(text).join("|") !== quranParts(source).join("|")) fail(`Item ${it.ID}: a Quranic passage changed`);

  if (!EVENING_ONLY.includes(it.ID)) morning.push({ id: it.ID, text, repeat });
  if (MORNING_ONLY.includes(it.ID)) continue;

  let night = text;
  for (const [from, to, times] of EVENING[it.ID] ?? []) {
    const found = countOf(night, from);
    if (found !== times) fail(`Item ${it.ID}: "${from}" appears ${found} times, expected ${times}`);
    if (!sameMarkOrder(to)) fail(`Item ${it.ID}: "${to}" doesn't write its marks the way the book does`);
    night = night.split(from).join(to);
  }
  if (EVENING[it.ID]) {
    // Nothing of the morning wording may be left, apart from 78's "وَبِكَ أَصْبَحْنَا", which the evening note keeps.
    const left = (night.match(/\S*أَصْبَح\S*|\S*الْيَوْمِ\S*/g) ?? []).filter((w) => !(it.ID === 78 && w === "أَصْبَحْنَا"));
    if (left.length) fail(`Item ${it.ID}: morning words left in the evening text: ${left.join(" ")}`);
    if (quranParts(night).join("|") !== quranParts(source).join("|")) fail(`Item ${it.ID}: a Quranic passage changed`);
  }
  evening.push({ id: it.ID, text: night, repeat, ...(EVENING[it.ID] ? { adapted: true } : {}) });
}

// 2. Duas.
const duas = [];
const reference = new Map([[meId, me]]);
for (const title of DUA_TITLES) {
  const id = byTitle.get(title) ?? fail(`"${title}" is not in the index`);
  const ch = await getChapter(id);
  if (ch.title !== title) fail(`Chapter ${id} is called "${ch.title}", the index says "${title}"`);
  reference.set(id, ch);
  duas.push({ chapter: id, title, items: ch.items.map((it) => ({ id: it.ID, text: fixedText(it.ID, it.ARABIC_TEXT.trim()), repeat: repeatOf(it) })) });
  for (const it of ch.items) if (TEXT_FIXES[it.ID]) fixed.push(`${it.ID}: ${TEXT_FIXES[it.ID].map(([a, b]) => `${a} -> ${b}`).join(", ")}`);
}

// 3. Evening words the book spells with full marks elsewhere must match the book exactly.
for (const [word, chapter, item] of BOOK_SPELLED) {
  const ch = reference.get(chapter) ?? (await getChapter(chapter));
  reference.set(chapter, ch);
  const text = ch.items.find((it) => it.ID === item)?.ARABIC_TEXT ?? "";
  if (!text.includes(word)) fail(`"${word}" is not spelled that way in chapter ${chapter}, item ${item}`);
}

const out = {
  source: {
    book: "حصن المسلم",
    author: "سعيد بن علي بن وهف القحطاني",
    attribution: ATTRIBUTION,
    url: "https://www.hisnmuslim.com/",
    api: `${API}/husn_ar.json`,
    built: new Date().toISOString().slice(0, 10),
  },
  morning: { title: "أذكار الصباح", chapter: meId, items: morning },
  evening: { title: "أذكار المساء", chapter: meId, items: evening },
  duas,
};

writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`Wrote ${OUT}`);
console.log(`Morning: ${morning.length} items. Evening: ${evening.length} items (${evening.filter((e) => e.adapted).length} with the evening wording).`);
console.log(`Duas: ${duas.map((d) => `${d.chapter} ${d.title} (${d.items.length})`).join(" · ")}`);
if (fixed.length) console.log(`Put right (see COUNT_FIXES and TEXT_FIXES): ${fixed.join("; ")}`);
