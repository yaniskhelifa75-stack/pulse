"use client";

// Loads one of the trusted-sources routes (/api/transfers, /api/builders, /api/trusted?section=...) for a block on
// the page. The last answer for each address is kept for this page visit, so switching tabs shows it straight
// away while a fresh copy loads in the background. `refreshKey` changes when the page refreshes (every 5 minutes).
// The server keeps each source for a while, so asking often costs the sources nothing.

import { useEffect, useState } from "react";

const lastAnswer = new Map<string, unknown>();

export function useSocial<T>(path: string | null, refreshKey: unknown): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>(() => ({
    path,
    data: path ? ((lastAnswer.get(path) as T | undefined) ?? null) : null,
    error: null,
  }));

  useEffect(() => {
    if (!path) return;
    let live = true;
    const ctrl = new AbortController();
    fetch(path, { cache: "no-store", signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as T;
      })
      .then((data) => {
        lastAnswer.set(path, data);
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
  }, [path, refreshKey]);

  if (state.path !== path) return { data: path ? ((lastAnswer.get(path) as T | undefined) ?? null) : null, error: null };
  return { data: state.data ?? (path ? ((lastAnswer.get(path) as T | undefined) ?? null) : null), error: state.error };
}
