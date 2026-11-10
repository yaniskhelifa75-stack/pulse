"use client";

// The live world news map: a dark neon map with a glowing dot on each country in the major news
// (World & Politics, plus Markets stories that name a country), and a "Hotspots" list beside it.
// Hover or focus a dot to see the top headline; click or tap it (or a Hotspots row) to list that
// place's stories; click a story to read it in the reader (j / k move through that place's stories).

import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";
import { timeAgo } from "@/lib/format";
import { FRESH_MS, MAP_RANGES, buildHotspots, project, type Hotspot, type MapProjection, type MapRange } from "@/lib/geo/locate";
import { SECTION_META, accentStyle } from "@/lib/sections";
import type { NewsItem } from "@/lib/types";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { ArrowRightIcon } from "./Icons";
import { useOpenReader } from "./Reader";

// ---------- map shapes, served by the app itself (public/maps/world-110m.json) ----------

interface WorldShapes {
  w: number;
  h: number;
  projection: MapProjection;
  grid: string;
  countries: { id: string; n: string; d: string; c: [number, number] }[];
}

let shapesPromise: Promise<WorldShapes> | null = null;
function loadShapes(): Promise<WorldShapes> {
  shapesPromise ??= fetch("/maps/world-110m.json")
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<WorldShapes>;
    })
    .catch((err: unknown) => {
      shapesPromise = null; // try again next time
      throw err;
    });
  return shapesPromise;
}

function useWorldShapes(): { shapes: WorldShapes | null; failed: boolean } {
  const [state, setState] = useState<{ shapes: WorldShapes | null; failed: boolean }>({ shapes: null, failed: false });
  useEffect(() => {
    let alive = true;
    loadShapes().then(
      (shapes) => alive && setState({ shapes, failed: false }),
      () => alive && setState({ shapes: null, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** Phones and tablets: markers keep a finger's width apart. */
function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(pointer: coarse)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(pointer: coarse)").matches,
    () => false,
  );
}

const RANGE_KEY = "pulse.mapRange.v1";
/** Below this width (in pixels) the map is phone-sized and shows only the busiest places. */
const SMALL_MAP = 560;
const SMALL_MAP_MAX = 12;
const TONE: Record<Hotspot["tone"], string> = { world: SECTION_META.world.accent, banking: SECTION_META.banking.accent };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// ---------- marker layout: nudge dots apart where they overlap (Europe, the Middle East) ----------

interface Laid {
  spot: Hotspot;
  /** True position and drawn position, in map units (the 1000-wide drawing). */
  ax: number;
  ay: number;
  x: number;
  y: number;
  /** Dot and tap-area sizes in screen pixels. */
  d: number;
  hit: number;
}

function layoutMarkers(spots: Hotspot[], anchorOf: (s: Hotspot) => [number, number] | null, boxW: number, mapW: number, mapH: number, coarse: boolean): Laid[] {
  const scale = boxW / mapW;
  const small = boxW < SMALL_MAP;
  const nodes = spots.flatMap((spot) => {
    const a = anchorOf(spot);
    if (!a) return [];
    const d = Math.min(28, 8 + 4 * Math.sqrt(spot.stories.length)) * (small ? 0.82 : 1);
    const hit = coarse ? Math.max(28, d + 10) : Math.max(22, d + 8);
    return [{ spot, ax: a[0], ay: a[1], px: a[0] * scale, py: a[1] * scale, d, hit }];
  });
  const W = mapW * scale;
  const H = mapH * scale;
  // A few rounds of gently pushing overlapping dots apart; big dots move less than small ones.
  for (let round = 0; round < 90; round++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const need = coarse ? Math.max(21, (a.d + b.d) / 2 + 5) : (a.d + b.d) / 2 + 5;
        let dx = b.px - a.px;
        let dy = b.py - a.py;
        let dist = Math.hypot(dx, dy);
        if (dist >= need) continue;
        if (dist < 0.01) {
          dx = Math.cos(j * 2.4);
          dy = Math.sin(j * 2.4);
          dist = 1;
        }
        const push = need - dist;
        const ma = a.d * a.d;
        const mb = b.d * b.d;
        const ux = dx / dist;
        const uy = dy / dist;
        a.px -= ux * push * (mb / (ma + mb));
        a.py -= uy * push * (mb / (ma + mb));
        b.px += ux * push * (ma / (ma + mb));
        b.py += uy * push * (ma / (ma + mb));
        moved = true;
      }
    }
    for (const n of nodes) {
      const r = n.d / 2 + 3;
      n.px = Math.min(W - r, Math.max(r, n.px));
      n.py = Math.min(H - r, Math.max(r, n.py));
    }
    if (!moved) break;
  }
  return nodes.map((n) => ({ spot: n.spot, ax: n.ax, ay: n.ay, x: n.px / scale, y: n.py / scale, d: n.d, hit: n.hit }));
}

// ---------- the static map drawing (never changes, so it's drawn once) ----------

const Land = memo(function Land({ shapes }: { shapes: WorldShapes }) {
  return (
    <>
      <path d={shapes.grid} className="map-grid" />
      <g>
        {shapes.countries.map((c) => (
          <path key={c.id} d={c.d} className="map-land" />
        ))}
      </g>
    </>
  );
});

// ---------- the map card ----------

export function NewsMap({
  items,
  now,
  loaded,
  showMarkets,
  className = "",
}: {
  /** World stories, plus Markets stories on the overview. */
  items: NewsItem[];
  now: number;
  loaded: boolean;
  showMarkets: boolean;
  className?: string;
}) {
  const uid = useId();
  const headingId = `${uid}-map-heading`;
  const panelId = `${uid}-map-panel`;
  const open = useOpenReader();
  const reduced = useReducedMotion();
  const coarse = useCoarsePointer();
  const { shapes, failed } = useWorldShapes();

  const [range, setRange] = useState<MapRange>("24h");
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [boxW, setBoxW] = useState(0);

  const boxRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const placeHeadingRef = useRef<HTMLHeadingElement>(null);
  const markerRefs = useRef(new Map<string, HTMLButtonElement>());
  const focusPanel = useRef(false);
  const returnTo = useRef<{ code: string; via: "marker" | "row" } | null>(null);

  // Remember the time range in this browser.
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(RANGE_KEY);
      if (v && MAP_RANGES.some((r) => r.id === v)) setRange(v as MapRange);
    } catch {
      // storage blocked: keep 24h
    }
  }, []);
  const chooseRange = (r: MapRange) => {
    setRange(r);
    try {
      window.localStorage.setItem(RANGE_KEY, r);
    } catch {
      // fine, it just won't be remembered
    }
  };

  // Track the map's width so dots can be nudged apart by real screen distance.
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    setBoxW(el.clientWidth);
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    // The "new" rings ripple only while the map is on screen (scrolled away, they'd keep the phone busy for nothing).
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => el.toggleAttribute("data-offscreen", !e.isIntersecting));
    io?.observe(el);
    return () => {
      ro.disconnect();
      io?.disconnect();
    };
  }, []);

  const windowMs = MAP_RANGES.find((r) => r.id === range)?.ms ?? MAP_RANGES[1].ms;
  const hotspots = useMemo(() => (now ? buildHotspots(items, now, windowMs) : []), [items, now, windowMs]);
  const storyCount = useMemo(() => new Set(hotspots.flatMap((h) => h.stories.map((s) => s.id))).size, [hotspots]);
  const maxCount = hotspots[0]?.stories.length ?? 1;

  const shapeById = useMemo(() => new Map(shapes?.countries.map((c) => [c.id, c]) ?? []), [shapes]);
  const anchorOf = useCallback(
    (s: Hotspot): [number, number] | null => {
      if (!shapes) return null;
      if (s.place.at) return project(s.place.at, shapes.projection);
      return shapeById.get(s.place.shape)?.c ?? null;
    },
    [shapes, shapeById],
  );
  // A phone-sized map only has room for the busiest places; the Hotspots list below still has them all.
  const cap = boxW > 0 && boxW < SMALL_MAP ? SMALL_MAP_MAX : Infinity;
  const mapSpots = useMemo(() => {
    if (hotspots.length <= cap) return hotspots;
    const top = hotspots.slice(0, cap);
    const open = hotspots.find((h) => h.place.code === selected);
    return open && !top.includes(open) ? [...top, open] : top;
  }, [hotspots, cap, selected]);
  const laid = useMemo(
    () => (shapes && boxW > 0 ? layoutMarkers(mapSpots, anchorOf, boxW, shapes.w, shapes.h, coarse) : []),
    [shapes, boxW, mapSpots, anchorOf, coarse],
  );

  const spot = selected ? hotspots.find((h) => h.place.code === selected) : undefined;
  // The selected place dropped out of the time range: back to the list.
  useEffect(() => {
    if (selected && !spot) setSelected(null);
  }, [selected, spot]);

  // After choosing a place, move keyboard focus to its story list (and on a phone, scroll it into view).
  useEffect(() => {
    if (!spot || !focusPanel.current) return;
    focusPanel.current = false;
    placeHeadingRef.current?.focus({ preventScroll: true });
    const panel = panelRef.current;
    if (panel && window.innerWidth < 1024) {
      const r = panel.getBoundingClientRect();
      if (r.bottom > window.innerHeight || r.top < 80) panel.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    }
  }, [spot, reduced]);

  // After going back to the list, put focus back where it was.
  useEffect(() => {
    if (selected || !returnTo.current) return;
    const { code, via } = returnTo.current;
    returnTo.current = null;
    const target =
      via === "marker" ? markerRefs.current.get(code) : (panelRef.current?.querySelector<HTMLElement>(`[data-row="${code}"]`) ?? panelRef.current?.querySelector<HTMLElement>("[data-row]"));
    target?.focus({ preventScroll: true });
  }, [selected]);

  /** How the open place was chosen, so focus can go back there when its list closes. */
  const lastVia = useRef<{ code: string; via: "marker" | "row" } | null>(null);
  const choose = (code: string, via: "marker" | "row") => {
    if (selected === code) {
      // Clicking the open place's dot again closes its list.
      returnTo.current = { code, via };
      setSelected(null);
      return;
    }
    focusPanel.current = true;
    lastVia.current = { code, via };
    setSelected(code);
    setHighlight(null);
  };
  const back = () => {
    if (!selected) return;
    returnTo.current = lastVia.current?.code === selected ? lastVia.current : { code: selected, via: "row" };
    setSelected(null);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && selected) {
      e.preventDefault();
      e.stopPropagation();
      back();
    }
  };

  const rangeLabel = range === "3d" ? "3 days" : range === "6h" ? "6 hours" : "24 hours";
  const tipCode = hover ?? focused;
  const tipLaid = tipCode && tipCode !== selected ? laid.find((l) => l.spot.place.code === tipCode) : undefined;
  const scale = shapes && boxW ? boxW / shapes.w : 0;
  const listed = showAll ? hotspots : hotspots.slice(0, 8);
  const ready = loaded && !!shapes;

  return (
    <section
      data-zone="map"
      aria-labelledby={headingId}
      onKeyDown={onKeyDown}
      className={`map-card rise ${className}`}
      style={accentStyle("world", { ["--i" as string]: 1 })}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <h2 id={headingId} className="flex items-center gap-2.5 font-display text-[19px] font-semibold tracking-tight sm:text-[21px]">
            <span className="neon-dot" aria-hidden />
            World news map
          </h2>
          <p className="mt-1 text-[13px] text-muted" aria-live="polite">
            {!loaded
              ? "Finding where today's stories are…"
              : hotspots.length > 0
                ? `${plural(hotspots.length, "place", "places")} · ${plural(storyCount, "story", "stories")} · last ${rangeLabel}`
                : `No stories with a clear place in the last ${rangeLabel}`}
          </p>
        </div>
        <div role="group" aria-label="Time range" className="seg">
          {MAP_RANGES.map((r) => (
            <button key={r.id} type="button" aria-pressed={range === r.id} onClick={() => chooseRange(r.id)} title={`Stories from the last ${r.id === "3d" ? "3 days" : r.id === "6h" ? "6 hours" : "24 hours"}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 p-3 sm:gap-4 sm:p-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* The map. The drawing is decorative; the dots are real buttons, and the Hotspots list has the same places. */}
        <div ref={boxRef} className="map-box" style={{ aspectRatio: shapes ? `${shapes.w} / ${shapes.h}` : "1000 / 446" }}>
          {shapes ? (
            <svg viewBox={`0 0 ${shapes.w} ${shapes.h}`} className="absolute inset-0 size-full" aria-hidden>
              <Land shapes={shapes} />
              <g>
                {mapSpots.map((h) => {
                  const c = shapeById.get(h.place.shape);
                  if (!c) return null;
                  const a = 0.07 + 0.2 * (h.stories.length / maxCount);
                  return (
                    <path
                      key={h.place.code}
                      d={c.d}
                      className="map-hot"
                      data-sel={selected === h.place.code ? "" : undefined}
                      style={{ ["--accent" as string]: TONE[h.tone], ["--a" as string]: a } as CSSProperties}
                    />
                  );
                })}
              </g>
              <g>
                {laid.map((l) =>
                  Math.hypot(l.x - l.ax, l.y - l.ay) * scale > 3 ? (
                    <g key={l.spot.place.code} style={{ ["--accent" as string]: TONE[l.spot.tone] } as CSSProperties}>
                      <line x1={l.ax} y1={l.ay} x2={l.x} y2={l.y} className="map-leader" />
                      <circle cx={l.ax} cy={l.ay} r={1.6 / Math.max(scale, 0.3)} className="map-pin" />
                    </g>
                  ) : null,
                )}
              </g>
            </svg>
          ) : (
            <div className={`absolute inset-0 rounded-[inherit] ${failed ? "" : "shimmer"}`} aria-hidden />
          )}

          {failed ? (
            <p className="absolute inset-0 grid place-items-center p-4 text-center text-[13.5px] text-muted">The map drawing didn&apos;t load. The Hotspots list still works.</p>
          ) : null}

          {ready && hotspots.length === 0 ? (
            <div className="absolute inset-0 grid place-items-center p-4">
              <div className="rounded-xl border border-line-2 bg-surface/90 px-4 py-3 text-center text-[13.5px] text-muted">
                <p>Nothing with a clear place in the last {rangeLabel}.</p>
                {range !== "3d" ? (
                  <button type="button" className="pill mt-2" onClick={() => chooseRange(range === "6h" ? "24h" : "3d")}>
                    Show the last {range === "6h" ? "24 hours" : "3 days"}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {shapes ? (
            <div role="group" aria-label="Places in the news" className="absolute inset-0">
              {laid.map((l, i) => {
                const h = l.spot;
                const code = h.place.code;
                const n = h.stories.length;
                const isSel = selected === code;
                return (
                  <button
                    key={code}
                    ref={(el) => {
                      if (el) markerRefs.current.set(code, el);
                      else markerRefs.current.delete(code);
                    }}
                    type="button"
                    className="map-marker"
                    data-hot={highlight === code || hover === code ? "" : undefined}
                    aria-expanded={isSel}
                    aria-controls={panelId}
                    aria-label={`${h.place.name}: ${plural(n, "story", "stories")}${h.fresh ? ", new in the last 2 hours" : ""}. Latest: ${h.stories[0].title}`}
                    onClick={() => choose(code, "marker")}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse") setHover(code);
                    }}
                    onPointerLeave={() => setHover((c) => (c === code ? null : c))}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(":focus-visible")) setFocused(code);
                    }}
                    onBlur={() => setFocused((c) => (c === code ? null : c))}
                    style={
                      {
                        left: `${(l.x / shapes.w) * 100}%`,
                        top: `${(l.y / shapes.h) * 100}%`,
                        width: l.hit,
                        height: l.hit,
                        zIndex: isSel || hover === code || highlight === code ? 60 : 40 - Math.round(l.d),
                        ["--d" as string]: `${l.d}px`,
                        ["--i" as string]: Math.min(i, 24),
                        ["--accent" as string]: TONE[h.tone],
                      } as CSSProperties
                    }
                  >
                    {h.fresh ? <span className="map-marker__pulse" aria-hidden /> : null}
                    <span className="map-marker__ring" aria-hidden />
                    <span className="map-marker__dot" aria-hidden />
                  </button>
                );
              })}
            </div>
          ) : null}

          {ready && hotspots.length > mapSpots.length ? (
            <p className="pointer-events-none absolute bottom-1.5 left-2.5 text-[11px] text-faint">
              Busiest {SMALL_MAP_MAX} shown · all {hotspots.length} in the list
            </p>
          ) : null}

          {tipLaid && scale ? <Tooltip laid={tipLaid} scale={scale} boxW={boxW} now={now} coarse={coarse} /> : null}
        </div>

        {/* Hotspots list, or the chosen place's stories. */}
        <div ref={panelRef} id={panelId} className="lg:relative">
          <div className="map-panel lg:absolute lg:inset-0">
            {spot ? (
              <div className="flex h-full min-h-0 flex-col" style={{ ["--accent" as string]: TONE[spot.tone] } as CSSProperties}>
                <div className="flex items-center gap-2 border-b border-line px-2 py-2">
                  <button type="button" onClick={back} className="map-back">
                    <ArrowRightIcon className="size-4 rotate-180" />
                    Hotspots
                  </button>
                </div>
                <div className="px-4 pb-2 pt-3">
                  <h3 ref={placeHeadingRef} tabIndex={-1} className="flex items-center gap-2 font-display text-[19px] font-semibold tracking-tight outline-none">
                    <span className="neon-dot size-2" aria-hidden />
                    {spot.place.name}
                  </h3>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {plural(spot.stories.length, "story", "stories")}
                    {spot.latest ? ` · latest ${timeAgo(new Date(spot.latest).toISOString(), now)}` : ""}
                  </p>
                </div>
                <ul className="scroll-thin min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-2" aria-label={`Stories about ${spot.place.name}`}>
                  {spot.stories.map((it, i) => (
                    <li key={it.id} data-story-id={it.id}>
                      <button type="button" data-story-open aria-haspopup="dialog" onClick={() => open(spot.stories, i)} className="map-story" style={accentStyle(it.section)}>
                        <span className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">{it.title}</span>
                        <span className="mt-1 flex items-center gap-1.5 text-[12px] text-muted">
                          {showMarkets ? <span className="neon-dot size-1.5" aria-hidden /> : null}
                          <span className="font-semibold text-ink/85">{it.source}</span>
                          {it.publishedAt ? (
                            <>
                              <span aria-hidden className="text-faint">
                                •
                              </span>
                              {timeAgo(it.publishedAt, now)}
                            </>
                          ) : null}
                          {it.publishedAt && now - Date.parse(it.publishedAt) <= FRESH_MS ? <span className="map-new">New</span> : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex h-full min-h-0 flex-col">
                <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-3">
                  <h3 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">Hotspots</h3>
                  <span className="text-[12px] text-faint">most stories first</span>
                </div>
                {!loaded ? (
                  <div className="space-y-2 p-3" aria-hidden>
                    {[0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className="shimmer h-9 rounded-lg" />
                    ))}
                  </div>
                ) : hotspots.length === 0 ? (
                  <p className="px-4 py-4 text-[13.5px] text-muted">No places to show for this time range.</p>
                ) : (
                  <ol className="scroll-thin min-h-0 flex-1 overflow-y-auto p-1.5" aria-label="Hotspots, most stories first">
                    {listed.map((h, i) => (
                      <li key={h.place.code}>
                        <button
                          type="button"
                          data-row={h.place.code}
                          aria-expanded={false}
                          aria-controls={panelId}
                          onClick={() => choose(h.place.code, "row")}
                          onPointerEnter={() => setHighlight(h.place.code)}
                          onPointerLeave={() => setHighlight((c) => (c === h.place.code ? null : c))}
                          onFocus={() => setHighlight(h.place.code)}
                          onBlur={() => setHighlight((c) => (c === h.place.code ? null : c))}
                          className="map-row"
                          style={{ ["--accent" as string]: TONE[h.tone] } as CSSProperties}
                        >
                          <span className="w-5 shrink-0 text-right text-[12px] tabular-nums text-faint">{i + 1}</span>
                          <span className="neon-dot size-2" aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-medium text-ink">{h.place.name}</span>
                            <span className="block truncate text-[12px] text-muted">{h.stories[0].title}</span>
                          </span>
                          {h.fresh ? <span className="map-new">New</span> : null}
                          <span className="shrink-0 text-[13px] font-semibold tabular-nums text-ink" aria-label={plural(h.stories.length, "story", "stories")}>
                            {h.stories.length}
                          </span>
                        </button>
                      </li>
                    ))}
                    {hotspots.length > 8 ? (
                      <li className="px-2 py-1.5">
                        <button type="button" className="text-[12.5px] font-medium text-muted underline-offset-2 hover:text-ink hover:underline" onClick={() => setShowAll((v) => !v)}>
                          {showAll ? "Show fewer" : `Show all ${hotspots.length} places`}
                        </button>
                      </li>
                    ) : null}
                  </ol>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 pb-4 text-[12px] text-muted sm:px-5">
        <span className="inline-flex items-center gap-1.5">
          <span className="neon-dot size-2" style={{ ["--accent" as string]: TONE.world } as CSSProperties} aria-hidden />
          World &amp; Politics
        </span>
        {showMarkets ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="neon-dot size-2" style={{ ["--accent" as string]: TONE.banking } as CSSProperties} aria-hidden />
            Markets
          </span>
        ) : null}
        <span>Bigger dot = more stories</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="map-legend-ring" aria-hidden />
          New in the last 2 hours
        </span>
        <span className="text-faint">Places are read from headlines automatically, so the odd one may be off.</span>
      </div>
    </section>
  );
}

function Tooltip({ laid, scale, boxW, now, coarse }: { laid: Laid; scale: number; boxW: number; now: number; coarse: boolean }) {
  const h = laid.spot;
  const top = h.stories[0];
  const n = h.stories.length;
  const x = laid.x * scale;
  const y = laid.y * scale;
  const w = Math.min(270, boxW - 16);
  const left = Math.min(Math.max(x - w / 2, 8), boxW - w - 8);
  const below = y < 120;
  const gap = laid.d / 2 + 10;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-[70]"
      style={{ left, top: below ? y + gap : y - gap, width: w, transform: below ? undefined : "translateY(-100%)", ["--accent" as string]: TONE[h.tone] } as CSSProperties}
    >
      <div className="map-tip">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <span className="neon-dot size-1.5" />
          {h.place.name}
          <span className="font-normal text-muted">
            {plural(n, "story", "stories")}
            {top.publishedAt ? ` · ${timeAgo(top.publishedAt, now)}` : ""}
          </span>
        </p>
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink/90">{top.title}</p>
        <p className="mt-1.5 text-[11.5px] text-faint">
          {top.source}
          {coarse ? "" : ` · Click for ${n === 1 ? "the story" : `all ${n}`}`}
        </p>
      </div>
    </div>
  );
}
