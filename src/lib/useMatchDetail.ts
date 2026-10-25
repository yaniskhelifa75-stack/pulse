"use client";

// Loads one match for the match sheet and keeps it up to date while the sheet is open:
// every 30 seconds while the match is live (or should have kicked off), every 2 minutes in the
// 75 minutes before kick-off (when lineups come out), and not at all otherwise.
// It pauses while the tab or app is in the background and stops when the sheet closes.

import { useCallback, useEffect, useState } from "react";
import type { MatchDetail, MatchState } from "./types";

const LIVE_MS = 30_000;
const BEFORE_KICKOFF_MS = 2 * 60_000;

function pollEvery(state: MatchState, kickoff: number, now: number): number | null {
  if (state === "in") return LIVE_MS;
  if (state === "pre" && now >= kickoff) return LIVE_MS; // about to start
  if (state === "pre" && kickoff - now <= 75 * 60_000) return BEFORE_KICKOFF_MS;
  return null;
}

export function useMatchDetail(comp: string, id: string, fallback: { state: MatchState; date: string }) {
  const key = `${comp}:${id}`;
  const [data, setData] = useState<{ key: string; detail: MatchDetail } | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    const ctrl = new AbortController();
    fetch(`/api/match?comp=${encodeURIComponent(comp)}&id=${encodeURIComponent(id)}`, { cache: "no-store", signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${r.status}`);
        return (await r.json()) as MatchDetail;
      })
      .then((detail) => {
        if (!live) return;
        setData({ key, detail });
        setError(null);
      })
      .catch((err: Error) => {
        if (live && err.name !== "AbortError") setError({ key, message: err.message });
      });
    return () => {
      live = false;
      ctrl.abort();
    };
  }, [comp, id, key, tick]);

  const detail = data?.key === key ? data.detail : undefined;
  const state = detail?.state ?? fallback.state;
  const kickoff = Date.parse(detail?.date ?? fallback.date);

  // Keep it fresh while it matters; wait while the page is hidden.
  useEffect(() => {
    const every = pollEvery(state, kickoff, Date.now());
    if (!every) return;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.visibilityState === "visible") setTick((t) => t + 1);
      }, every);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") setTick((t) => t + 1);
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [state, kickoff, tick]);

  const retry = useCallback(() => setTick((t) => t + 1), []);
  return { detail, error: error?.key === key ? error.message : undefined, retry };
}
