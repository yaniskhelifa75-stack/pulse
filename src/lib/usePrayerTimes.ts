"use client";

// Today's London prayer times for the prayer panel (and the Athkar tab's morning/evening switch).
// - Shown straight away, with or without internet, from the saved London Unified timetable that comes with the app
//   (src/lib/prayerTable.ts), so the panel never waits and works offline.
// - The server's answer (/api/prayer: the same timetable plus the Islamic date, or calculated times on a day the file
//   doesn't have) replaces it when it arrives. Loaded once per London day and shared by every place the panel
//   appears. If loading fails, it tries again every half minute.

import { useEffect, useMemo, useState } from "react";
import { londonDate, timetableFor } from "./prayerTable";
import type { PrayerResponse } from "./types";

let known: PrayerResponse | null = null;
let pending: Promise<PrayerResponse> | null = null;

function load(): Promise<PrayerResponse> {
  if (!pending) {
    pending = fetch("/api/prayer", { cache: "no-store" })
      .then(async (r) => {
        const body = (await r.json()) as PrayerResponse & { error?: string };
        if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
        known = body;
        return body;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

/** `now` is the panel's clock (it ticks every second); 0 means "not started yet". */
export function usePrayerTimes(now: number): { data: PrayerResponse | null; failed: boolean } {
  const [data, setData] = useState<PrayerResponse | null>(known);
  const [failed, setFailed] = useState(false);
  const day = now ? londonDate(now) : null;
  const fresh = !!data && day !== null && data.date === day;
  // While it's failing, this changes every 30 seconds, which makes the effect try again.
  const retry = failed ? Math.floor(now / 30_000) : 0;
  // Today's times from the timetable in the app: right away, and when there's no internet.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- worked out once per London day, not every tick
  const local = useMemo(() => (day ? timetableFor(now) : null), [day]);

  useEffect(() => {
    if (!day || fresh) return;
    let live = true;
    load()
      .then((d) => {
        if (!live) return;
        setData(d);
        setFailed(false);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [day, fresh, retry]);

  // The server's answer for today if we have it; else the app's own timetable; else whatever we last had.
  return { data: fresh ? data : (local ?? data), failed: failed && !local };
}
