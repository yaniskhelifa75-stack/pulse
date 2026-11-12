// One-off generator for the Quran text in the Athkar tab (src/data/quran.json): Surat al-Baqarah (2) and Surat Al
// Imran (3). You don't need to run it: the result is already in the project, and Pulse never contacts any Quran
// website while it runs (so the surahs open with no internet). It's kept so the text can be rebuilt the same way.
//
// Source: the Tanzil Project's Uthmani text (https://tanzil.net, "Tanzil Quran Text (Uthmani, Version 1.1)",
// CC BY 3.0: verbatim copies allowed, changing the text is not, and the source must be shown with a link to
// tanzil.net, which the Athkar tab does). Fetched through the free alquran.cloud API (edition "quran-uthmani").
//
// The text is kept exactly as given. The one change: alquran.cloud puts the Basmala at the start of verse 1 of every
// surah except Al-Fatiha and At-Tawbah; it isn't part of verse 1 here (Tanzil's own files keep it apart too), so it's
// taken off and the tab shows it once above the surah instead.
//
// Checked before anything is written, or the script stops with an error:
//   - the number of verses (286 and 200), numbered 1, 2, 3... with none missing;
//   - every verse against a second, independent text: Quran.com's Uthmani text (King Fahd Complex), compared letter by
//     letter on the consonants (the vowel marks and the long-vowel spelling are written differently between the two
//     encodings, so those are left out of the comparison).
//
// To rebuild (needs Node 20 or newer, and an internet connection):
//   node scripts/build-quran.mjs

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "data", "quran.json");

const SURAHS = [
  { number: 2, nameAr: "سورة البقرة", nameEn: "Al-Baqarah", meaning: "The Cow", verses: 286 },
  { number: 3, nameAr: "سورة آل عمران", nameEn: "Al Imran", meaning: "The Family of Imran", verses: 200 },
];

async function getJson(url) {
  const res = await fetch(url, { headers: { "user-agent": "Pulse (personal dashboard; build script)" } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

/** The consonants only: hamza seats, alef forms, ya forms, ta marbuta and long vowels made the same; marks dropped. */
function skeleton(text) {
  let t = text.normalize("NFC");
  t = t.replace(/[ٱأإآ]/g, "ا").replace(/[ىئ]/g, "ي").replace(/ؤ/g, "و").replace(/ة/g, "ه");
  t = [...t].filter((c) => c >= "ء" && c <= "ي" && c !== "ء" && c !== "ـ").join("");
  return t.replace(/[ايو]/g, "");
}

const BASMALA = skeleton("بسم الله الرحمن الرحيم");

const surahs = [];
/** The Basmala exactly as the source writes it (taken off verse 1, shown above each surah). */
let basmala = null;
for (const s of SURAHS) {
  const tanzil = (await getJson(`https://api.alquran.cloud/v1/surah/${s.number}/quran-uthmani`)).data;
  const other = (await getJson(`https://api.quran.com/api/v4/quran/verses/uthmani?chapter_number=${s.number}`)).verses;

  if (tanzil.numberOfAyahs !== s.verses || tanzil.ayahs.length !== s.verses) throw new Error(`surah ${s.number}: expected ${s.verses} verses, got ${tanzil.ayahs.length}`);
  if (other.length !== s.verses) throw new Error(`surah ${s.number}: the second source has ${other.length} verses`);

  const ayahs = tanzil.ayahs.map((a, i) => {
    if (a.numberInSurah !== i + 1) throw new Error(`surah ${s.number}: verse ${i + 1} is numbered ${a.numberInSurah}`);
    let text = a.text.replace(/﻿/g, "").trim();
    if (i === 0) {
      const words = text.split(" ");
      if (skeleton(words.slice(0, 4).join(" ")) === BASMALA) {
        basmala ??= words.slice(0, 4).join(" ");
        text = words.slice(4).join(" ");
      }
    }
    const check = other[i];
    if (check.verse_key !== `${s.number}:${i + 1}`) throw new Error(`second source out of order at ${check.verse_key}`);
    if (skeleton(text) !== skeleton(check.text_uthmani)) throw new Error(`surah ${s.number} verse ${i + 1} differs from the second source`);
    return text;
  });

  surahs.push({ number: s.number, nameAr: s.nameAr, nameEn: s.nameEn, meaning: s.meaning, ayahs });
  console.log(`${s.nameEn}: ${ayahs.length} verses, all match the second source`);
}

const data = {
  source: {
    name: "Tanzil Quran Text (Uthmani, Version 1.1)",
    url: "https://tanzil.net",
    license: "CC BY 3.0 (verbatim; the text must not be changed)",
    via: "https://alquran.cloud/api",
    checkedAgainst: "Quran.com Uthmani text (https://api.quran.com)",
    built: new Date().toISOString().slice(0, 10),
  },
  basmala,
  surahs,
};
if (!basmala) throw new Error("the Basmala wasn't found at the start of verse 1");

writeFileSync(OUT, JSON.stringify(data) + "\n");
console.log(`Wrote ${OUT}`);
