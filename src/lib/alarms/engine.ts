// The alarm clock itself, on the server. Phones can't be woken by a web page, so the server does it: it keeps ONE timer
// message waiting at QStash for the next alarm due (the "chain"). When QStash calls back at that minute, Pulse sends
// the notifications, then sets the timer for the one after. Server only.
// - Every chain has its own id, saved with the settings. A message whose id isn't the current one is ignored, so
//   changing your settings never makes an alarm ring twice (the old message is also cancelled, as a best effort).
// - A message more than 15 minutes late doesn't ring (a late "Fajr" is worse than none); it only sets the next timer.
// - lastFired, plus each notification's tag, stops a repeated delivery from ringing twice.
// - Safety nets: a daily QStash schedule at 03:00 London (/api/alarms/rearm), and opening the alarms in Pulse, both put
//   the timer back if it's missing or was missed.
// - A once-only alarm switches itself off after it rings.

import { addDays, londonDate, savedDay, type DayTimes } from "../prayerTable";
import { prayerDayTimes } from "../prayer";
import type { AlarmSettings, AlarmsResponse } from "../types";
import { alarmConfig, type AlarmConfig } from "./config";
import { pushAll, type PushMessage, type PushResult } from "./push";
import { MAX_DELAY_MS, Timer, type FireBody } from "./qstash";
import { ALARM_PRAYERS, DEFAULT_SETTINGS, dueAt, londonClock, nextDue, occurrences, type DayTimesLookup, type Occurrence } from "./schedule";
import { AlarmStore, type AlarmState, type Chain, type Device } from "./store";

const LATE_MS = 15 * 60_000;
/** A timer this far past its time without ringing counts as missed. */
const MISSED_MS = 2 * 60_000;
const MAX_DEVICES = 10;

export class NotConfiguredError extends Error {}
export class VersionConflictError extends Error {}

interface Ctx {
  config: AlarmConfig;
  store: AlarmStore;
  timer: Timer;
}

/** Everything the alarms need, or an error naming what's missing (names only, never values). */
function context(): Ctx {
  const config = alarmConfig();
  if (config.missing.length || !config.redis || !config.qstash || !config.signing || !config.siteUrl || !config.vapid) {
    throw new NotConfiguredError(`Alarms need setting up on the server (missing ${config.missing.join(", ")}).`);
  }
  return { config, store: new AlarmStore(config.redis), timer: new Timer({ qstash: config.qstash, siteUrl: config.siteUrl }) };
}

/**
 * Prayer times for today and the next two days, from the saved timetable or else its backups (src/lib/prayer.ts).
 * Only looked up when a prayer alert is on. The next prayer is never more than two days away, which is all the timer
 * and the "next" list need; days further on are left to the saved timetable.
 */
async function dayTimesFrom(settings: AlarmSettings, fromMs: number): Promise<DayTimesLookup> {
  const found = new Map<string, DayTimes | null>();
  if (ALARM_PRAYERS.some(([p]) => settings.prayers[p])) {
    const today = londonDate(fromMs);
    await Promise.all(
      [0, 1, 2].map(async (d) => {
        const date = addDays(today, d);
        found.set(date, savedDay(date) ?? (await prayerDayTimes(date)));
      }),
    );
  }
  return (date) => found.get(date) ?? savedDay(date);
}

/**
 * Where to start looking for the next alarm. A minute back, so an alarm due this very minute isn't lost when a change
 * replaces its timer; when putting back a timer that was missed less than 15 minutes ago, from that missed time, so it
 * still rings. Never at or before the last one that rang.
 */
function planFrom(state: AlarmState, now: number, healing: boolean): number {
  let from = now - 60_000;
  const missed = state.chain?.at;
  if (healing && missed != null && missed < now && now - missed < LATE_MS) from = missed;
  return state.lastFired != null ? Math.max(from, state.lastFired + 1) : from;
}

function chainItems(items: Occurrence[]): NonNullable<Chain["items"]> {
  return items.map(({ key, kind, title, body, url, alarmId }) => ({ key, kind, title, body, url, ...(alarmId ? { alarmId } : {}) }));
}

type Change = (s: AlarmState) => "rearm" | "save" | "skip";

/**
 * Applies a change and saves it, setting a new timer if asked ("rearm"). If the saved copy changed in the meantime, the
 * change is worked out again on the new copy (so changes must be safe to repeat), and the unused timer is cancelled.
 */
async function commit(ctx: Ctx, change: Change, now: number, healing = false): Promise<AlarmState> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { state, raw } = await ctx.store.read();
    const next = structuredClone(state);
    const what = change(next);
    if (what === "skip") return state;

    let published: string | null = null;
    if (what === "rearm") {
      const from = planFrom(next, now, healing);
      const plan = nextDue(next.settings, from, await dayTimesFrom(next.settings, from));
      const id = crypto.randomUUID();
      if (plan && plan.at - now <= MAX_DELAY_MS) {
        published = await ctx.timer.schedule({ chain: id, at: plan.at });
        next.chain = { id, messageId: published, at: plan.at, items: chainItems(plan.items) };
      } else {
        // Nothing due in the next 7 days (QStash's limit): the daily safety net looks again tomorrow.
        next.chain = { id, messageId: null, at: null, items: [] };
      }
    }

    if (await ctx.store.replace(raw, next)) {
      if (what === "rearm" && state.chain?.messageId) await ctx.timer.cancel(state.chain.messageId);
      return next;
    }
    if (published) await ctx.timer.cancel(published);
  }
  throw new Error("the alarms were changed several times at once; try again");
}

/** Puts the timer back if it's missing, was missed, or would miss something sooner. Otherwise changes nothing. */
async function ensureArmed(ctx: Ctx, now: number): Promise<AlarmState> {
  const { state } = await ctx.store.read();
  const c = state.chain;
  const from = planFrom(state, now, true);
  const plan = nextDue(state.settings, from, await dayTimesFrom(state.settings, from));
  const soon = plan !== null && plan.at - now <= MAX_DELAY_MS;
  const needed =
    (c?.at == null && soon) ||
    (c?.at != null && c.at < now - MISSED_MS) ||
    // Something is due before the timer that's set (e.g. a day's prayer times only just became known).
    (c?.at != null && plan !== null && plan.at < c.at && plan.at > now + 60_000);
  if (!needed) return state;
  console.info("[alarms] putting the timer back", c?.at == null ? "(none set)" : `(was ${new Date(c.at).toISOString()})`);
  return commit(ctx, () => "rearm", now, true);
}

async function respond(ctx: Ctx, state: AlarmState, now: number): Promise<AlarmsResponse> {
  const from = now;
  const next = occurrences(state.settings, from, await dayTimesFrom(state.settings, from))
    .slice(0, 3)
    .map((o) => ({ at: new Date(o.at).toISOString(), title: o.title, kind: o.kind }));
  return {
    configured: true,
    missing: [],
    publicKey: ctx.config.vapid!.publicKey,
    settings: state.settings,
    devices: state.devices.length,
    next,
    clockUrl: clockUrl(ctx.config),
  };
}

export function notConfiguredResponse(): AlarmsResponse {
  return { configured: false, missing: alarmConfig().missing, publicKey: null, settings: structuredClone(DEFAULT_SETTINGS), devices: 0, next: [], clockUrl: null };
}

// ---------- the iPhone Shortcut that copies the alarms into the Clock app ----------

/** The private link the "Pulse Alarms" Shortcut reads (shown only behind the password), or null without a key. */
function clockUrl(config: AlarmConfig): string | null {
  const key = process.env.PULSE_CLOCK_KEY?.trim();
  return key && config.siteUrl ? `${config.siteUrl}/api/alarms/clock?key=${encodeURIComponent(key)}` : null;
}

/** The alarm's name in the Clock app: the prayer, or your alarm's name without digits (so only its time is read as one). */
function clockName(o: Occurrence): string {
  if (o.prayer) return ALARM_PRAYERS.find(([p]) => p === o.prayer)?.[1] ?? "Prayer";
  return o.title.replace(/[0-9:.]/g, " ").replace(/\s+/g, " ").trim() || "Alarm";
}

/**
 * GET /api/alarms/clock: everything due in the next 24 hours, one line each ("Pulse Fajr 05:17"), soonest first. The
 * Shortcut deletes the Clock alarms whose label begins with "Pulse" and adds one per line, each ringing at the time on
 * its line (the next time the clock shows it, which is within the 24 hours).
 */
export async function clockLines(now = Date.now()): Promise<string[]> {
  const ctx = context();
  const { state } = await ctx.store.read();
  const day = 86_400_000;
  return occurrences(state.settings, now, await dayTimesFrom(state.settings, now), 2)
    .filter((o) => o.at - now < day)
    .map((o) => `Pulse ${clockName(o)} ${londonClock(o.at)}`);
}

// ---------- what the routes call ----------

/** GET /api/alarms: the settings and what's next, putting the timer back first if needed. */
export async function getAlarms(now = Date.now()): Promise<AlarmsResponse> {
  let ctx: Ctx;
  try {
    ctx = context();
  } catch (err) {
    if (err instanceof NotConfiguredError) return notConfiguredResponse();
    throw err;
  }
  let state: AlarmState;
  try {
    state = await ensureArmed(ctx, now);
  } catch (err) {
    // Showing the settings matters more than the safety net: log it, show what's saved.
    console.error("[alarms] couldn't check the timer:", (err as Error).message);
    state = (await ctx.store.read()).state;
  }
  return respond(ctx, state, now);
}

/** PUT /api/alarms: saves new settings (already checked by the route) and sets the timer for them. */
export async function saveSettings(input: AlarmSettings, now = Date.now()): Promise<AlarmsResponse> {
  const ctx = context();
  let conflict = false;
  const state = await commit(
    ctx,
    (s) => {
      if (input.version !== s.settings.version) {
        conflict = true;
        return "skip";
      }
      conflict = false;
      s.settings = { ...input, version: s.settings.version + 1 };
      return "rearm";
    },
    now,
  );
  if (conflict) throw new VersionConflictError("changed meanwhile");
  try {
    await ctx.timer.ensureDailyRearm();
  } catch (err) {
    console.error("[alarms] couldn't set the daily safety net:", (err as Error).message);
  }
  return respond(ctx, state, now);
}

/** Current state, for a 409 answer after a conflict. */
export async function currentAlarms(now = Date.now()): Promise<AlarmsResponse> {
  const ctx = context();
  return respond(ctx, (await ctx.store.read()).state, now);
}

export async function addDevice(device: Omit<Device, "addedAt">, now = Date.now()): Promise<number> {
  const ctx = context();
  const state = await commit(
    ctx,
    (s) => {
      const i = s.devices.findIndex((d) => d.endpoint === device.endpoint);
      if (i >= 0 && s.devices[i].keys.p256dh === device.keys.p256dh && s.devices[i].keys.auth === device.keys.auth) return "skip";
      if (i >= 0) s.devices.splice(i, 1);
      s.devices.push({ ...device, addedAt: now });
      s.devices = s.devices.slice(-MAX_DEVICES);
      return "save";
    },
    now,
  );
  return state.devices.length;
}

export async function removeDevice(endpoint: string, now = Date.now()): Promise<number> {
  const ctx = context();
  const state = await commit(
    ctx,
    (s) => {
      const before = s.devices.length;
      s.devices = s.devices.filter((d) => d.endpoint !== endpoint);
      return s.devices.length === before ? "skip" : "save";
    },
    now,
  );
  return state.devices.length;
}

async function forget(ctx: Ctx, gone: string[], now: number): Promise<void> {
  if (!gone.length) return;
  await commit(
    ctx,
    (s) => {
      const before = s.devices.length;
      s.devices = s.devices.filter((d) => !gone.includes(d.endpoint));
      return s.devices.length === before ? "skip" : "save";
    },
    now,
  );
}

/** POST /api/alarms/test: "Test alarm" to every phone now. */
export async function sendTest(now = Date.now()): Promise<PushResult & { devices: number }> {
  const ctx = context();
  const { state } = await ctx.store.read();
  const message: PushMessage = { title: "Test alarm", body: "Alarms are working on this phone.", tag: `test-${now}`, url: "/" };
  const result = await pushAll(state.devices, [message], ctx.config.vapid!, ctx.config.siteUrl);
  await forget(ctx, result.gone, now);
  return { ...result, devices: state.devices.length - result.gone.length };
}

export type FireOutcome = "rang" | "superseded" | "already-rang" | "late" | "nothing-due";

/** POST /api/alarms/fire, from QStash only (the route checks the signature first). */
export async function fire(body: FireBody, now = Date.now()): Promise<{ outcome: FireOutcome; sent?: number; nextAt?: number | null }> {
  const ctx = context();
  const { state } = await ctx.store.read();
  if (!state.chain || state.chain.id !== body.chain) return { outcome: "superseded" };
  if (state.lastFired != null && state.lastFired >= body.at) {
    // Rang already (a repeated delivery, or a change made while it was ringing): just move the timer on.
    const saved = await commit(ctx, (s) => (s.chain?.id === body.chain ? "rearm" : "skip"), now);
    return { outcome: "already-rang", nextAt: saved.chain?.at ?? null };
  }

  const late = now - body.at > LATE_MS;
  let items: NonNullable<Chain["items"]> = [];
  let result: PushResult = { sent: 0, failed: 0, gone: [] };
  if (!late) {
    items =
      state.chain.at === body.at && state.chain.items
        ? state.chain.items
        : chainItems(dueAt(state.settings, body.at, await dayTimesFrom(state.settings, body.at)));
    const messages = items.map(({ title, body: text, key, url }) => ({ title, body: text, tag: key, url }));
    if (messages.length) result = await pushAll(state.devices, messages, ctx.config.vapid!, ctx.config.siteUrl);
  }

  const rang = new Set(items.map((i) => i.alarmId).filter(Boolean));
  const saved = await commit(
    ctx,
    (s) => {
      s.lastFired = Math.max(s.lastFired ?? 0, body.at);
      s.devices = s.devices.filter((d) => !result.gone.includes(d.endpoint));
      let switchedOff = false;
      for (const a of s.settings.alarms) {
        if (rang.has(a.id) && a.days.length === 0 && a.enabled) {
          a.enabled = false;
          switchedOff = true;
        }
      }
      if (switchedOff) s.settings.version++;
      // If the settings were changed while this was ringing, that change already set its own timer.
      return s.chain?.id === body.chain ? "rearm" : "save";
    },
    now,
  );

  const outcome: FireOutcome = late ? "late" : items.length ? "rang" : "nothing-due";
  console.info("[alarms] fire", outcome, `at ${new Date(body.at).toISOString()}`, `sent ${result.sent}, failed ${result.failed}`,
    `next ${saved.chain?.at ? new Date(saved.chain.at).toISOString() : "none"}`);
  return { outcome, sent: result.sent, nextAt: saved.chain?.at ?? null };
}

/** POST /api/alarms/rearm, the daily safety net from QStash. */
export async function rearm(now = Date.now()): Promise<{ nextAt: number | null }> {
  const ctx = context();
  const state = await ensureArmed(ctx, now);
  return { nextAt: state.chain?.at ?? null };
}
