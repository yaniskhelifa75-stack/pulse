"use client";

// The last good copy of each kind of data (the news, scores, markets, the weather, each tab's extra blocks), kept in
// this browser. When Pulse opens it shows these straight away, then swaps in fresh ones as they arrive, so it never
// opens on empty boxes, and it still has something to show with no internet. Never throws: if storage is full or
// blocked, Pulse simply waits for the network as before.

const PREFIX = "pulse.snap.v1:";
const MAX_CHARS = 700_000; // the biggest (the news) is about 140 KB; anything far bigger isn't worth keeping

export function readSnapshot<T>(key: string, maxAgeMs: number): { value: T; at: number } | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const { at, value } = JSON.parse(raw) as { at: number; value: T };
    if (typeof at !== "number" || Date.now() - at > maxAgeMs || value == null) return null;
    return { value, at };
  } catch {
    return null;
  }
}

export function writeSnapshot(key: string, value: unknown): void {
  try {
    const raw = JSON.stringify({ at: Date.now(), value });
    if (raw.length > MAX_CHARS) return;
    window.localStorage.setItem(PREFIX + key, raw);
  } catch {
    // full or blocked: fine
  }
}
