"use client";

// The frame shared by the story reader and the match sheet: a dimmed backdrop and a panel that slides in
// from the right on a computer and up from the bottom on a phone. While it's open the page behind can't
// scroll, keyboard focus moves into the panel, and closing lets the slide-out play before it's removed.

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** No page scrolling behind an open panel. */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [active]);
}

/** Once `closing` is set, wait for the slide-out animation (none under Reduce motion), then call `done`. */
export function useCloseAfterAnimation(closing: boolean, reducedMotion: boolean, done: () => void): void {
  const doneRef = useRef(done);
  useEffect(() => {
    doneRef.current = done;
  });
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => doneRef.current(), reducedMotion ? 0 : 250);
    return () => window.clearTimeout(t);
  }, [closing, reducedMotion]);
}

export function Sheet({
  closing,
  onClose,
  labelledBy,
  style,
  wide = false,
  tall = false,
  children,
}: {
  closing: boolean;
  onClose: () => void;
  /** The id of the panel's heading, read out by screen readers. */
  labelledBy: string;
  style?: CSSProperties;
  /** A little wider on computers (the match sheet's lineups need the room). */
  wide?: boolean;
  /** Always the full height on phones, not just as tall as its content (the Quran's pages need a fixed size). */
  tall?: boolean;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Move keyboard focus into the panel when it opens.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="fixed inset-0 z-50" data-state={closing ? "closing" : "open"} style={style}>
      <div className="reader-backdrop absolute inset-0 bg-[#020308]/75 backdrop-blur-[3px]" onClick={onClose} aria-hidden />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`reader-panel absolute inset-x-0 bottom-0 flex max-h-[92dvh] ${tall ? "h-[92dvh] sm:h-auto" : ""} flex-col overflow-hidden rounded-t-[26px] border-t border-line-2 bg-surface shadow-[0_-30px_80px_-20px_rgb(0_0_0/0.8)] outline-none sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:rounded-none sm:border-l sm:border-t-0 ${
          wide ? "sm:w-[min(640px,100vw)]" : "sm:w-[min(580px,100vw)]"
        }`}
      >
        {/* Neon edge along the side of the panel (top edge on phones). */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[var(--accent)] opacity-70 shadow-[0_0_14px_var(--accent)] sm:inset-x-auto sm:inset-y-0 sm:left-0 sm:h-auto sm:w-px" />
        <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-2 sm:hidden" />
        {children}
      </div>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-grid min-w-[22px] place-items-center rounded-md border border-line-2 bg-surface-2 px-1.5 font-mono text-[11px] leading-5 text-ink">
      {children}
    </kbd>
  );
}
