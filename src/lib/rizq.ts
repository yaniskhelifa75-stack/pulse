// Duas for rizq (provision), shown first in the Athkar tab's Duas. Only authentic sources, never retyped:
// - Three from Hisn al-Muslim, taken from the book's text already in Pulse (src/data/athkar.json), by item number.
// - Two from the Quran, worded exactly as the Quran (Quran.com's plain-script text): Musa's dua (Al-Qasas 28:24), the
//   same text as the tasbih phrase, and "رَبَّنَا آتِنَا..." (Al-Baqarah 2:201), copied from the verse by a script.

import { ATHKAR } from "./athkar";
import { TASBIH_PHRASES } from "./tasbih";

export interface RizqDua {
  key: string;
  text: string;
  /** Quran text (shown in ﴿ ﴾), or from Hisn al-Muslim. */
  quran: boolean;
  /** Where it's from and when it's said, in English. */
  source: string;
}

/** "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً..." Al-Baqarah 2:201, from "رَبَّنَا" to the end of the verse. */
const BAQARAH_201 = "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ";

function hisn(id: number): string {
  for (const group of ATHKAR.duas) {
    const item = group.items.find((it) => it.id === id);
    if (item) return item.text;
  }
  throw new Error(`Hisn al-Muslim item ${id} is missing from src/data/athkar.json`);
}

const musa = TASBIH_PHRASES.find((p) => p.id === "musa")!.ar;

export const RIZQ_DUAS: RizqDua[] = [
  { key: "musa", text: musa, quran: true, source: "Quran · Al-Qasas 28:24 · the dua of Musa (peace be upon him)" },
  { key: "hisn-73", text: hisn(73), quran: false, source: "Hisn al-Muslim · said after the Fajr prayer" },
  { key: "hisn-136", text: hisn(136), quran: false, source: "Hisn al-Muslim · for provision, and paying off debt" },
  { key: "hisn-137", text: hisn(137), quran: false, source: "Hisn al-Muslim · against worry, and the weight of debt" },
  { key: "2-201", text: BAQARAH_201, quran: true, source: "Quran · Al-Baqarah 2:201" },
];
