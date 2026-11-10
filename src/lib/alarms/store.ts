// Where the alarms live between visits: one Upstash Redis key, "pulse:alarms", holding your settings, the phones that
// get the notifications, the one timer message that's waiting (the "chain"), and the last time an alarm rang.
// Changes are made with compare-and-set: a change only lands if nobody else changed the key in between (a save on the
// phone while an alarm is ringing, say); otherwise it's worked out again on the new copy. Server only.

import { Redis } from "@upstash/redis";
import type { AlarmSettings } from "../types";
import { DEFAULT_SETTINGS } from "./schedule";

const KEY = "pulse:alarms";

/** One phone or browser that gets the notifications (what its PushSubscription gives). */
export interface Device {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  addedAt: number;
}

/**
 * The timer message waiting at QStash: the chain id it carries, QStash's message id, when it rings (null: nothing due
 * in the next 7 days) and what it will say, worked out when it was set, so what rings always matches what was planned.
 */
export interface Chain {
  id: string;
  messageId: string | null;
  at: number | null;
  items?: { key: string; kind: "prayer" | "alarm"; title: string; body: string; url: string; alarmId?: string }[];
}

export interface AlarmState {
  settings: AlarmSettings;
  devices: Device[];
  chain: Chain | null;
  /** The moment of the last alarm that rang, so a repeated delivery can't ring it twice. */
  lastFired: number | null;
}

function emptyState(): AlarmState {
  return { settings: structuredClone(DEFAULT_SETTINGS), devices: [], chain: null, lastFired: null };
}

function parse(raw: string | null): AlarmState {
  if (!raw) return emptyState();
  try {
    const s = JSON.parse(raw) as Partial<AlarmState>;
    const base = emptyState();
    return {
      settings: { ...base.settings, ...s.settings, prayers: { ...base.settings.prayers, ...s.settings?.prayers } },
      devices: Array.isArray(s.devices) ? s.devices : [],
      chain: s.chain ?? null,
      lastFired: typeof s.lastFired === "number" ? s.lastFired : null,
    };
  } catch {
    return emptyState();
  }
}

// Sets the key only if it still holds what we read (an empty string standing for "no key yet").
const COMPARE_AND_SET = `
local cur = redis.call('GET', KEYS[1])
if (cur == false and ARGV[1] == '') or cur == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
end
return 0`;

export class AlarmStore {
  private redis: Redis;

  constructor(config: { url: string; token: string }) {
    // Our own JSON in and out, so the compare-and-set compares exactly the text that was read.
    this.redis = new Redis({ url: config.url, token: config.token, automaticDeserialization: false, enableTelemetry: false });
  }

  async read(): Promise<{ state: AlarmState; raw: string | null }> {
    const raw = await this.redis.get<string>(KEY);
    return { state: parse(raw), raw };
  }

  /** True if the new state was saved; false if the key changed since `raw` was read (read it again and redo). */
  async replace(raw: string | null, next: AlarmState): Promise<boolean> {
    const result = await this.redis.eval(COMPARE_AND_SET, [KEY], [raw ?? "", JSON.stringify(next)]);
    return Number(result) === 1;
  }
}
