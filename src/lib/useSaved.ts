"use client";

// Bookmarks ("Saved"). Stored in this browser only (localStorage), so they survive refreshes
// and restarts, but they don't sync between your Mac and your phone.

import { useCallback, useEffect, useState } from "react";
import type { NewsItem } from "./types";

const KEY = "pulse.saved.v1";

export type SavedItem = NewsItem & { savedAt: string };

function read(): SavedItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as SavedItem[]) : [];
  } catch {
    return [];
  }
}

function write(items: SavedItem[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // Private browsing or storage full: bookmarks just won't persist this time.
  }
}

export function useSaved() {
  const [saved, setSaved] = useState<SavedItem[]>([]);

  useEffect(() => {
    setSaved(read());
    // Keep several open tabs in sync.
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setSaved(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const isSaved = useCallback((id: string) => saved.some((s) => s.id === id), [saved]);

  const toggle = useCallback((item: NewsItem) => {
    setSaved((prev) => {
      const next = prev.some((s) => s.id === item.id)
        ? prev.filter((s) => s.id !== item.id)
        : [{ ...item, savedAt: new Date().toISOString() }, ...prev];
      write(next);
      return next;
    });
  }, []);

  return { saved, isSaved, toggle };
}
