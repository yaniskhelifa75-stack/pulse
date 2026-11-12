"use client";

// The tasbih counter: a big round button you press each time you say the phrase, like a hand counter (1, 2, 3...).
// - Pick the phrase (سبحان الله, الحمد لله, أستغفر الله...) and a target (33, 99, 100 or no limit). The ring fills
//   towards the target; reaching it gives a short buzz on phones that support it (Android; iPhones don't allow it)
//   and the next round starts.
// - Reset needs two taps, so a stray tap can't wipe the count.
// - The count is kept in this browser (src/lib/tasbih.ts), in step across open tabs. It goes back to 0 at Fajr every
//   day.
// - On the Athkar tab only.

import { useEffect, useId, useState, type CSSProperties } from "react";
import { TASBIH_PHRASES, TASBIH_TARGETS, useTasbih } from "@/lib/tasbih";
import { ResetIcon } from "./Icons";

const ACCENT = { ["--accent" as string]: "var(--color-prayer)" } as CSSProperties;
const R = 46;
const CIRCUMFERENCE = 2 * Math.PI * R;

function buzz(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // not supported: fine
  }
}

/** The round counter itself: the phrase, the count and "7 / 33" inside a circle whose gold ring fills towards the target. */
function CounterCircle({ onPressed }: { onPressed?: (next: number, target: number) => void }) {
  const { phrase, target, count, add } = useTasbih();
  const inRound = target ? count % target : count;
  const reached = target > 0 && count > 0 && inRound === 0; // the press that just completed a round
  const progress = target ? (reached ? 1 : inRound / target) : 0;
  const round = target ? Math.floor(count / target) : 0;
  const shownInRound = reached ? target : inRound;

  const press = () => {
    const next = count + 1;
    add();
    buzz(target && next % target === 0 ? 90 : 8);
    onPressed?.(next, target);
  };

  return (
    <button
      type="button"
      className="tasbih-button"
      data-reached={reached || undefined}
      onClick={press}
      aria-label={`Tasbih, ${phrase.en}: ${count}${target ? `, ${shownInRound} of ${target}` : ""}. Press to count one more.`}
    >
      <svg viewBox="0 0 100 100" className="tasbih-ring" aria-hidden>
        <circle cx="50" cy="50" r={R} className="tasbih-ring__track" />
        {target ? (
          <circle
            cx="50"
            cy="50"
            r={R}
            className="tasbih-ring__fill"
            style={{ strokeDasharray: CIRCUMFERENCE, strokeDashoffset: CIRCUMFERENCE * (1 - progress) }}
          />
        ) : null}
      </svg>
      <span className="relative flex flex-col items-center gap-1 px-4 text-center" aria-hidden>
        <span lang="ar" dir="rtl" className={`tasbih-phrase${phrase.ar.length > 24 ? " tasbih-phrase--long" : ""}`}>
          {phrase.ar}
        </span>
        <span className="tasbih-count">{count}</span>
        <span className="tasbih-sub">
          {target ? `${shownInRound} / ${target}` : "No limit"}
          {round > 0 ? ` · round ${round}${reached ? " ✓" : ""}` : ""}
        </span>
      </span>
    </button>
  );
}

export function Tasbih() {
  const headingId = useId();
  const { phrase, target, count, sinceFajr, resetsAt, reset, choosePhrase, chooseTarget } = useTasbih();
  const [said, setSaid] = useState("");
  const [armed, setArmed] = useState(false); // Reset pressed once: press again within 3 seconds

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const onPressed = (next: number, goal: number) => {
    if (goal && next % goal === 0) setSaid(`${goal} done. Round ${next / goal} finished, ${next} in total.`);
  };

  const onReset = () => {
    if (!armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    reset();
    setSaid(`${phrase.en} count cleared`);
  };

  return (
    <section style={ACCENT} aria-labelledby={headingId} className="tasbih-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={headingId} className="flex items-baseline gap-2.5 font-display text-[20px] font-semibold tracking-tight sm:text-[22px]">
          Tasbih
          <span lang="ar" className="font-arabic text-[22px] font-normal text-[var(--accent)]">
            تسبيح
          </span>
        </h2>
        <p className="text-[13px] text-muted">
          Since Fajr <span className="font-semibold tabular-nums text-ink">{sinceFajr}</span>
        </p>
      </div>

      <div role="group" aria-label="Phrase" lang="ar" dir="rtl" className="mt-4 flex flex-wrap gap-2">
        {TASBIH_PHRASES.map((p) => (
          <button key={p.id} type="button" className="pill tasbih-phrase-pill" aria-pressed={p.id === phrase.id} onClick={() => choosePhrase(p.id)} title={p.en}>
            {p.ar}
          </button>
        ))}
      </div>

      <div className="mt-5 grid place-items-center">
        <CounterCircle onPressed={onPressed} />
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Target" className="flex flex-wrap gap-1.5">
          {TASBIH_TARGETS.map((t) => (
            <button key={t} type="button" className="pill tasbih-target" aria-pressed={t === target} onClick={() => chooseTarget(t)} aria-label={t ? `Target ${t}` : "No limit"}>
              {t || "∞"}
            </button>
          ))}
        </div>
        <button type="button" className="pill" onClick={onReset} disabled={count === 0} aria-live="polite">
          <ResetIcon className="size-4" />
          {armed ? "Tap again to reset" : "Reset"}
        </button>
      </div>

      <p className="mt-4 text-[12.5px] text-faint">Every count goes back to 0 at Fajr{resetsAt ? `, next at ${resetsAt}` : ""}.</p>

      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </section>
  );
}
