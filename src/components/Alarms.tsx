"use client";

// The alarms sheet: prayer alerts (pick the prayers, on time or a few minutes before, following the London Unified
// times every day) and your own alarms (a time, a name, the days it repeats; no days means once). They arrive as
// phone notifications sent by the server at the right minute (src/lib/alarms/), so they ring with Pulse closed and the
// phone locked, once Pulse is on the iPhone's Home Screen.
// - Opened from the bell in the header, or the "Alerts" button on the prayer times panel (the "pulse:open-alarms"
//   window event, so the panel doesn't need to know where the sheet lives).
// - The card at the top says where things stand on this phone (needs the Home Screen app, turn on, notifications off
//   in Settings, server not set up yet, or on) and has the one button that moves it on.
// - With no internet it shows the last saved copy; changes are off until the internet is back.

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { timeAgo } from "@/lib/format";
import { savedDay } from "@/lib/prayerTable";
import { disable, enable, isIPhone, pushPermission, pushSupport, resubscribe, type PushPermission, type PushSupport } from "@/lib/pushDevice";
import { ALARM_PRAYERS, LEADS, MAX_ALARMS, MAX_LABEL, nextDue, repeatWords } from "@/lib/alarms/schedule";
import type { AlarmSettings, AlarmsResponse, LeadMin, OwnAlarm, PrayerResponse } from "@/lib/types";
import { useAlarms } from "@/lib/useAlarms";
import { usePrayerTimes } from "@/lib/usePrayerTimes";
import { AlertIcon, BellIcon, CheckIcon, CloseIcon, PlusIcon, TrashIcon } from "./Icons";
import { Sheet, useCloseAfterAnimation, useScrollLock } from "./Sheet";

export const OPEN_ALARMS_EVENT = "pulse:open-alarms";

/** Opens the alarms sheet from anywhere on the page. */
export function openAlarms(): void {
  window.dispatchEvent(new Event(OPEN_ALARMS_EVENT));
}

const ACCENT = { ["--accent" as string]: "var(--color-prayer)" } as CSSProperties;

/** Monday first, the way a week reads in the UK. */
const WEEK: { day: number; short: string; name: string }[] = [
  { day: 1, short: "M", name: "Monday" },
  { day: 2, short: "T", name: "Tuesday" },
  { day: 3, short: "W", name: "Wednesday" },
  { day: 4, short: "T", name: "Thursday" },
  { day: 5, short: "F", name: "Friday" },
  { day: 6, short: "S", name: "Saturday" },
  { day: 0, short: "S", name: "Sunday" },
];

function newId(): string {
  // randomUUID needs a secure page (https or localhost); the phone on the home Wi-Fi isn't one.
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/** Open / closing state for the sheet, like the match sheet's: slides out before it goes, and focus goes back. */
export function useAlarmsSheetState(reducedMotion: boolean) {
  const [state, setState] = useState<{ closing: boolean } | null>(null);
  const originRef = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  const open = useCallback(() => {
    originRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState({ closing: false });
  }, []);
  const close = useCallback(() => setState((s) => (s && !s.closing ? { closing: true } : s)), []);

  useCloseAfterAnimation(!!state?.closing, reducedMotion, () => setState(null));
  useScrollLock(!!state);

  useEffect(() => {
    if (state) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    if (originRef.current?.isConnected) originRef.current.focus();
  }, [state]);

  useEffect(() => {
    window.addEventListener(OPEN_ALARMS_EVENT, open);
    return () => window.removeEventListener(OPEN_ALARMS_EVENT, open);
  }, [open]);

  return { state, open, close };
}

/** A clock that ticks every 30 seconds (0 until mounted). */
function useClock(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// ---------- small pieces ----------

function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="switch">
      <span className="switch__thumb" aria-hidden />
    </button>
  );
}

function Note({ icon, title, children, tone }: { icon: ReactNode; title: string; children?: ReactNode; tone?: "good" | "warn" }) {
  return (
    <div className="article-note alarm-status" data-tone={tone} role="status">
      <span className="article-note__icon" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-semibold text-ink">{title}</p>
        {children}
      </div>
    </div>
  );
}

function SectionTitle({ id, children, aside }: { id: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h3 id={id} className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
        {children}
      </h3>
      {aside ? <span className="text-[12px] text-faint">{aside}</span> : null}
    </div>
  );
}

// ---------- the card at the top: where things stand on this phone ----------

function StatusCard({
  data,
  support,
  permission,
  subscribed,
  busy,
  offline,
  note,
  onEnable,
  onTest,
  onDisable,
}: {
  data: AlarmsResponse | null;
  support: PushSupport | null;
  permission: PushPermission | null;
  subscribed: boolean | null;
  busy: boolean;
  /** No internet: the buttons that need the server are off. */
  offline: boolean;
  note: string | null;
  onEnable: () => void;
  onTest: () => void;
  onDisable: () => void;
}) {
  const phone = support && isIPhone() ? "iPhone" : "device";
  const extra = note ? <p className="text-[13.5px] text-ink">{note}</p> : null;

  if (!data || support === null || permission === null) {
    return (
      <div className="article-note" aria-busy="true">
        <span className="sr-only">Checking alarms on this {phone}</span>
        <div className="shimmer size-[2.4rem] rounded-[0.8rem]" />
        <div className="flex-1 space-y-2">
          <div className="shimmer h-4 w-1/2 rounded" />
          <div className="shimmer h-4 w-4/5 rounded" />
        </div>
      </div>
    );
  }
  if (!data.configured) {
    return (
      <Note icon={<AlertIcon className="size-5" />} title="Alarms need setting up on the server" tone="warn">
        <p>
          Pulse needs two free add-ons on Vercel (Upstash Redis and Upstash QStash) to ring at the right minute. Until
          then, nothing here can be saved. The README&apos;s &ldquo;Alarms&rdquo; part says how.
        </p>
      </Note>
    );
  }
  if (support === "home-screen") {
    return (
      <Note icon={<BellIcon className="size-5" />} title="Add Pulse to your Home Screen first">
        <p>
          iPhones only send notifications to apps on the Home Screen. In Safari, tap <span className="text-ink">Share</span>, then{" "}
          <span className="text-ink">Add to Home Screen</span>. Open Pulse from the new icon and come back here.
        </p>
      </Note>
    );
  }
  if (support === "unsupported" || permission === "unsupported") {
    return (
      <Note icon={<AlertIcon className="size-5" />} title="Notifications can't be shown here">
        <p>This browser can&apos;t get Pulse&apos;s notifications. On your iPhone, open Pulse from its Home Screen icon (iOS 16.4 or later).</p>
      </Note>
    );
  }
  if (permission === "denied") {
    return (
      <Note icon={<AlertIcon className="size-5" />} title="Notifications are off for Pulse" tone="warn">
        <p>
          Turn them on in your iPhone&apos;s <span className="text-ink">Settings → Notifications → Pulse</span>, then come back here.
        </p>
      </Note>
    );
  }
  if (permission === "granted" && subscribed) {
    const others = data.devices - 1;
    return (
      <Note icon={<CheckIcon className="size-5" />} title={`On for this ${phone}`} tone="good">
        <p>
          Your alarms ring here even with Pulse closed.
          {others > 0 ? ` They also ring on ${others} other ${others === 1 ? "device" : "devices"}.` : ""}
        </p>
        {extra}
        <div className="flex flex-wrap gap-2 pt-1.5">
          <button type="button" onClick={onTest} disabled={busy || offline} className="cta h-9 px-3.5 text-[13.5px] disabled:opacity-60">
            Send a test
          </button>
          <button type="button" onClick={onDisable} disabled={busy || offline} className="pill text-[13px] disabled:opacity-50">
            Turn off here
          </button>
        </div>
      </Note>
    );
  }
  return (
    <Note icon={<BellIcon className="size-5" />} title={`Alarms aren't on for this ${phone} yet`}>
      <p>Your {phone === "iPhone" ? "iPhone" : "browser"} will ask if Pulse may send notifications: tap Allow.</p>
      {extra}
      <div className="pt-1.5">
        <button type="button" onClick={onEnable} disabled={busy || offline || !data.publicKey} className="cta h-10 px-4 text-[14px] disabled:opacity-60">
          <BellIcon className="size-[18px]" />
          {busy ? "Turning on…" : "Turn on alarms"}
        </button>
      </div>
    </Note>
  );
}

// ---------- prayer alerts ----------

function todayLookup(prayer: PrayerResponse | null) {
  return (date: string) => {
    const saved = savedDay(date);
    if (saved || !prayer || prayer.date !== date) return saved;
    return Object.fromEntries(prayer.times.map((t) => [t.key, t.time])) as ReturnType<typeof savedDay>;
  };
}

function PrayerAlerts({ settings, prayer, now, disabled, onEdit }: { settings: AlarmSettings; prayer: PrayerResponse | null; now: number; disabled: boolean; onEdit: (op: (s: AlarmSettings) => AlarmSettings) => void }) {
  const titleId = useId();
  const leadId = useId();
  const timeOf = (key: string) => prayer?.times.find((t) => t.key === key)?.time ?? "--:--";
  const anyOn = ALARM_PRAYERS.some(([p]) => settings.prayers[p]);

  const next = useMemo(() => {
    if (!now || !anyOn) return null;
    const onlyPrayers = { ...settings, alarms: [] };
    const found = nextDue(onlyPrayers, now, todayLookup(prayer));
    const first = found?.items[0];
    if (!found || !first?.prayer) return null;
    const name = ALARM_PRAYERS.find(([p]) => p === first.prayer)?.[1] ?? "";
    const prayerAt = found.at + settings.leadMin * 60_000;
    const fmt = (ms: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(ms);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" });
    const tomorrow = day.format(prayerAt) !== day.format(now);
    return `Next: ${name}${tomorrow ? " tomorrow" : ""} at ${fmt(prayerAt)}${settings.leadMin ? `, alert at ${fmt(found.at)}` : ""}`;
  }, [now, anyOn, settings, prayer]);

  return (
    <section aria-labelledby={titleId}>
      <SectionTitle id={titleId} aside="London Unified times">
        Prayer alerts
      </SectionTitle>

      <p id={leadId} className="mb-2 text-[13px] text-muted">
        When the alert rings
      </p>
      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-labelledby={leadId}>
        {LEADS.map((m) => (
          <button
            key={m}
            type="button"
            className="pill px-3 py-1.5 text-[13px]"
            aria-pressed={settings.leadMin === m}
            disabled={disabled}
            onClick={() => onEdit((s) => ({ ...s, leadMin: m as LeadMin }))}
          >
            {m === 0 ? "On time" : `${m} min before`}
          </button>
        ))}
      </div>

      <ul className="alarm-list">
        {ALARM_PRAYERS.map(([key, name]) => (
          <li key={key} className="alarm-row" data-off={!settings.prayers[key] || undefined}>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-ink">{name}</span>
              <span className="block text-[12.5px] tabular-nums text-muted">Today {timeOf(key)}</span>
            </span>
            <Switch
              checked={settings.prayers[key]}
              label={`${name} alert`}
              disabled={disabled}
              onChange={(on) => onEdit((s) => ({ ...s, prayers: { ...s.prayers, [key]: on } }))}
            />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-muted" aria-live="polite">
        {anyOn ? (next ?? "Next: the timetable for the coming days isn't on this phone yet.") : "Switch on the prayers you'd like an alert for."}
      </p>
    </section>
  );
}

// ---------- my alarms ----------

function AlarmRow({ alarm, disabled, onToggle, onDelete }: { alarm: OwnAlarm; disabled: boolean; onToggle: (on: boolean) => void; onDelete: () => void }) {
  const name = alarm.label || "Alarm";
  return (
    <li className="alarm-row" data-off={!alarm.enabled || undefined}>
      <span className="min-w-0 flex-1">
        <span className="alarm-row__time block font-display text-[26px] font-semibold leading-none tabular-nums">{alarm.time}</span>
        <span className="mt-1 block truncate text-[14px] text-ink">{name}</span>
        <span className="block text-[12.5px] text-muted">{repeatWords(alarm.days)}</span>
      </span>
      <Switch checked={alarm.enabled} label={`${name} at ${alarm.time}`} disabled={disabled} onChange={onToggle} />
      <button type="button" className="icon-btn size-10 shrink-0" onClick={onDelete} disabled={disabled} aria-label={`Delete ${name} at ${alarm.time}`} title="Delete">
        <TrashIcon className="size-[18px]" />
      </button>
    </li>
  );
}

function AddAlarm({ disabled, onAdd, onCancel }: { disabled: boolean; onAdd: (a: OwnAlarm) => void; onCancel: () => void }) {
  const formId = useId();
  const [time, setTime] = useState("07:00");
  const [label, setLabel] = useState("");
  const [days, setDays] = useState<number[]>([]);
  const timeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    timeRef.current?.focus({ preventScroll: true });
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
    onAdd({ id: newId(), time, label: label.trim().slice(0, MAX_LABEL), days: [...days].sort((a, b) => a - b), enabled: true });
  };

  return (
    <form onSubmit={submit} className="alarm-form space-y-4" aria-label="New alarm">
      <div className="grid gap-3 sm:grid-cols-[9.5rem_1fr]">
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] text-muted">Time</span>
          <input ref={timeRef} type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="alarm-input tabular-nums" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] text-muted">Name (optional)</span>
          <input type="text" value={label} maxLength={MAX_LABEL} onChange={(e) => setLabel(e.target.value)} placeholder="Alarm" className="alarm-input" />
        </label>
      </div>
      <fieldset>
        <legend id={`${formId}-days`} className="mb-1.5 text-[12.5px] text-muted">
          Repeat
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {WEEK.map((d) => (
            <button
              key={d.day}
              type="button"
              className="day-chip"
              aria-pressed={days.includes(d.day)}
              aria-label={d.name}
              title={d.name}
              onClick={() => setDays((cur) => (cur.includes(d.day) ? cur.filter((x) => x !== d.day) : [...cur, d.day]))}
            >
              {d.short}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-faint" aria-live="polite">
          {days.length ? repeatWords(days) : "No days picked: it rings once, then switches itself off."}
        </p>
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="pill">
          Cancel
        </button>
        <button type="submit" disabled={disabled} className="cta h-10 px-4 text-[14px] disabled:opacity-60">
          Save alarm
        </button>
      </div>
    </form>
  );
}

function MyAlarms({ settings, disabled, onEdit }: { settings: AlarmSettings; disabled: boolean; onEdit: (op: (s: AlarmSettings) => AlarmSettings) => void }) {
  const titleId = useId();
  const [adding, setAdding] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const list = useMemo(() => [...settings.alarms].sort((a, b) => a.time.localeCompare(b.time) || a.label.localeCompare(b.label)), [settings.alarms]);
  const full = settings.alarms.length >= MAX_ALARMS;

  const closeForm = () => {
    setAdding(false);
    window.setTimeout(() => addRef.current?.focus({ preventScroll: true }), 0);
  };

  return (
    <section aria-labelledby={titleId}>
      <SectionTitle id={titleId} aside={settings.alarms.length ? `${settings.alarms.length} of ${MAX_ALARMS}` : undefined}>
        My alarms
      </SectionTitle>
      {list.length ? (
        <ul className="alarm-list">
          {list.map((a) => (
            <AlarmRow
              key={a.id}
              alarm={a}
              disabled={disabled}
              onToggle={(on) => onEdit((s) => ({ ...s, alarms: s.alarms.map((x) => (x.id === a.id ? { ...x, enabled: on } : x)) }))}
              onDelete={() => onEdit((s) => ({ ...s, alarms: s.alarms.filter((x) => x.id !== a.id) }))}
            />
          ))}
        </ul>
      ) : (
        <p className="text-[13.5px] text-muted">No alarms yet.</p>
      )}
      <div className="mt-4">
        {adding ? (
          <AddAlarm
            disabled={disabled}
            onCancel={closeForm}
            onAdd={(a) => {
              onEdit((s) => (s.alarms.length >= MAX_ALARMS ? s : { ...s, alarms: [...s.alarms, a] }));
              closeForm();
            }}
          />
        ) : full ? (
          <p className="text-[13px] text-faint">That&apos;s the most Pulse keeps ({MAX_ALARMS}). Delete one to add another.</p>
        ) : (
          <button ref={addRef} type="button" className="pill" disabled={disabled} onClick={() => setAdding(true)}>
            <PlusIcon />
            Add alarm
          </button>
        )}
      </div>
    </section>
  );
}

// ---------- the sheet ----------

// ---------- ringing like the Clock app: the iPhone Shortcut ----------

/** Opens the "Pulse Alarms" Shortcut, which copies the next 24 hours of alarms into the Clock app. */
const RUN_SHORTCUT = "shortcuts://run-shortcut?name=Pulse%20Alarms";

/**
 * A web app can only send notifications (one sound). Real ringing comes from Apple's Clock app: a Shortcut on the
 * iPhone reads Pulse's private alarm list (/api/alarms/clock) and adds each one as a Clock alarm, every night and
 * whenever you tap "Send to Clock".
 */
function ClockShortcut({ clockUrl }: { clockUrl: string | null }) {
  const titleId = useId();
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  const copy = async () => {
    if (!clockUrl) return;
    try {
      await navigator.clipboard.writeText(clockUrl);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  return (
    <section aria-labelledby={titleId}>
      <SectionTitle id={titleId}>Ring like the Clock app</SectionTitle>
      <div className="space-y-4 text-[14px] leading-relaxed text-muted">
        <p>
          Notifications only sound once. To make your alarms ring like Apple&apos;s alarm (loud, with snooze, even in Silent
          mode), a Shortcut on your iPhone copies the next 24 hours of them into the <b className="text-ink">Clock</b> app,
          every night and whenever you tap <b className="text-ink">Send to Clock</b>. In Clock they&apos;re named
          &quot;Pulse Fajr&quot;, &quot;Pulse Gym&quot;, and so on.
        </p>
        {clockUrl ? (
          <div className="flex flex-wrap gap-2">
            <a href={RUN_SHORTCUT} className="cta h-10 px-4 text-[14px]">
              Send to Clock
            </a>
            <button type="button" onClick={() => void copy()} className="pill h-10 px-4 text-[14px]">
              {copied === "yes" ? "Link copied" : "Copy Shortcut link"}
            </button>
          </div>
        ) : (
          <p className="alarm-banner">The Shortcut link appears here once alarms are set up on the server.</p>
        )}
        {copied === "no" && clockUrl ? (
          <label className="block space-y-1">
            <span className="text-[12.5px]">Copying didn&apos;t work here: select the link and copy it.</span>
            <input readOnly value={clockUrl} onFocus={(e) => e.currentTarget.select()} className="alarm-input w-full font-mono text-[12px]" />
          </label>
        ) : null}
        <p className="text-[12.5px] text-faint">
          The link is private: anyone with it can see your alarm times (nothing else). After changing your alarms here, tap
          Send to Clock.
        </p>
        <details className="alarm-steps rounded-[14px] border border-line px-4 py-3">
          <summary className="cursor-pointer font-medium text-ink">How to set it up (once, about 5 minutes)</summary>
          <ol className="mt-3 list-decimal space-y-2.5 pl-5">
            <li>
              Tap <b className="text-ink">Copy Shortcut link</b> above.
            </li>
            <li>
              Open the <b className="text-ink">Shortcuts</b> app, tap <b className="text-ink">+</b>, and name the new shortcut{" "}
              <b className="text-ink">Pulse Alarms</b> (exactly, so the Send to Clock button finds it).
            </li>
            <li>
              Add <b className="text-ink">Find Alarms</b>. Tap <b className="text-ink">Add Filter</b> and set it to{" "}
              <b className="text-ink">Label · begins with · Pulse</b>.
            </li>
            <li>
              Add <b className="text-ink">Delete Alarms</b> (it deletes the alarms just found: yesterday&apos;s Pulse ones).
            </li>
            <li>
              Add <b className="text-ink">Get Contents of URL</b> and paste the link as the URL.
            </li>
            <li>
              Add <b className="text-ink">Split Text</b> (it splits the contents by New Lines).
            </li>
            <li>
              Add <b className="text-ink">Repeat with Each</b> (each item in Split Text).
            </li>
            <li>
              Inside the repeat, add <b className="text-ink">Add Alarm</b>. Tap its time and pick{" "}
              <b className="text-ink">Repeat Item</b>; tap its name and pick <b className="text-ink">Repeat Item</b> again.
              Leave Repeat off.
            </li>
            <li>
              In the iPhone&apos;s <b className="text-ink">Settings</b> app: Apps → Shortcuts → Advanced → turn on{" "}
              <b className="text-ink">Allow Deleting Without Confirmation</b>.
            </li>
            <li>
              Back in Shortcuts, run Pulse Alarms once (▶) and tap <b className="text-ink">Always Allow</b> when it asks. Your
              alarms appear in the Clock app.
            </li>
            <li>
              Make it run every night: Shortcuts → <b className="text-ink">Automation</b> → <b className="text-ink">+</b> →{" "}
              <b className="text-ink">Time of Day</b> → 00:05, Daily → <b className="text-ink">Run Immediately</b> → Next →
              pick <b className="text-ink">Pulse Alarms</b>.
            </li>
          </ol>
        </details>
      </div>
    </section>
  );
}

export function AlarmsSheet({ state, onClose }: { state: { closing: boolean }; onClose: () => void }) {
  const now = useClock();
  const { data, status, savedAt, saving, error, setError, edit, reload, sendTest } = useAlarms(true);
  const { data: prayer } = usePrayerTimes(now);
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const publicKey = data?.configured ? data.publicKey : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // What this phone can do, read again when you come back from Settings.
  useEffect(() => {
    const read = () => {
      setSupport(pushSupport());
      setPermission(pushPermission());
    };
    read();
    const onVisible = () => document.visibilityState === "visible" && read();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // Signed up already? If permission is on but the phone dropped its sign-up, sign up again quietly.
  useEffect(() => {
    if (support !== "ok" || permission !== "granted" || !publicKey) {
      if (support !== null && permission !== null) setSubscribed(false);
      return;
    }
    let live = true;
    void resubscribe(publicKey).then((ok) => live && setSubscribed(ok));
    return () => {
      live = false;
    };
  }, [support, permission, publicKey]);

  const turnOn = async () => {
    if (!publicKey) return;
    setBusy(true);
    setNote(null);
    try {
      // Straight from the tap: iOS only asks for permission in answer to one.
      const p = await enable(publicKey);
      setPermission(p);
      if (p === "granted") {
        setSubscribed(true);
        void reload();
      }
    } catch (err) {
      setNote(`Couldn't turn on alarms: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await sendTest();
      setNote(r.sent ? "Sent. It should arrive in a few seconds, even with the phone locked." : "No phone has alarms on yet, so nothing was sent.");
    } catch (err) {
      setNote(`The test wasn't sent: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setNote(null);
    await disable();
    setSubscribed(false);
    setBusy(false);
    void reload();
  };

  const locked = !data || !data.configured || status !== "ready";

  return (
    <Sheet closing={state.closing} onClose={onClose} labelledBy="alarms-title" style={ACCENT}>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3 sm:px-6">
        <span className="chip">
          <BellIcon className="size-3.5" />
          Alarms
        </span>
        <h2 id="alarms-title" className="min-w-0 flex-1 truncate text-[13px] text-muted">
          Prayer alerts and your own alarms
        </h2>
        <span className="text-[12px] text-faint" aria-live="polite">
          {saving ? "Saving…" : ""}
        </span>
        <button type="button" className="icon-btn size-9" onClick={onClose} aria-label="Close alarms (Esc)" title="Close (Esc)">
          <CloseIcon />
        </button>
      </div>

      <div className="flex-1 space-y-8 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-5 sm:px-6">
        <div className="space-y-3">
          {status === "offline" ? (
            <p role="status" className="alarm-banner">
              {data
                ? `You're offline. These are your alarms as last saved${savedAt && now ? ` (${timeAgo(new Date(savedAt).toISOString(), now)})` : ""}. Changes need the internet.`
                : "You're offline, and your alarms haven't been saved on this phone yet. They'll show once the internet is back."}
            </p>
          ) : null}
          {status === "error" && !data ? (
            <div role="alert" className="alarm-banner flex flex-wrap items-center justify-between gap-2">
              <span>Alarms couldn&apos;t be loaded just now{error ? ` (${error})` : ""}.</span>
              <button type="button" className="pill px-3 py-1 text-[13px]" onClick={() => void reload()}>
                Try again
              </button>
            </div>
          ) : (
            <StatusCard
              data={data}
              support={support}
              permission={permission}
              subscribed={subscribed}
              busy={busy}
              offline={status === "offline"}
              note={note}
              onEnable={() => void turnOn()}
              onTest={() => void test()}
              onDisable={() => void turnOff()}
            />
          )}
          {error && data ? (
            <p role="alert" className="alarm-banner flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              <button type="button" className="pill px-3 py-1 text-[13px]" onClick={() => setError(null)}>
                OK
              </button>
            </p>
          ) : null}
        </div>

        {data ? (
          <>
            <PrayerAlerts settings={data.settings} prayer={prayer} now={now} disabled={locked} onEdit={edit} />
            <MyAlarms settings={data.settings} disabled={locked} onEdit={edit} />
            <ClockShortcut clockUrl={data.configured ? (data.clockUrl ?? null) : null} />
          </>
        ) : null}

        <p className="border-t border-line pt-5 text-[12.5px] leading-relaxed text-faint">
          Notifications: your iPhone plays its normal notification sound once and shows the alarm on the lock screen; Silent
          mode or a Focus can mute them. They need Pulse on the Home Screen (iOS 16.4 or later) and the internet. For real
          ringing, use the Clock app Shortcut above. Prayer times follow the London Unified Prayer Timetable.
        </p>
      </div>
    </Sheet>
  );
}
