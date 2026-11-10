// Checks what the page sends before anything is saved (no validation library needed): the settings for PUT
// /api/alarms, and a phone's push subscription for /api/alarms/device. Anything unexpected is refused with a short
// reason, which the route answers with 400.

import type { AlarmPrayer, AlarmSettings, LeadMin, OwnAlarm } from "../types";
import { isPushEndpoint } from "./push";
import { ALARM_PRAYERS, LEADS, MAX_ALARMS, MAX_LABEL } from "./schedule";

export class BadInput extends Error {}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const KEY_PART = /^[A-Za-z0-9_-]{8,200}={0,2}$/;

function record(v: unknown, what: string): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new BadInput(`${what} should be an object`);
  return v as Record<string, unknown>;
}

function alarm(v: unknown, i: number): OwnAlarm {
  const a = record(v, `alarm ${i + 1}`);
  if (typeof a.id !== "string" || !ID.test(a.id)) throw new BadInput(`alarm ${i + 1} has a bad id`);
  if (typeof a.time !== "string" || !TIME.test(a.time)) throw new BadInput(`alarm ${i + 1}: the time should be HH:MM`);
  if (typeof a.label !== "string") throw new BadInput(`alarm ${i + 1}: the name should be text`);
  // eslint-disable-next-line no-control-regex -- line breaks and other control characters aren't allowed in a name
  const label = a.label.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if ([...label].length > MAX_LABEL) throw new BadInput(`alarm ${i + 1}: the name is longer than ${MAX_LABEL} characters`);
  if (!Array.isArray(a.days) || a.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    throw new BadInput(`alarm ${i + 1}: days should be numbers from 0 (Sunday) to 6 (Saturday)`);
  }
  if (typeof a.enabled !== "boolean") throw new BadInput(`alarm ${i + 1}: enabled should be true or false`);
  return { id: a.id, time: a.time, label, days: [...new Set(a.days as number[])].sort((x, y) => x - y), enabled: a.enabled };
}

export function parseSettings(v: unknown): AlarmSettings {
  const b = record(v, "the settings");
  if (!Number.isInteger(b.version) || (b.version as number) < 0) throw new BadInput("version should be a whole number");
  const p = record(b.prayers, "prayers");
  const prayers = {} as Record<AlarmPrayer, boolean>;
  for (const [key] of ALARM_PRAYERS) {
    if (typeof p[key] !== "boolean") throw new BadInput(`prayers.${key} should be true or false`);
    prayers[key] = p[key] as boolean;
  }
  if (!LEADS.includes(b.leadMin as LeadMin)) throw new BadInput(`leadMin should be one of ${LEADS.join(", ")}`);
  if (!Array.isArray(b.alarms)) throw new BadInput("alarms should be a list");
  if (b.alarms.length > MAX_ALARMS) throw new BadInput(`at most ${MAX_ALARMS} alarms`);
  const alarms = b.alarms.map(alarm);
  if (new Set(alarms.map((a) => a.id)).size !== alarms.length) throw new BadInput("two alarms have the same id");
  return { version: b.version as number, prayers, leadMin: b.leadMin as LeadMin, alarms };
}

/** A PushSubscription as the browser gives it (subscription.toJSON()). */
export function parseDevice(v: unknown): { endpoint: string; keys: { p256dh: string; auth: string } } {
  const b = record(v, "the subscription");
  if (typeof b.endpoint !== "string" || b.endpoint.length > 1000 || !isPushEndpoint(b.endpoint)) {
    throw new BadInput("that isn't a push address from Apple, Google, Mozilla or Microsoft");
  }
  const k = record(b.keys, "keys");
  if (typeof k.p256dh !== "string" || !KEY_PART.test(k.p256dh) || typeof k.auth !== "string" || !KEY_PART.test(k.auth)) {
    throw new BadInput("the subscription's keys are missing or malformed");
  }
  return { endpoint: b.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } };
}

export function parseEndpoint(v: unknown): string {
  const b = record(v, "the request");
  if (typeof b.endpoint !== "string" || b.endpoint.length > 1000) throw new BadInput("endpoint is missing");
  return b.endpoint;
}

/** JSON body of at most 32 KB, or BadInput. */
export async function readJson(req: Request): Promise<unknown> {
  const raw = await req.text();
  if (raw.length > 32_000) throw new BadInput("too big");
  try {
    return JSON.parse(raw);
  } catch {
    throw new BadInput("not JSON");
  }
}
