"use client";

// Turns on Pulse's offline helper (public/sw.js) once the page has loaded, in the live app only (not while developing,
// where files change all the time).
// Keeping up to date: the helper shows the page kept on the phone (so Pulse opens instantly), which can be an older
// version. So when Pulse opens, and when you come back to it after 5 minutes away, the page asks /api/version which
// version is live; if it's newer, Pulse switches to it at once ("/?update=...", which the helper fetches fresh). Only
// one try per new version: if that still shows the old one, or you come back sooner, a small note offers to reload.
// When an alarm notification is tapped while Pulse is already open, the helper asks the page to show the right tab
// (the Athkar tab for a prayer alert): it's done here by changing the address's #tab, without reloading.

import { useEffect, useState } from "react";

/** This page's own version, built in (next.config.ts). */
const BUILD = process.env.PULSE_BUILD;
/** The version this tab last switched to, so a switch that didn't work is never retried in a loop. */
const TRIED_KEY = "pulse.updateTo";
const AWAY_MS = 5 * 60_000;

/** Opens the newest Pulse: the helper fetches "/?update=..." from the server instead of using the kept page. */
function openNewest(build = "1"): void {
  window.location.replace(`/?update=${encodeURIComponent(build.slice(0, 12))}${window.location.hash}`);
}

async function liveBuild(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return null;
    const { build } = (await res.json()) as { build?: unknown };
    return typeof build === "string" && build ? build : null;
  } catch {
    return null; // offline: stay on this version
  }
}

export function AppShell() {
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;

    // Just switched to a new version: tidy "?update=..." out of the address.
    const here = new URL(window.location.href);
    if (here.searchParams.has("update")) {
      here.searchParams.delete("update");
      window.history.replaceState(window.history.state, "", here.pathname + here.search + here.hash);
    }

    let live = true;
    let hiddenAt = 0;
    const check = async (maySwitch: boolean) => {
      const build = await liveBuild();
      if (!live || !build || !BUILD || build === BUILD) return;
      let tried: string | null = null;
      try {
        tried = window.sessionStorage.getItem(TRIED_KEY);
      } catch {
        // storage blocked: treat as not tried
      }
      if (maySwitch && tried !== build) {
        try {
          window.sessionStorage.setItem(TRIED_KEY, build);
        } catch {
          // fine
        }
        openNewest(build);
        return;
      }
      setUpdated(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      // Back after a while: switch quietly. Back after a moment (maybe mid-read): just offer it.
      void check(hiddenAt > 0 && Date.now() - hiddenAt > AWAY_MS);
    };
    void check(true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const onMessage = (e: MessageEvent) => {
      const msg = e.data as { type?: string; url?: string } | null;
      if (msg?.type === "pulse-updated") setUpdated(true);
      if (msg?.type === "pulse-open" && typeof msg.url === "string") {
        try {
          const url = new URL(msg.url, window.location.href);
          if (url.origin === window.location.origin && url.hash && url.hash !== window.location.hash) window.location.hash = url.hash;
        } catch {
          // not a usable address: stay where we are
        }
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    const register = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      window.removeEventListener("load", register);
    };
  }, []);

  if (!updated) return null;
  return (
    <div role="status" className="fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-[16px] border border-line-2 bg-surface px-4 py-3 text-[14px] text-ink shadow-xl">
      <span>Pulse was updated.</span>
      <span className="flex gap-2">
        <button type="button" onClick={() => setUpdated(false)} className="pill px-3 py-1.5 text-[13px]">
          Later
        </button>
        <button type="button" onClick={() => openNewest()} className="cta h-8 px-3 text-[13px]">
          Reload
        </button>
      </span>
    </div>
  );
}
