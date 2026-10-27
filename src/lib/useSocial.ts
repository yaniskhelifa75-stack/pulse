"use client";

// Loads one of the trusted-sources routes (/api/transfers, /api/builders, /api/trusted?section=...) for a block on
// the page. The last answer for each address is kept for this page visit, so switching tabs shows it straight
// away while a fresh copy loads in the background. `refreshKey` changes when the page refreshes (every 5 minutes).
// The server keeps each source for a while, so asking often costs the sources nothing.
// The last answer is also kept on the phone (src/lib/snapshot.ts): on opening Pulse it shows straight away, and with no
// internet it stays on screen, until a fresh one arrives. `maxAgeMs` is how old a kept answer may be (3 days if not set).

import { useEffect, useState } from "react";
import { readSnapshot, writeSnapshot } from "./snapshot";

const lastAnswer = new Map<string, unknown>();

export function useSocial<T>(path: string | null, refreshKey: unknown, maxAgeMs = 3 * 86_400_000): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>(() => ({
    path,
    data: path ? ((lastAnswer.get(path) as T | undefined) ?? null) : null,
    error: null,
  }));

  useEffect(() => {
    if (!path) return;
    let live = true;
    const ctrl = new AbortController();
    // Nothing in memory yet (Pulse just opened): show the copy kept on the phone while the fresh one loads.
    if (!lastAnswer.has(path)) {
      const kept = readSnapshot<T>(path, maxAgeMs);
      if (kept) {
        lastAnswer.set(path, kept.value);
        setState({ path, data: kept.value, error: null });
      }
    }
    fetch(path, { cache: "no-store", signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return { data: (await r.json()) as T, offlineCopy: r.headers.has("x-pulse-saved-at") };
      })
      .then(({ data, offlineCopy }) => {
        lastAnswer.set(path, data);
        if (!offlineCopy) writeSnapshot(path, data);
        if (live) setState({ path, data, error: null });
      })
      .catch((err: unknown) => {
        if (!live || (err instanceof DOMException && err.name === "AbortError")) return;
        setState((s) => ({ path, data: s.path === path ? s.data : ((lastAnswer.get(path) as T | undefined) ?? null), error: err instanceof Error ? err.message : "error" }));
      });
    return () => {
      live = false;
      ctrl.abort();
    };
  }, [path, refreshKey, maxAgeMs]);

  if (state.path !== path) return { data: path ? ((lastAnswer.get(path) as T | undefined) ?? null) : null, error: null };
  return { data: state.data ?? (path ? ((lastAnswer.get(path) as T | undefined) ?? null) : null), error: state.error };
}
