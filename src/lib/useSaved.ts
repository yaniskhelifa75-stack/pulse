"use client";

// Bookmarks ("Saved"). Stored in this browser only (localStorage), so they survive refreshes
// and restarts, but they don't sync between your Mac and your phone.

import { useCallback, useEffect, useState } from "react";
import { SECTION_ORDER } from "./sections";
import type { NewsItem } from "./types";

const KEY = "pulse.saved.v1";

export type SavedItem = NewsItem & { savedAt: string };

/**
 * Only bookmarks Pulse can still show: a headline, a link and a section that still exists.
 * Bookmarks from the old "Live from X" tab (section "x") are left out quietly instead of breaking the Saved tab.
 */
function usable(it: unknown): it is SavedItem {
  if (!it || typeof it !== "object") return false;
  const s = it as Partial<SavedItem>;
  return typeof s.id === "string" && typeof s.title === "string" && typeof s.link === "string" && SECTION_ORDER.includes(s.section as SavedItem["section"]);
}

function read(): SavedItem[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter(usable) : [];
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
