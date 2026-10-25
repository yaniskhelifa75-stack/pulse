"use client";

// Today's London prayer times for the prayer panel. Loaded once per London day (again after midnight),
// and shared by every place the panel appears. If loading fails, it tries again every half minute.

import { useEffect, useState } from "react";
import type { PrayerResponse } from "./types";

let known: PrayerResponse | null = null;
let pending: Promise<PrayerResponse> | null = null;

function londonDate(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}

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
  const stale = !data || (day !== null && data.date !== day);
  // While it's failing, this changes every 30 seconds, which makes the effect try again.
  const retry = failed ? Math.floor(now / 30_000) : 0;

  useEffect(() => {
    if (!day || !stale) return;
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
  }, [day, stale, retry]);

  return { data, failed };
}
