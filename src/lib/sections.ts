// Display info for each section (names and colours). Safe to use in the browser.

import type { CSSProperties } from "react";
import type { SectionId } from "./types";

export interface SectionMeta {
  id: SectionId;
  label: string;
  short: string;
  /** Tailwind classes written out in full so Tailwind can see them. */
  text: string;
  bg: string;
  border: string;
  /** The section's neon colour as a CSS value, used for glows. */
  accent: string;
}

export const SECTION_META: Record<SectionId, SectionMeta> = {
  football: { id: "football", label: "Football", short: "Football", text: "text-football", bg: "bg-football", border: "border-football", accent: "var(--color-football)" },
  ai: { id: "ai", label: "AI", short: "AI", text: "text-ai", bg: "bg-ai", border: "border-ai", accent: "var(--color-ai)" },
  banking: { id: "banking", label: "Banking & Markets", short: "Markets", text: "text-banking", bg: "bg-banking", border: "border-banking", accent: "var(--color-banking)" },
  world: { id: "world", label: "World & Politics", short: "World", text: "text-world", bg: "bg-world", border: "border-world", accent: "var(--color-world)" },
  gaming: { id: "gaming", label: "Gaming", short: "Gaming", text: "text-gaming", bg: "bg-gaming", border: "border-gaming", accent: "var(--color-gaming)" },
  x: { id: "x", label: "Live from X", short: "X", text: "text-x", bg: "bg-x", border: "border-x", accent: "var(--color-x)" },
};

export const SECTION_ORDER: SectionId[] = ["football", "ai", "banking", "world", "gaming", "x"];

/** Inline style that sets the neon accent for an element and everything inside it. */
export function accentStyle(id: SectionId | null | undefined, extra?: CSSProperties): CSSProperties {
  const accent = id ? SECTION_META[id].accent : "var(--color-ai)";
  return { ["--accent" as string]: accent, ...extra };
}
