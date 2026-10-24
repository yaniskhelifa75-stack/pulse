"use client";

// Focus mode: parts of the page marked with data-zone are dimmed, except the one you're reading.
// "The one you're reading" is whichever zone sits about a third of the way down the screen, or the one
// you last moved the mouse over or tabbed into. Attributes are set directly on the page, so scrolling
// doesn't re-render React.

import { useEffect, type RefObject } from "react";

export function useFocusZones(rootRef: RefObject<HTMLElement | null>, enabled: boolean, key: string): void {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const zones = () => Array.from(root.querySelectorAll<HTMLElement>("[data-zone]"));

    if (!enabled) {
      for (const z of zones()) z.removeAttribute("data-active");
      return;
    }

    let current: HTMLElement | null = null;
    const setActive = (el: HTMLElement | null) => {
      if (el === current && el?.hasAttribute("data-active")) return;
      current = el;
      for (const z of zones()) z.toggleAttribute("data-active", z === el);
    };

    let raf = 0;
    const probe = () => {
      raf = 0;
      const header = document.querySelector("header");
      const line = Math.max((header?.getBoundingClientRect().bottom ?? 0) + 24, window.innerHeight * 0.33);
      let best: HTMLElement | null = null;
      let bestDist = Infinity;
      for (const z of zones()) {
        const r = z.getBoundingClientRect();
        if (r.height === 0) continue;
        const d = r.top > line ? r.top - line : r.bottom < line ? line - r.bottom : 0;
        if (d < bestDist) {
          bestDist = d;
          best = z;
        }
      }
      setActive(best);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(probe);
    };
    const fromEvent = (e: Event) => {
      const z = (e.target as Element | null)?.closest?.("[data-zone]");
      if (z instanceof HTMLElement && root.contains(z)) setActive(z);
    };

    probe();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    root.addEventListener("pointermove", fromEvent, { passive: true });
    root.addEventListener("focusin", fromEvent);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      root.removeEventListener("pointermove", fromEvent);
      root.removeEventListener("focusin", fromEvent);
    };
  }, [rootRef, enabled, key]);
}
