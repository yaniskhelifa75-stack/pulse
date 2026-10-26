// Saves the London Unified Prayer Timetable (East London Mosque's, the one most London mosques follow) for whole
// years into src/data/prayer-times.json, so Pulse never has to ask londonprayertimes.com while it runs. Their server
// doesn't answer Vercel's data centres, so without this the live site fell back to calculated times, a few minutes off.
//
// It reads LONDON_PRAYER_TIMES_KEY from .env (the key is never written anywhere else) and asks for one year at a time
// (one request each). Each day keeps the six start times Pulse shows, as London clock times ("HH:MM", 24-hour):
// Fajr, Sunrise, Dhuhr, Asr (the Standard / Shafi'i time), Maghrib and Isha. Nothing is changed or worked out.
// If a year comes back incomplete or a time looks wrong, it stops with an error instead of saving it.
//
// To rebuild (needs Node 20 or newer and an internet connection), once a year, before the new year starts:
//   node scripts/build-prayer-times.mjs            (this year and next)
//   node scripts/build-prayer-times.mjs 2027 2028  (chosen years)

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src", "data", "prayer-times.json");
const FIELDS = ["fajr", "sunrise", "dhuhr", "asr", "magrib", "isha"];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function keyFromEnv() {
  const line = readFileSync(join(ROOT, ".env"), "utf8")
    .split("\n")
    .find((l) => l.startsWith("LONDON_PRAYER_TIMES_KEY="));
  const key = line?.slice("LONDON_PRAYER_TIMES_KEY=".length).trim().replace(/^["']|["']$/g, "");
  if (!key) throw new Error("Put LONDON_PRAYER_TIMES_KEY in .env first (free key: https://www.londonprayertimes.com/api/).");
  return key;
}

function daysIn(year) {
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
}

async function loadYear(year, key) {
  const url = `https://www.londonprayertimes.com/api/times/?format=json&24hours=true&year=${year}&key=${encodeURIComponent(key)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`${year}: the timetable answered HTTP ${res.status}`);
  const times = (await res.json()).times;
  if (!times || typeof times !== "object") throw new Error(`${year}: no "times" in the answer`);
  const days = {};
  for (const [date, day] of Object.entries(times)) {
    if (!date.startsWith(`${year}-`)) continue;
    const row = FIELDS.map((f) => day?.[f]);
    const bad = row.findIndex((t) => typeof t !== "string" || !HHMM.test(t));
    if (bad !== -1) throw new Error(`${date}: odd ${FIELDS[bad]} time ${JSON.stringify(row[bad])}`);
    days[date] = row;
  }
  if (Object.keys(days).length !== daysIn(year)) throw new Error(`${year}: got ${Object.keys(days).length} days, expected ${daysIn(year)}`);
  return days;
}

const thisYear = new Date().getUTCFullYear();
const years = process.argv.slice(2).map(Number).filter(Boolean);
const wanted = years.length ? years : [thisYear, thisYear + 1];
const key = keyFromEnv();

let existing = {};
try {
  existing = JSON.parse(readFileSync(OUT, "utf8")).days ?? {};
} catch {
  // first run
}

const days = { ...existing };
for (const year of wanted) {
  try {
    Object.assign(days, await loadYear(year, key));
    console.log(`${year}: saved ${daysIn(year)} days`);
  } catch (err) {
    console.error(`${year}: not saved (${err.message})`);
    if (year === wanted[0]) process.exitCode = 1;
  }
}

const sorted = Object.fromEntries(Object.keys(days).sort().map((d) => [d, days[d]]));
writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      source: "London Unified Prayer Timetable (londonprayertimes.com)",
      fields: ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"],
      savedAt: new Date().toISOString().slice(0, 10),
      days: sorted,
    },
    null,
    0,
  )}\n`,
);
console.log(`Wrote ${Object.keys(sorted).length} days to src/data/prayer-times.json`);
