// Little helpers for showing times and numbers nicely.

export function timeAgo(iso: string | null | undefined, now: number): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** "Today 20:00", "Tomorrow 12:30", "Sat 15:00" in the viewer's own timezone. */
export function kickoff(iso: string, now: number): string {
  const d = new Date(iso);
  const today = new Date(now);
  const tomorrow = new Date(now + 86_400_000);
  const yesterday = new Date(now - 86_400_000);
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (sameDay(d, today)) return `Today ${time}`;
  if (sameDay(d, tomorrow)) return `Tomorrow ${time}`;
  if (sameDay(d, yesterday)) return `Yesterday`;
  return `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}${d > today ? ` ${time}` : ""}`;
}

export function formatNumber(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatSigned(n: number | null | undefined, digits = 2, suffix = ""): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${formatNumber(Math.abs(n), digits)}${suffix}`;
}

export function clockTime(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/** "Today", "Tomorrow", "Yesterday" or "Sat 1 Nov", in the viewer's own timezone. */
export function dayLabel(iso: string, now: number): string {
  const d = new Date(iso);
  if (sameDay(d, new Date(now))) return "Today";
  if (sameDay(d, new Date(now + 86_400_000))) return "Tomorrow";
  if (sameDay(d, new Date(now - 86_400_000))) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

/** "Kick-off in 2 h 14 min", "Kick-off in 35 min", "Kicking off now". */
export function countdown(iso: string, now: number): string {
  const mins = Math.round((Date.parse(iso) - now) / 60_000);
  if (!Number.isFinite(mins)) return "";
  if (mins <= 0) return "Kicking off now";
  if (mins < 60) return `Kick-off in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h >= 48) return `Kick-off in ${Math.round(h / 24)} days`;
  return `Kick-off in ${h} h${m ? ` ${m} min` : ""}`;
}

/** 1 -> "1st", 2 -> "2nd", 13 -> "13th". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}
