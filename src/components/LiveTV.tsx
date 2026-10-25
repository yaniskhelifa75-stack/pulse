"use client";

// Live TV on the overview, right under the world map: live channels from YouTube (BBC News, Sky News, Al Jazeera,
// Bloomberg, talkSPORT...), grouped News / Finance / Football. The channel list is in src/lib/sources.ts.
// - It uses YouTube's own embedded player only (youtube-nocookie.com), and Pulse's server never downloads YouTube
//   pages. Which stream plays, best first: the one found with YOUTUBE_API_KEY (if set, see src/lib/liveTv.ts),
//   the fixed stream link in sources.ts, or YouTube's "live_stream?channel=" link.
// - It starts by itself, muted, when you scroll to it (browsers only allow sound after a tap), with a big
//   "Tap to unmute" button. It pauses when you scroll away and lets go of the stream after 2 minutes out of view,
//   to save data. It doesn't start by itself under Reduce motion, with the phone's data saver on, or after Stop.
// - Picking another channel swaps the player. The last channel is remembered in this browser.
// - With a YouTube key, a channel that isn't live shows "not live right now" instead of YouTube's error.
// - On iPhone it plays inside the page (playsinline) instead of jumping to full screen.

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { LIVE_TV_CHANNELS, type TvGroup } from "@/lib/sources";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { CloseIcon } from "./Icons";

const STORAGE_KEY = "pulse.tv.v1";
const GROUPS: TvGroup[] = ["News", "Finance", "Football"];
const ACCENT = { ["--accent" as string]: "var(--color-tv)", ["--i" as string]: 1 } as CSSProperties;
const PLAYER_ORIGIN = "https://www.youtube-nocookie.com";
const LET_GO_AFTER_MS = 2 * 60 * 1000;

type Channel = (typeof LIVE_TV_CHANNELS)[number];
type Lookup = { videoId: string | null; configured: boolean };

function embedUrl(channel: Channel, found: Lookup | undefined, muted: boolean): string {
  const videoId = found?.videoId ?? channel.videoId;
  const params = new URLSearchParams({
    autoplay: "1",
    mute: muted ? "1" : "0",
    playsinline: "1",
    rel: "0",
    enablejsapi: "1", // lets Pulse pause, resume and unmute it
    origin: window.location.origin,
  });
  if (!videoId) params.set("channel", channel.id);
  return `${PLAYER_ORIGIN}/embed/${videoId ? encodeURIComponent(videoId) : "live_stream"}?${params}`;
}

// What the server found for each channel this page visit.
const found = new Map<string, Lookup>();

async function lookUp(channelId: string): Promise<void> {
  try {
    const r = await fetch(`/api/live-tv?channel=${encodeURIComponent(channelId)}`, { signal: AbortSignal.timeout(4000) });
    const d = (await r.json()) as Partial<Lookup>;
    found.set(channelId, r.ok ? { videoId: d.videoId ?? null, configured: !!d.configured } : { videoId: null, configured: false });
  } catch {
    found.set(channelId, { videoId: null, configured: false });
  }
}

/** True when the phone or browser has asked to save data. */
function wantsToSaveData(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return conn?.saveData === true;
}

export function LiveTV({ className = "" }: { className?: string }) {
  const headingId = useId();
  const reduced = useReducedMotion();
  const [channelId, setChannelId] = useState(LIVE_TV_CHANNELS[0].id);
  const [playing, setPlaying] = useState(false);
  const [stopped, setStopped] = useState(false); // pressed Stop: don't start again by itself
  const [visible, setVisible] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const soundOnRef = useRef(false);
  const [lookups, setLookups] = useState(0); // bumped when a lookup finishes, to show the player
  const channel = LIVE_TV_CHANNELS.find((c) => c.id === channelId) ?? LIVE_TV_CHANNELS[0];
  const info = found.get(channel.id);
  const offAir = !!info && info.configured && info.videoId === null && !channel.videoId;
  // Unmuting mustn't reload the player, so the address only changes with the channel (or the stream found).
  const src = useMemo(
    () => (playing && info && !offAir ? embedUrl(channel, info, !soundOnRef.current) : null),
    [playing, channel, info, offAir, lookups],
  );
  const sectionRef = useRef<HTMLElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const posterRef = useRef<HTMLButtonElement>(null);

  const command = (func: string, args: unknown[] = []) => {
    frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), PLAYER_ORIGIN);
  };

  // Is Live TV on screen?
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Start by itself when it comes on screen.
  useEffect(() => {
    if (visible && !playing && !stopped && !reduced && !wantsToSaveData()) setPlaying(true);
  }, [visible, playing, stopped, reduced]);

  // Pause when scrolled away, carry on when back; let go of the stream after 2 minutes away.
  useEffect(() => {
    if (!playing) return;
    if (visible) {
      command("playVideo");
      return;
    }
    command("pauseVideo");
    const letGo = setTimeout(() => setPlaying(false), LET_GO_AFTER_MS);
    return () => clearTimeout(letGo);
  }, [visible, playing]);

  // Ask the server which stream is live (quick, and free without a key).
  useEffect(() => {
    if (!playing || found.has(channel.id)) return;
    let live = true;
    void lookUp(channel.id).then(() => {
      if (live) setLookups((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [playing, channel.id]);

  // After pressing Play or Stop the button disappears, so keyboard focus moves to the player or the poster.
  // (Starting by itself never moves focus.)
  const moveFocus = useRef(false);
  useEffect(() => {
    if (!moveFocus.current) return;
    const target = playing ? frameRef.current : posterRef.current;
    if (!target) return; // the player isn't there yet: try again when it appears
    moveFocus.current = false;
    target.focus();
  }, [playing, src]);
  const play = (on: boolean) => {
    moveFocus.current = true;
    setStopped(!on);
    setPlaying(on);
  };

  const unmute = () => {
    command("unMute");
    command("setVolume", [100]);
    soundOnRef.current = true;
    setSoundOn(true);
  };

  // The last channel you watched, remembered in this browser.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && LIVE_TV_CHANNELS.some((c) => c.id === saved)) setChannelId(saved);
    } catch {
      // storage blocked: start with the first channel
    }
  }, []);

  const choose = (id: string) => {
    setChannelId(id);
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // fine, it just won't be remembered
    }
  };

  return (
    <section ref={sectionRef} data-zone="tv" aria-labelledby={headingId} className={`tv-card rise ${className}`} style={ACCENT}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <h2 id={headingId} className="flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-tight sm:text-[21px]">
            <span className="neon-dot" aria-hidden />
            Live TV
          </h2>
          <p className="mt-1 text-[13px] text-muted">Live news, markets and football from YouTube. It starts muted when you scroll here.</p>
        </div>
        {playing ? (
          <button type="button" onClick={() => play(false)} className="pill shrink-0" aria-label={`Stop ${channel.name}`}>
            <CloseIcon className="size-3.5" />
            Stop
          </button>
        ) : null}
      </div>

      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-5">
        <div className="min-w-0">
          <div className="tv-screen">
            {playing && offAir ? (
              <div className="tv-poster" role="status">
                <span className="tv-poster__grid" aria-hidden />
                <span className="relative flex flex-col items-center gap-2 px-4 text-center">
                  <span className="tv-poster__name">{channel.name}</span>
                  <span className="text-[13.5px] text-muted">Isn&apos;t live right now. Pick another channel.</span>
                </span>
              </div>
            ) : playing && !src ? (
              <div className="tv-poster" role="status">
                <span className="tv-poster__grid" aria-hidden />
                <span className="relative flex flex-col items-center gap-3 px-4 text-center">
                  <span className="tv-poster__name">{channel.name}</span>
                  <span className="text-[13px] text-muted">Finding the live stream…</span>
                </span>
              </div>
            ) : playing && src ? (
              <>
                <iframe
                  ref={frameRef}
                  key={src}
                  src={src}
                  title={`${channel.name}, live on YouTube`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="absolute inset-0 size-full border-0"
                />
                {!soundOn ? (
                  <button type="button" onClick={unmute} className="tv-unmute" aria-label={`Turn on the sound for ${channel.name}`}>
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M11 5 6 9H3v6h3l5 4z" />
                      <path d="m17 9 4 6M21 9l-4 6" />
                    </svg>
                    Tap to unmute
                  </button>
                ) : null}
              </>
            ) : (
              <button ref={posterRef} type="button" onClick={() => play(true)} className="tv-poster group" aria-label={`Play ${channel.name} live`}>
                <span className="tv-poster__grid" aria-hidden />
                <span className="relative flex flex-col items-center gap-3 px-4 text-center sm:gap-4">
                  <span className="chip">
                    <span className="ping" aria-hidden />
                    {channel.group} · live on YouTube
                  </span>
                  <span className="tv-poster__name">{channel.name}</span>
                  <span className="tv-play" aria-hidden>
                    <svg viewBox="0 0 24 24" className="ml-1 size-7 sm:size-9" fill="currentColor" aria-hidden>
                      <path d="M7 4.5v15l12-7.5z" />
                    </svg>
                  </span>
                  {channel.note ? <span className="text-[12.5px] text-muted">{channel.note}</span> : null}
                </span>
              </button>
            )}
          </div>
          <p className="mt-2.5 text-[12px] leading-relaxed text-faint">
            Plays with YouTube&apos;s own player, muted until you tap Unmute. It pauses when you scroll away.
          </p>
        </div>

        <div className="space-y-4">
          {GROUPS.map((g) => {
            const list = LIVE_TV_CHANNELS.filter((c) => c.group === g);
            if (list.length === 0) return null;
            return (
              <div key={g} role="group" aria-label={`${g} channels`}>
                <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-[0.14em] text-faint">{g}</p>
                <div className="flex flex-wrap gap-2">
                  {list.map((c) => (
                    <button key={c.id} type="button" onClick={() => choose(c.id)} aria-pressed={c.id === channel.id} className="pill">
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
