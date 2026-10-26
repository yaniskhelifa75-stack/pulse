"use client";

// X's own embedded post (platform.twitter.com/embed, X's official way for other sites to show a post), used in the
// reader for Fabrizio Romano's posts: it plays the post's video (or shows its photos) inside Pulse.
// - Pulse can't tell a video from a photo beforehand (Telegram's copy only has a still, and X's data endpoints ask
//   apps not to read them), so every post that links to X opens this way.
// - It loads only when the post is opened, with X's "do not track" setting and the dark theme. X tells the page how
//   tall the post is (postMessage), so the frame grows to fit. If it hasn't drawn after 10 seconds (X down or
//   blocked), the reader shows Pulse's own copy: the picture and the text.

import { useEffect, useId, useRef, useState } from "react";
import type { NewsItem } from "@/lib/types";

const ORIGIN = "https://platform.twitter.com";
const GIVE_UP_MS = 10_000;

/** The X post a Telegram post was copied from (its "Open on X" link), if any. */
export function xStatusId(item: NewsItem): string | null {
  if (item.kind !== "post") return null;
  for (const l of item.links ?? []) {
    const m = l.url.match(/^https:\/\/(?:x|twitter)\.com\/\w+\/status\/(\d+)/);
    if (m) return m[1];
  }
  return null;
}

interface EmbedMessage {
  method?: string;
  id?: string;
  params?: { height?: number }[];
}

export function XPost({ id, title, onState }: { id: string; title: string; onState: (state: "ready" | "failed") => void }) {
  const embedId = `pulse-x-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [height, setHeight] = useState(0);
  const [ready, setReady] = useState(false);
  const report = useRef(onState);
  useEffect(() => {
    report.current = onState;
  }, [onState]);

  useEffect(() => {
    let settled = false;
    const settle = (state: "ready" | "failed") => {
      if (settled) return;
      settled = true;
      if (state === "ready") setReady(true);
      report.current(state);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== ORIGIN) return;
      // X sends its messages as JSON text in some browsers and as plain objects in others.
      let msg: EmbedMessage | undefined;
      try {
        const data: unknown = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        msg = (data as { "twttr.embed"?: EmbedMessage } | null)?.["twttr.embed"];
      } catch {
        return;
      }
      if (!msg || msg.id !== embedId) return;
      if (msg.method === "twttr.private.resize") {
        const h = Number(msg.params?.[0]?.height);
        if (h > 0) setHeight(Math.ceil(h));
      } else if (msg.method === "twttr.private.rendered") {
        settle("ready");
      }
    };
    window.addEventListener("message", onMessage);
    const timer = window.setTimeout(() => settle("failed"), GIVE_UP_MS);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, [embedId]);

  const params = new URLSearchParams({ id, embedId, theme: "dark", dnt: "true", lang: "en", hideThread: "true" });
  return (
    <div className={`overflow-hidden rounded-[14px] ${ready ? "" : "shimmer"}`} style={{ minHeight: ready ? undefined : 420 }}>
      <iframe
        src={`${ORIGIN}/embed/Tweet.html?${params}`}
        title={`${title}, on X`}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        className={`block w-full border-0 transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`}
        style={{ height: height || 420, colorScheme: "dark" }}
      />
    </div>
  );
}
