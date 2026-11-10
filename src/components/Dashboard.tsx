"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { clockTime, timeAgo } from "@/lib/format";
import { COMPETITIONS } from "@/lib/sources";
import { SECTION_META, SECTION_ORDER, accentStyle } from "@/lib/sections";
import { mixedTop, splitLead } from "@/lib/stories";
import type { BuildersResponse, GamesResponse, MarketsResponse, NewsItem, NewsResponse, ScoresResponse, SectionFeed, SectionId, TransfersResponse, TrustedResponse, WeatherResponse } from "@/lib/types";
import { useFocusZones } from "@/lib/useFocusZones";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { useSaved } from "@/lib/useSaved";
import { readSnapshot, writeSnapshot } from "@/lib/snapshot";
import { useSocial } from "@/lib/useSocial";
import { AlarmsSheet, useAlarmsSheetState } from "./Alarms";
import { AthkarCard, AthkarView } from "./Athkar";
import { AppShell } from "./AppShell";
import { BuildersView } from "./Builders";
import { FootballNews, overviewFootball, showsAsPost } from "./FootballNews";
import { GamingView, overviewGaming } from "./Gaming";
import { isUpdateError } from "@/lib/updateReload";
import { Guard, reportError } from "./Guard";
import { ArrowRightIcon, BellIcon, CloseIcon, ExternalIcon, FocusIcon, PulseMark, RefreshIcon, SearchIcon } from "./Icons";
import { LeadCard, LeadSkeleton, RowCard, RowSkeleton, ShowMore, TileCard, TileSkeleton } from "./NewsList";
import { Leagues } from "./Leagues";
import { LiveTV } from "./LiveTV";
import { NewsMap } from "./NewsMap";
import { MatchSheet, MatchSheetProvider, useMatchSheetState } from "./MatchSheet";
import { PrayerTimes } from "./PrayerTimes";
import { Reader, ReaderProvider, useOpenReader, useReaderState } from "./Reader";
import { ScoresPanel, ScoresStrip } from "./Scores";
import { PostCard } from "./Social";
import { Ticker, TickerMarquee } from "./Ticker";
import { TrustedBlocks } from "./Trusted";
import { WeatherBackdrop, WeatherNow } from "./Weather";

type Tab = "all" | SectionId | "athkar" | "saved";
const TABS: Tab[] = ["all", ...SECTION_ORDER, "athkar", "saved"];
const AUTO_REFRESH_MS = 5 * 60 * 1000;
const LIVE_SCORES_MS = 60 * 1000;
const FOCUS_KEY = "pulse.focus.v1";
/** Cards shown at first in a section, and how many more each "Show more" adds. */
const STEP = 9;
const NO_ITEMS: NewsItem[] = [];

const BLURB: Record<SectionId, string> = {
  football: "The Premier League, LaLiga, Serie A, Bundesliga, Ligue 1 and Champions League: news, live scores, fixtures, tables and top scorers.",
  ai: "What the community built and released first (Bluesky, Show HN, dev.to, Product Hunt, new open models), then new MCP and Claude Code tools on GitHub, Claude Code releases and skills, and hands-on notes. AI industry news at the bottom.",
  banking: "Investment banking deals, M&A, banks and stock markets.",
  world: "Top international and political news.",
  gaming: "GTA 6 and Rainbow Six Siege: what fans are finding, the rumours and what people post, plus new game releases.",
};

/**
 * An API answer, and when it was saved if it's the offline helper's last copy rather than a fresh one (no internet:
 * see public/sw.js), so the page can say "offline" and how old it is.
 */
async function getJson<T>(path: string, force: boolean): Promise<{ data: T; savedAt: number | null }> {
  const res = await fetch(force ? `${path}?refresh=1` : path, { cache: "no-store" });
  // Signed out (the session ended): back to the password page.
  if (res.status === 401) window.location.assign("/login");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as T;
  const savedAt = Number(res.headers.get("x-pulse-saved-at")) || null;
  if (!savedAt) writeSnapshot(path, data);
  return { data, savedAt };
}

/** The news, scores and markets last seen, kept for 3 days (src/lib/snapshot.ts). */
const SNAPSHOT_AGE = 3 * 86_400_000;

function tabLabel(t: Tab): string {
  if (t === "all") return "All";
  if (t === "athkar") return "Athkar";
  if (t === "saved") return "Saved";
  return SECTION_META[t].label;
}

function tabAccent(t: Tab): string {
  if (t === "all") return "var(--color-ai)";
  if (t === "athkar") return "var(--color-prayer)";
  if (t === "saved") return "var(--color-banking)";
  return SECTION_META[t].accent;
}

/** The news sections a search looks through: all of them on the All and Athkar tabs, otherwise just this one. */
function searchScope(t: Tab): SectionId[] {
  return t === "all" || t === "athkar" || t === "saved" ? SECTION_ORDER : [t];
}

function matches(item: NewsItem, q: string): boolean {
  return `${item.title} ${item.summary ?? ""} ${item.source}`.toLowerCase().includes(q);
}

function greeting(now: number): string {
  if (!now) return "Your daily pulse";
  const h = new Date(now).getHours();
  if (h < 5) return "Good night";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** j / k on the page (reader closed): move keyboard focus to the next / previous story card. */
function moveStoryFocus(dir: 1 | -1, reduced: boolean) {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("main a[data-story-link]"));
  if (links.length === 0) return;
  const cur = links.indexOf(document.activeElement as HTMLAnchorElement);
  let next: number;
  if (cur === -1) {
    const top = (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0) + 8;
    const firstVisible = links.findIndex((a) => (a.closest("[data-story-id]") ?? a).getBoundingClientRect().top >= top);
    next = firstVisible === -1 ? (dir > 0 ? 0 : links.length - 1) : firstVisible;
  } else {
    next = Math.min(links.length - 1, Math.max(0, cur + dir));
  }
  const link = links[next];
  link.focus({ preventScroll: true });
  (link.closest("[data-story-id]") ?? link).scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
}

export default function Dashboard() {
  const [news, setNews] = useState<NewsResponse | null>(null);
  const [scores, setScores] = useState<ScoresResponse | null>(null);
  const [markets, setMarkets] = useState<MarketsResponse | null>(null);
  const [errors, setErrors] = useState<Partial<Record<"news" | "scores" | "markets", string>>>({});
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  // Goes up on every refresh after the first load, so the trusted-sources blocks ask for a fresh copy too.
  const [refreshTick, setRefreshTick] = useState(0);
  const [now, setNow] = useState(0);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { saved, isSaved, toggle } = useSaved();
  const reduced = useReducedMotion();
  const reader = useReaderState(reduced);
  const matchSheet = useMatchSheetState(reduced);
  const alarmsSheet = useAlarmsSheetState(reduced);
  const sheetOpen = !!reader.state || !!matchSheet.state || !!alarmsSheet.state;
  const sheetOpenRef = useRef(false);
  useLayoutEffect(() => {
    sheetOpenRef.current = sheetOpen;
  });

  // ---------- loading data ----------

  const loadScores = useCallback(async (force = false) => {
    try {
      setScores((await getJson<ScoresResponse>("/api/scores", force)).data);
      setErrors((e) => ({ ...e, scores: undefined }));
    } catch (err) {
      setErrors((e) => ({ ...e, scores: (err as Error).message }));
    }
  }, []);

  const loadAll = useCallback(
    async (force = false) => {
      setLoading(true);
      // "fresh", or the time of the offline copy that was shown, or false if nothing came back.
      const run = async <T,>(key: "news" | "markets", path: string, set: (v: T) => void): Promise<"fresh" | number | false> => {
        try {
          const { data, savedAt } = await getJson<T>(path, force);
          set(data);
          setErrors((e) => ({ ...e, [key]: savedAt ? "offline" : undefined }));
          return savedAt ?? "fresh";
        } catch (err) {
          setErrors((e) => ({ ...e, [key]: (err as Error).message }));
          return false;
        }
      };
      const [newsGot] = await Promise.all([
        run<NewsResponse>("news", "/api/news", setNews),
        run<MarketsResponse>("markets", "/api/markets", setMarkets),
        loadScores(force),
      ]);
      // Offline: say how old the copy on screen is, not "just now".
      if (newsGot === "fresh") setUpdatedAt(Date.now());
      else if (typeof newsGot === "number") setUpdatedAt(newsGot);
      setNow(Date.now());
      setLoading(false);
    },
    [loadScores],
  );

  const refreshAll = useCallback(
    (force = false) => {
      setRefreshTick((t) => t + 1);
      return loadAll(force);
    },
    [loadAll],
  );

  // Errors outside any part's safety net (a button, a timer...) go to the server log too, so they can be fixed.
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError("Page script", e.error ?? e.message);
    // Update errors (files gone after an update) are handled by the reload script in the page's <head>.
    const onRejection = (e: PromiseRejectionEvent) => {
      if (!isUpdateError(e.reason)) reportError("Page script (async)", e.reason);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  // First load, the 5-minute auto-refresh, and a clock tick so "5m ago" stays correct. The news, scores and markets
  // last seen on this phone show straight away (and with no internet) while fresh ones load.
  useEffect(() => {
    setNow(Date.now());
    const lastNews = readSnapshot<NewsResponse>("/api/news", SNAPSHOT_AGE);
    const lastScores = readSnapshot<ScoresResponse>("/api/scores", SNAPSHOT_AGE);
    const lastMarkets = readSnapshot<MarketsResponse>("/api/markets", SNAPSHOT_AGE);
    if (lastNews) {
      setNews(lastNews.value);
      setUpdatedAt(lastNews.at);
    }
    if (lastScores) setScores(lastScores.value);
    if (lastMarkets) setMarkets(lastMarkets.value);
    void loadAll();
    const refresh = setInterval(() => void refreshAll(), AUTO_REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [loadAll, refreshAll]);

  // While a match is live, or one kicks off within 20 minutes (or should have started), update scores every minute.
  const scoresBusy = !!scores?.matches.some((m) => {
    if (m.state === "in") return true;
    const t = Date.parse(m.date);
    return m.state === "pre" && !m.calledOff && t - now < 20 * 60_000 && now - t < 3 * 60 * 60_000;
  });
  useEffect(() => {
    if (!scoresBusy) return;
    const id = setInterval(() => void loadScores(), LIVE_SCORES_MS);
    return () => clearInterval(id);
  }, [scoresBusy, loadScores]);

  // Coming back to the tab after a while (e.g. waking the laptop): refresh if the data is old.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && updatedAt && Date.now() - updatedAt > AUTO_REFRESH_MS) void refreshAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [updatedAt, refreshAll]);

  // ---------- tabs (remembered in the address bar, e.g. #football) ----------

  useEffect(() => {
    const fromHash = () => {
      const h = window.location.hash.slice(1) as Tab;
      setTab(TABS.includes(h) ? h : "all");
    };
    const onHashChange = () => {
      fromHash();
      window.scrollTo({ top: 0 });
    };
    fromHash();
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  /** Switch tab; `anchor` scrolls to a part of the new tab (e.g. the football news) once it's on screen. */
  const goTo = useCallback(
    (t: Tab, anchor?: string) => {
      setTab(t);
      const url = t === "all" ? window.location.pathname + window.location.search : `#${t}`;
      window.history.replaceState(null, "", url);
      window.scrollTo({ top: 0 });
      if (anchor) window.setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }), 60);
    },
    [reduced],
  );

  // ---------- focus mode (remembered in this browser) ----------

  useEffect(() => {
    try {
      setFocusMode(window.localStorage.getItem(FOCUS_KEY) === "1");
    } catch {
      // storage blocked: start with focus mode off
    }
  }, []);

  const toggleFocus = useCallback(() => {
    setFocusMode((on) => {
      try {
        window.localStorage.setItem(FOCUS_KEY, on ? "0" : "1");
      } catch {
        // fine, it just won't be remembered
      }
      return !on;
    });
  }, []);

  // ---------- keyboard: "/" search, "f" focus mode, j / k move between stories ----------

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheetOpenRef.current || e.metaKey || e.ctrlKey || e.altKey) return; // the reader and match sheet handle their own keys
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (typing) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "f") {
        e.preventDefault();
        toggleFocus();
      } else if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        moveStoryFocus(e.key === "j" ? 1 : -1, reduced);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleFocus, reduced]);

  // ---------- derived data ----------

  const feeds = useMemo(() => {
    const m = new Map<SectionId, SectionFeed>();
    news?.sections.forEach((s) => m.set(s.section, s));
    return m;
  }, [news]);

  const q = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!q) return [];
    let pool: NewsItem[] = [];
    if (tab === "saved") pool = saved;
    else for (const id of searchScope(tab)) pool = pool.concat(feeds.get(id)?.items ?? []);
    return pool
      .filter((it) => matches(it, q))
      .sort((a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0));
  }, [q, tab, feeds, saved]);

  const view = q ? `search-${tab}` : tab;
  useFocusZones(rootRef, focusMode, `${view}|${news ? 1 : 0}|${scores ? 1 : 0}|${markets ? 1 : 0}`);

  const serverDown = errors.news && !news;
  const rowProps = { now, isSaved, onToggleSave: toggle };
  const rootStyle = {
    ["--accent" as string]: tabAccent(tab),
    ["--accent-2" as string]: tab === "all" ? "var(--color-world)" : tabAccent(tab),
  } as CSSProperties;

  // ---------- page ----------

  return (
    <ReaderProvider value={reader.open}>
      <MatchSheetProvider value={matchSheet.open}>
        <div ref={rootRef} className="relative min-h-dvh" style={rootStyle} data-focus-mode={focusMode ? "" : undefined}>
          <div className="ambient" aria-hidden>
            <div className="ambient__grid" />
            <div className="ambient__glow ambient__glow--a" />
            <div className="ambient__glow ambient__glow--b" />
          </div>

          <div className="relative z-10" inert={sheetOpen}>
            <header className="glass sticky top-0 z-30" data-busy={loading ? "" : undefined}>
              <div className="mx-auto max-w-7xl px-4 sm:px-6">
                <div className="flex h-16 items-center gap-2.5 sm:gap-3">
                  <button type="button" onClick={() => goTo("all")} className="flex shrink-0 items-center gap-2.5 rounded-xl" aria-label="Pulse, go to overview">
                    <span className="relative grid size-9 place-items-center rounded-xl border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-surface text-[var(--accent)]">
                      <span aria-hidden className="logo-glow absolute inset-0 rounded-xl shadow-[0_0_18px_-2px_var(--accent)]" />
                      <PulseMark animated className="relative size-5" />
                    </span>
                    <span className="font-display text-[19px] font-bold tracking-tight max-[400px]:hidden">Pulse</span>
                  </button>

                  <label className="relative ml-1 flex min-w-0 flex-1 items-center sm:ml-4 sm:max-w-md">
                    <span className="sr-only">Search headlines</span>
                    <SearchIcon className="pointer-events-none absolute left-3.5 size-4 text-faint" />
                    <input
                      ref={searchRef}
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setQuery("");
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder={tab === "all" || tab === "athkar" ? "Search all headlines" : `Search ${tabLabel(tab)}`}
                      className="h-10 w-full rounded-xl border border-line-2 bg-surface/80 pl-10 pr-9 text-[14.5px] text-ink placeholder:text-faint focus:border-[color-mix(in_srgb,var(--accent)_70%,transparent)] focus:shadow-[0_0_22px_-6px_var(--accent)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
                    />
                    {query ? (
                      <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2 grid size-7 place-items-center rounded-lg text-muted hover:text-ink">
                        <CloseIcon className="size-3.5" />
                      </button>
                    ) : (
                      <kbd className="pointer-events-none absolute right-3 hidden rounded-md border border-line-2 px-1.5 font-mono text-[11px] text-faint sm:block">/</kbd>
                    )}
                  </label>

                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    <span className="hidden text-[12.5px] text-muted lg:block" aria-live="polite">
                      {loading ? "Updating…" : updatedAt ? `Updated ${clockTime(new Date(updatedAt).toISOString())}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={toggleFocus}
                      aria-pressed={focusMode}
                      className="icon-btn h-10 min-w-10 gap-2 px-2.5 text-[13.5px] font-medium sm:flex sm:px-3.5"
                      title="Focus mode: dims everything except what you're reading (shortcut: f)"
                    >
                      <FocusIcon className="size-[18px]" />
                      <span className="hidden sm:inline">Focus</span>
                      <span className="sr-only sm:hidden">Focus mode</span>
                    </button>
                    <button
                      type="button"
                      onClick={alarmsSheet.open}
                      aria-label="Alarms"
                      className="icon-btn h-10 min-w-10 gap-2 px-2.5 text-[13.5px] font-medium sm:flex sm:px-3.5"
                      title="Alarms: prayer alerts and your own alarms, as phone notifications"
                    >
                      <BellIcon className="size-[18px]" />
                      <span className="hidden sm:inline">Alarms</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void refreshAll(true)}
                      disabled={loading}
                      className="icon-btn h-10 min-w-10 gap-2 px-2.5 text-[13.5px] font-medium sm:flex sm:px-3.5"
                      aria-label="Refresh all feeds now"
                      title="Refresh now (also refreshes automatically every 5 minutes)"
                    >
                      <RefreshIcon className={`size-[18px] ${loading ? "animate-spin" : ""}`} />
                      <span className="hidden sm:inline">Refresh</span>
                    </button>
                  </div>
                </div>

                <TabBar tab={tab} goTo={goTo} savedCount={saved.length} reduced={reduced} />
              </div>
              <div className="neon-rule" aria-hidden />
            </header>

            <main className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10">
              {serverDown ? (
                <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-down/40 bg-down/10 px-5 py-4 text-[14.5px]">
                  <span>Pulse couldn&apos;t load the news ({errors.news}). Check the app is still running, then try again.</span>
                  <button type="button" onClick={() => void refreshAll(true)} className="pill" style={accentStyle(null, { ["--accent" as string]: "var(--color-down)" })}>
                    Try again
                  </button>
                </div>
              ) : null}

              <div key={view} className="fade-in">
                <Guard name="This page">
                {q ? (
                  <SearchResults query={query} tab={tab} results={searchResults} {...rowProps} />
                ) : tab === "all" ? (
                  <Overview
                    updatedAt={updatedAt}
                    refreshTick={refreshTick}
                    feeds={feeds}
                    newsLoaded={!!news}
                    scores={scores}
                    markets={markets}
                    errors={errors}
                    goTo={goTo}
                    {...rowProps}
                  />
                ) : tab === "saved" ? (
                  <SavedView items={saved} goTo={goTo} {...rowProps} />
                ) : tab === "athkar" ? (
                  <AthkarView now={now} />
                ) : (
                  <SectionView
                    key={tab}
                    id={tab}
                    feed={feeds.get(tab)}
                    newsLoaded={!!news}
                    scores={scores}
                    markets={markets}
                    errors={errors}
                    updatedAt={updatedAt}
                    refreshTick={refreshTick}
                    {...rowProps}
                  />
                )}
                </Guard>
              </div>
            </main>

            <footer className="border-t border-line">
              <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-8 text-[12.5px] leading-relaxed text-faint sm:px-6">
                <p>
                  Headlines, pictures and summaries come straight from each publisher&apos;s public RSS feed or free API. Tap a story to read
                  it here: the key points are the article&apos;s own sentences, picked automatically, and the original is always one tap away.
                  Subscriber-only stories show just the feed&apos;s summary. Trusted voices come from their own public Telegram, Bluesky and
                  YouTube accounts; builder finds from GitHub&apos;s and Hacker News&apos; APIs. Scores and match details: ESPN. Markets: Yahoo
                  Finance (may be delayed). Athkar: Hisn al-Muslim. Refreshes automatically every 5 minutes.
                </p>
                <p className="hidden sm:block">
                  Shortcuts: <span className="text-muted">/</span> search · <span className="text-muted">j</span> /{" "}
                  <span className="text-muted">k</span> move between stories · <span className="text-muted">Enter</span> open ·{" "}
                  <span className="text-muted">f</span> focus mode · <span className="text-muted">Esc</span> close
                </p>
              </div>
            </footer>
          </div>

          {reader.state ? (
            <Guard key={reader.state.index} name="The reader" fallback={() => <OpenFailed what="story" onClose={reader.close} />}>
              <Reader state={reader.state} now={now} isSaved={isSaved} onToggleSave={toggle} onGo={reader.go} onClose={reader.close} />
            </Guard>
          ) : null}
          <AppShell />
          {matchSheet.state ? (
            <Guard name="The match page" fallback={() => <OpenFailed what="match" onClose={matchSheet.close} />}>
              <MatchSheet state={matchSheet.state} now={now} onClose={matchSheet.close} />
            </Guard>
          ) : null}
          {alarmsSheet.state ? (
            <Guard name="Alarms" fallback={() => <OpenFailed what="alarms page" onClose={alarmsSheet.close} />}>
              <AlarmsSheet state={alarmsSheet.state} onClose={alarmsSheet.close} />
            </Guard>
          ) : null}
        </div>
      </MatchSheetProvider>
    </ReaderProvider>
  );
}

// ---------- tab bar with the sliding neon indicator ----------

function TabBar({ tab, goTo, savedCount, reduced }: { tab: Tab; goTo: (t: Tab) => void; savedCount: number; reduced: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const buttons = useRef(new Map<Tab, HTMLButtonElement>());
  const [ready, setReady] = useState(false);

  // Move the glowing bar under the active tab. Only `transform` changes, so the slide stays smooth.
  const place = useCallback(() => {
    const btn = buttons.current.get(tab);
    const bar = barRef.current;
    if (!btn || !bar) return;
    const inset = 12;
    bar.style.transform = `translateX(${btn.offsetLeft + inset}px) scaleX(${Math.max(btn.offsetWidth - inset * 2, 8) / 100})`;
  }, [tab]);

  useLayoutEffect(() => {
    place();
  }, [place]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    const ro = new ResizeObserver(() => place());
    buttons.current.forEach((b) => ro.observe(b));
    void document.fonts?.ready.then(place);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [place]);

  // On a phone the tabs scroll sideways: keep the active one in view.
  useEffect(() => {
    const nav = scrollRef.current;
    const btn = buttons.current.get(tab);
    if (!nav || !btn) return;
    const left = btn.offsetLeft - 16;
    const right = btn.offsetLeft + btn.offsetWidth + 16;
    const behavior = reduced ? "auto" : "smooth";
    if (left < nav.scrollLeft) nav.scrollTo({ left, behavior });
    else if (right > nav.scrollLeft + nav.clientWidth) nav.scrollTo({ left: right - nav.clientWidth, behavior });
  }, [tab, reduced]);

  return (
    <nav ref={scrollRef} className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Sections">
      <div className="relative flex w-max gap-1 pb-2.5" style={{ ["--accent" as string]: tabAccent(tab) } as CSSProperties}>
        {TABS.map((t) => {
          const active = tab === t;
          const meta = t !== "all" && t !== "saved" && t !== "athkar" ? SECTION_META[t] : null;
          const dot = meta ? accentStyle(meta.id) : t === "athkar" ? ({ ["--accent" as string]: tabAccent(t) } as CSSProperties) : undefined;
          return (
            <button
              key={t}
              ref={(el) => {
                if (el) buttons.current.set(t, el);
                else buttons.current.delete(t);
              }}
              type="button"
              onClick={() => goTo(t)}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors ${
                active ? "text-ink" : "text-muted hover:text-ink"
              }`}
              style={dot}
            >
              {dot ? <span className={`neon-dot size-1.5 transition-opacity duration-300 ${active ? "opacity-100" : "opacity-45"}`} aria-hidden /> : null}
              {tabLabel(t)}
              {t === "saved" && savedCount > 0 ? (
                <span className="rounded-full bg-banking/15 px-1.5 text-[11px] font-semibold text-banking">{savedCount}</span>
              ) : null}
            </button>
          );
        })}
        <span ref={barRef} aria-hidden className="tab-indicator" style={ready ? undefined : { transition: "none" }} />
      </div>
    </nav>
  );
}

// ---------- shared bits ----------

interface RowProps {
  now: number;
  isSaved: (id: string) => boolean;
  onToggleSave: (item: NewsItem) => void;
}

function BlockHeader({ id, title, sub, action }: { id: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id={id} className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 font-display text-[22px] font-semibold tracking-tight sm:text-[26px]">
          <span className="neon-dot size-2.5 self-center" aria-hidden />
          {title}
          {sub ? <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{sub}</span> : null}
        </h2>
        {action}
      </div>
      <div className="accent-rule" aria-hidden />
    </div>
  );
}

function SeeAll({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="pill group shrink-0">
      {label}
      <ArrowRightIcon className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
    </button>
  );
}

/** Shown instead of the reader or a match page if it crashes: a note at the bottom of the screen and a way to close it. */
function OpenFailed({ what, onClose }: { what: string; onClose: () => void }) {
  return (
    <div role="alert" className="fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-[16px] border border-line-2 bg-surface px-4 py-3 text-[14px] text-ink shadow-xl">
      <span>Couldn&apos;t open this {what}.</span>
      <button type="button" onClick={onClose} className="pill px-3 py-1.5 text-[13px]">
        Close
      </button>
    </div>
  );
}

function Unreachable() {
  return <p className="rounded-[18px] border border-line bg-surface px-5 py-6 text-[14.5px] text-muted">Couldn&apos;t reach these sources just now. Pulse will try again at the next refresh.</p>;
}

function SourceLine({ feed }: { feed: SectionFeed }) {
  return (
    <p className="mt-4 text-[12px] text-faint">
      From{" "}
      {feed.sources.map((s, i) => (
        <span key={s.id}>
          {i > 0 ? " · " : ""}
          <span className={s.ok ? "" : "text-down line-through"} title={s.ok ? `${s.count} items${s.error ? ` (${s.error})` : ""}` : `Not loading: ${s.hint ?? s.error}`}>
            {s.name}
          </span>
        </span>
      ))}
    </p>
  );
}

// ---------- the overview ("All" tab) ----------

function Overview(
  props: RowProps & {
    updatedAt: number | null;
    refreshTick: number;
    feeds: Map<SectionId, SectionFeed>;
    newsLoaded: boolean;
    scores: ScoresResponse | null;
    markets: MarketsResponse | null;
    errors: Partial<Record<string, string>>;
    goTo: (t: Tab, anchor?: string) => void;
  },
) {
  const { now, updatedAt, refreshTick, feeds, newsLoaded, scores, markets, errors, goTo, isSaved, onToggleSave } = props;
  const liveCount = scores?.matches.filter((m) => m.state === "in").length ?? 0;
  const transfers = useSocial<TransfersResponse>("/api/transfers", refreshTick);
  const trustedWorld = useSocial<TrustedResponse>("/api/trusted?section=world", refreshTick);
  const weather = useSocial<WeatherResponse>("/api/weather", refreshTick, 3 * 3_600_000); // old weather isn't worth showing
  // The map shows the major news: World & Politics (with Reuters, The Economist and Bellingcat), plus Markets
  // stories that name a country.
  const world = feeds.get("world");
  const banking = feeds.get("banking");
  const mapItems = useMemo(
    () => [...(world?.items ?? []), ...(trustedWorld.data?.trusted ?? []), ...(banking?.items ?? [])],
    [world, banking, trustedWorld.data],
  );

  return (
    <>
      <section data-zone="hero" className="relative isolate mb-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end lg:gap-8" aria-labelledby="today-heading">
        <Guard name="Weather picture" quiet>
          <WeatherBackdrop data={weather.data} />
        </Guard>
        <div className="rise">
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.22em] text-muted">{greeting(now)}</p>
          <h1 id="today-heading" className="mt-2 font-display text-[36px] font-semibold leading-[1.02] tracking-tight sm:text-[52px]">
            {now ? new Date(now).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : "Today"}
          </h1>
          <Guard name="Weather" quiet>
            <WeatherNow data={weather.data} error={weather.error} now={now} className="mt-4" />
          </Guard>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-muted">
            <span className="inline-flex items-center gap-2">
              <span className="neon-dot" aria-hidden />
              {updatedAt
                ? `Updated ${timeAgo(new Date(updatedAt).toISOString(), now)}${errors.news ? " · offline, showing the last copy" : ""}`
                : "Loading your feeds…"}
            </span>
            <span>Refreshes every 5 min</span>
            {liveCount > 0 ? (
              <button type="button" onClick={() => goTo("football")} className="inline-flex items-center gap-2 font-semibold text-ink hover:underline">
                <span className="ping" aria-hidden />
                {liveCount} live {liveCount === 1 ? "match" : "matches"}
              </button>
            ) : null}
          </p>
        </div>
        <div className="rise" style={{ ["--i" as string]: 1 } as CSSProperties}>
          <Guard name="Prayer times">
            <PrayerTimes />
          </Guard>
        </div>
      </section>

      <Guard name="The world news map">
        <NewsMap items={mapItems} now={now} loaded={newsLoaded} showMarkets className="mb-7" />
      </Guard>

      <Guard name="Live TV">
        <LiveTV className="mb-7" />
      </Guard>

      <section
        data-zone="section-athkar"
        className="mb-12"
        style={{ ["--accent" as string]: tabAccent("athkar") } as CSSProperties}
        aria-labelledby="block-athkar"
      >
        <BlockHeader id="block-athkar" title="Athkar" sub="Morning and evening remembrance. The tasbih counter is on the Athkar tab." />
        <Guard name="Athkar">
          <AthkarCard now={now} onOpen={() => goTo("athkar")} />
        </Guard>
      </section>

      <div data-zone="markets" className="rise mb-12" style={{ ["--i" as string]: 2 } as CSSProperties}>
        <Guard name="Markets" quiet>
          <TickerMarquee data={markets} error={errors.markets} />
        </Guard>
      </div>

      <section data-zone="scores" className="mb-14" style={accentStyle("football")} aria-labelledby="scores-heading">
        <BlockHeader
          id="scores-heading"
          title="Scores & fixtures"
          sub={liveCount > 0 ? `${liveCount} live now` : undefined}
          action={<SeeAll label="All matches" onClick={() => goTo("football")} />}
        />
        <Guard name="Scores">
          <ScoresStrip data={scores} now={now} error={errors.scores} />
        </Guard>
      </section>

      <div className="space-y-16">
        {SECTION_ORDER.map((id) => (
          <Guard key={id} name={SECTION_META[id].label}>
          <SectionBlock
            key={id}
            id={id}
            feed={feeds.get(id)}
            transfers={id === "football" ? transfers.data : null}
            newsLoaded={newsLoaded}
            goTo={goTo}
            now={now}
            isSaved={isSaved}
            onToggleSave={onToggleSave}
          />
          </Guard>
        ))}
      </div>
    </>
  );
}

/** One section on the overview: a big lead story and four compact ones (for Football, headlines and transfers take turns). */
function SectionBlock({
  id,
  feed,
  transfers,
  newsLoaded,
  goTo,
  ...row
}: RowProps & { id: SectionId; feed?: SectionFeed; transfers: TransfersResponse | null; newsLoaded: boolean; goTo: (t: Tab, anchor?: string) => void }) {
  const open = useOpenReader();
  const meta = SECTION_META[id];
  const shown = useMemo(() => {
    if (id === "football") return overviewFootball(feed?.items ?? [], transfers);
    if (id === "gaming") return overviewGaming(feed?.items ?? []);
    const { lead, rest } = splitLead(mixedTop(feed?.items ?? [], 8));
    return lead ? [lead, ...rest.slice(0, 4)] : [];
  }, [id, feed, transfers]);
  const count = feed?.items.length ?? 0;

  return (
    <section data-zone={`section-${id}`} style={accentStyle(id)} aria-labelledby={`block-${id}`}>
      <BlockHeader
        id={`block-${id}`}
        title={meta.label}
        sub={count > 0 ? `${count} stories` : undefined}
        action={<SeeAll label={count > 0 ? "See all" : "Open"} onClick={() => goTo(id)} />}
      />
      {!newsLoaded ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-5">
          <LeadSkeleton />
          <div className="grid content-start gap-3">
            {[0, 1, 2, 3].map((i) => (
              <RowSkeleton key={i} />
            ))}
          </div>
        </div>
      ) : shown.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-5">
          <LeadCard item={shown[0]} index={0} onOpen={() => open(shown, 0)} saved={row.isSaved(shown[0].id)} now={row.now} onToggleSave={row.onToggleSave} />
          <div className="grid content-start gap-3 lg:grid-rows-4 lg:content-stretch">
            {shown.slice(1).map((it, i) =>
              showsAsPost(it, transfers) ? (
                <PostCard key={it.id} item={it} list={shown} index={i + 1} saved={row.isSaved(it.id)} now={row.now} onToggleSave={row.onToggleSave} />
              ) : (
                <RowCard key={it.id} item={it} index={i + 1} onOpen={() => open(shown, i + 1)} saved={row.isSaved(it.id)} now={row.now} onToggleSave={row.onToggleSave} />
              ),
            )}
          </div>
        </div>
      ) : (
        <Unreachable />
      )}
      {feed ? <SourceLine feed={feed} /> : null}
    </section>
  );
}

// ---------- one section, full page ----------

function SectionView({
  id,
  feed,
  newsLoaded,
  scores,
  markets,
  errors,
  updatedAt,
  refreshTick,
  ...row
}: RowProps & {
  id: SectionId;
  feed?: SectionFeed;
  newsLoaded: boolean;
  scores: ScoresResponse | null;
  markets: MarketsResponse | null;
  errors: Partial<Record<string, string>>;
  updatedAt: number | null;
  refreshTick: number;
}) {
  const open = useOpenReader();
  const meta = SECTION_META[id];
  const [visible, setVisible] = useState(STEP);
  const [batchStart, setBatchStart] = useState(0);
  const [comp, setComp] = useState("all");
  const { lead, rest } = useMemo(() => splitLead(feed?.items ?? []), [feed]);
  const tiles = rest.slice(0, visible);
  const context = lead ? [lead, ...tiles] : tiles;

  // The trusted-sources blocks for this tab (each only asked for on its own tab).
  const transfers = useSocial<TransfersResponse>(id === "football" ? "/api/transfers" : null, refreshTick);
  const builders = useSocial<BuildersResponse>(id === "ai" ? "/api/builders" : null, refreshTick);
  const games = useSocial<GamesResponse>(id === "gaming" ? "/api/games" : null, refreshTick);
  const trusted = useSocial<TrustedResponse>(id === "banking" || id === "world" ? `/api/trusted?section=${id}` : null, refreshTick);
  // The world map also places Reuters', The Economist's and Bellingcat's stories.
  const mapItems = useMemo(() => [...(feed?.items ?? NO_ITEMS), ...(id === "world" ? (trusted.data?.trusted ?? []) : [])], [feed, id, trusted.data]);
  const compName = COMPETITIONS.find((c) => c.id === comp)?.name;

  const stories = !newsLoaded ? (
    <>
      <LeadSkeleton horizontal />
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <TileSkeleton key={i} />
        ))}
      </div>
    </>
  ) : lead ? (
    <>
      <LeadCard item={lead} horizontal index={0} onOpen={() => open(context, 0)} saved={row.isSaved(lead.id)} now={row.now} onToggleSave={row.onToggleSave} />
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((it, i) => (
          <TileCard
            key={it.id}
            item={it}
            index={Math.max(0, i - batchStart) + (batchStart ? 0 : 1)}
            onOpen={() => open(context, i + 1)}
            saved={row.isSaved(it.id)}
            now={row.now}
            onToggleSave={row.onToggleSave}
          />
        ))}
      </div>
      {rest.length > visible ? (
        <ShowMore
          remaining={rest.length - visible}
          step={STEP}
          onClick={() => {
            setBatchStart(visible);
            setVisible((v) => v + STEP);
          }}
        />
      ) : null}
    </>
  ) : (
    <Unreachable />
  );

  return (
    <div style={accentStyle(id)}>
      <header data-zone="intro" className="rise mb-10">
        <h1 className="neon-text flex items-center gap-3.5 font-display text-[36px] font-semibold leading-none tracking-tight sm:text-[52px]">
          <span className="neon-dot size-3" aria-hidden />
          {meta.label}
        </h1>
        <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-muted sm:text-[17px]">{BLURB[id]}</p>
      </header>

      {id === "world" ? (
        <Guard name="The world news map">
          <NewsMap items={mapItems} now={row.now} loaded={newsLoaded} showMarkets={false} className="mb-10" />
        </Guard>
      ) : null}

      {id === "banking" ? (
        <section data-zone="markets" className="mb-10" aria-label="Market indexes">
          <Guard name="Markets">
            <Ticker data={markets} error={errors.markets} />
          </Guard>
        </section>
      ) : null}

      {id === "football" ? (
        <>
          {/* Live now and Big matches, then the news (headlines and transfers), then the long lists (same competition filter). */}
          <section data-zone="scores" className="mb-12 rounded-[22px] border border-line bg-surface/70 p-4 sm:p-6" aria-labelledby="scores-panel-heading">
            <h2 id="scores-panel-heading" className="mb-4 font-display text-[20px] font-semibold tracking-tight">
              Scores &amp; fixtures
            </h2>
            <Guard name="Scores">
            <ScoresPanel
              data={scores}
              now={row.now}
              error={errors.scores}
              only={["live", "big"]}
              comp={comp}
              onComp={setComp}
              emptyText={`No ${compName ? `${compName} ` : ""}matches live or between top clubs right now. All fixtures and results are further down, after the news.`}
            />
            </Guard>
          </section>
          <Guard name="Football news">
          <FootballNews
            news={feed?.items ?? NO_ITEMS}
            newsLoaded={newsLoaded}
            transfers={transfers.data}
            transfersError={transfers.error}
            now={row.now}
            isSaved={row.isSaved}
            onToggleSave={row.onToggleSave}
          />
          </Guard>
          <section data-zone="fixtures" className="mb-12 rounded-[22px] border border-line bg-surface/70 p-4 sm:p-6" aria-labelledby="fixtures-panel-heading">
            <h2 id="fixtures-panel-heading" className="mb-4 flex flex-wrap items-baseline gap-x-3 font-display text-[20px] font-semibold tracking-tight">
              Fixtures &amp; results
              {compName ? <span className="font-sans text-[13px] font-medium tracking-normal text-muted">{compName} only (change it under Scores &amp; fixtures)</span> : null}
            </h2>
            <Guard name="Fixtures and results">
              <ScoresPanel data={scores} now={row.now} error={errors.scores} only={["upcoming", "results"]} comp={comp} onComp={setComp} filter={false} />
            </Guard>
          </section>
        </>
      ) : null}

      {/* League tables and leaders; they reload (from Pulse's 30-minute copy) whenever the page refreshes. */}
      {id === "football" ? (
        <Guard name="League tables">
          <Leagues refreshKey={updatedAt} />
        </Guard>
      ) : null}

      {id === "banking" || id === "world" ? (
        <Guard name="People you trust">
          <TrustedBlocks section={id} data={trusted.data} error={trusted.error} now={row.now} isSaved={row.isSaved} onToggleSave={row.onToggleSave} />
        </Guard>
      ) : null}

      {/* Football's stories are in its news block above, so it only has the prayer times and sources here, side by side. */}
      <div className={id === "football" ? "" : "grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_230px]"}>
        {id === "football" ? null : id === "gaming" ? (
          <div className="min-w-0">
            <Guard name="Gaming">
            <GamingView
              news={feed?.items ?? NO_ITEMS}
              newsLoaded={newsLoaded}
              games={games.data}
              gamesError={games.error}
              now={row.now}
              isSaved={row.isSaved}
              onToggleSave={row.onToggleSave}
            />
            </Guard>
          </div>
        ) : id === "ai" ? (
          <div className="min-w-0">
            <Guard name="AI">
            <BuildersView
              data={builders.data}
              error={builders.error}
              now={row.now}
              news={feed?.items ?? NO_ITEMS}
              newsLoaded={newsLoaded}
              isSaved={row.isSaved}
              onToggleSave={row.onToggleSave}
            />
            </Guard>
          </div>
        ) : (
          <section data-zone="stories" className="min-w-0" aria-label={`${meta.label} stories`}>
            {id === "banking" || id === "world" ? (
              <h2 className="mb-5 flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-tight sm:text-[21px]">
                <span className="neon-dot size-2" aria-hidden />
                Latest stories
              </h2>
            ) : null}
            <Guard name="Stories">{stories}</Guard>
          </section>
        )}

        <aside data-zone="sources" className={id === "football" ? "grid items-start gap-4 md:grid-cols-2" : "space-y-4 lg:sticky lg:top-40 lg:self-start"}>
          <Guard name="Prayer times">
            <PrayerTimes />
          </Guard>
          {feed ? (
            <div className="rounded-[18px] border border-line bg-surface/80 p-5">
              <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">{id === "ai" ? "News sources" : "Sources"}</h2>
              <ul className="space-y-2.5 text-[14px]">
                {feed.sources.map((s) => (
                  <li key={s.id}>
                    <div className="flex items-center justify-between gap-2">
                      <a href={s.homepage} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-2 text-ink hover:underline">
                        <span
                          className="neon-dot size-1.5"
                          style={{ ["--accent" as string]: s.ok ? "var(--color-up)" : "var(--color-down)" } as CSSProperties}
                          aria-hidden
                        />
                        <span className="truncate">{s.name}</span>
                        <ExternalIcon className="size-3 shrink-0 text-faint" />
                      </a>
                      {s.ok || !s.hint ? (
                        <span className={`shrink-0 text-[12.5px] ${s.ok ? "text-faint" : "text-down"}`}>{s.ok ? `${s.count}` : "not loading"}</span>
                      ) : null}
                    </div>
                    {/* Something you can fix (like a missing key): say what, under the name, so the name keeps its room. */}
                    {!s.ok && s.hint ? (
                      <p className="mt-1 pl-3.5 text-[12px] leading-snug text-muted">
                        <span className="text-down">Not loading.</span> {s.hint}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

// ---------- search results and saved ----------

function SearchResults({ query, tab, results, ...row }: RowProps & { query: string; tab: Tab; results: NewsItem[] }) {
  const open = useOpenReader();
  const [more, setMore] = useState({ query, count: STEP * 2 });
  const count = more.query === query ? more.count : STEP * 2;
  const shown = results.slice(0, count);
  return (
    <div data-zone="results">
      <h1 className="font-display text-[26px] font-semibold tracking-tight sm:text-[32px]">
        {results.length} {results.length === 1 ? "result" : "results"} for &ldquo;{query.trim()}&rdquo;
      </h1>
      <p className="mb-6 mt-1 text-[14px] text-muted">{tab === "all" || tab === "athkar" ? "Searching every section" : `Searching ${tabLabel(tab)}`}</p>
      {results.length === 0 ? (
        <p className="rounded-[18px] border border-line bg-surface px-5 py-6 text-[14.5px] text-muted">
          No headlines match. Try a different word, or switch to the All tab to search everything.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((it, i) => (
              <TileCard key={it.id} item={it} index={i % STEP} showSection onOpen={() => open(shown, i)} saved={row.isSaved(it.id)} now={row.now} onToggleSave={row.onToggleSave} />
            ))}
          </div>
          {results.length > count ? <ShowMore remaining={results.length - count} step={STEP} onClick={() => setMore({ query, count: count + STEP })} /> : null}
        </>
      )}
    </div>
  );
}

function SavedView({ items, goTo, ...row }: RowProps & { items: NewsItem[]; goTo: (t: Tab) => void }) {
  const open = useOpenReader();
  return (
    <div data-zone="saved" style={accentStyle("banking")}>
      <header className="rise mb-10">
        <h1 className="neon-text flex items-center gap-3.5 font-display text-[36px] font-semibold leading-none tracking-tight sm:text-[52px]">
          <span className="neon-dot size-3" aria-hidden />
          Saved
        </h1>
        <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
          Stories you bookmarked. They&apos;re kept in this browser, even after the news moves on.
        </p>
      </header>
      {items.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-line-2 bg-surface/60 px-6 py-12 text-center text-[15px] text-muted">
          <p className="text-ink">Nothing saved yet.</p>
          <p className="mt-1">Tap the bookmark on any story to keep it here.</p>
          <button type="button" onClick={() => goTo("all")} className="pill mt-5">
            Browse stories
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((it, i) => (
            <TileCard key={it.id} item={it} index={i} showSection onOpen={() => open(items, i)} saved={row.isSaved(it.id)} now={row.now} onToggleSave={row.onToggleSave} />
          ))}
        </div>
      )}
    </div>
  );
}
