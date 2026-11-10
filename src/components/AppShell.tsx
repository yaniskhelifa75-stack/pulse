"use client";

// Turns on Pulse's offline helper (public/sw.js) once the page has loaded, in the live app only (not while developing,
// where files change all the time). When the helper finds a new version of Pulse in the background, a small note
// offers to reload; otherwise the new version simply shows the next time Pulse opens.
// When an alarm notification is tapped while Pulse is already open, the helper asks the page to show the right tab
// (the Athkar tab for a prayer alert): it's done here by changing the address's #tab, without reloading.

import { useEffect, useState } from "react";

export function AppShell() {
  const [updated, setUpdated] = useState(false);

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
        <button type="button" onClick={() => window.location.reload()} className="cta h-8 px-3 text-[13px]">
          Reload
        </button>
      </span>
    </div>
  );
}
