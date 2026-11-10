// The timer: Upstash QStash calls Pulse back at the exact minute the next alarm is due (/api/alarms/fire), and once a
// day at 03:00 London time as a safety net (/api/alarms/rearm). Only messages QStash really sent are accepted: each one
// carries a signature made with the signing keys, checked here against the raw body and the address it was sent to.
// Server only.

import { Client, Receiver } from "@upstash/qstash";
import type { AlarmConfig } from "./config";

export const FIRE_PATH = "/api/alarms/fire";
export const REARM_PATH = "/api/alarms/rearm";
export const REARM_SCHEDULE_ID = "pulse-alarms-rearm";

/** QStash's free plan can hold a message for up to 7 days; a little less, to be safe. */
export const MAX_DELAY_MS = 7 * 86_400_000 - 3_600_000;

export interface FireBody {
  chain: string;
  at: number;
}

type Ready = { qstash: NonNullable<AlarmConfig["qstash"]>; siteUrl: string };

export class Timer {
  private client: Client;
  private siteUrl: string;

  constructor({ qstash, siteUrl }: Ready) {
    // devMode false: never start QStash's local test server, whatever the environment says.
    this.client = new Client({ token: qstash.token, baseUrl: qstash.baseUrl, devMode: false, enableTelemetry: false });
    this.siteUrl = siteUrl;
  }

  /** Asks QStash to call /api/alarms/fire at `at` (ms). Returns the message id. */
  async schedule(body: FireBody): Promise<string> {
    const res = await this.client.publishJSON({
      url: this.siteUrl + FIRE_PATH,
      body,
      notBefore: Math.floor(body.at / 1000),
      retries: 3,
    });
    return res.messageId;
  }

  /** Cancels a waiting message. Best effort: one that already went (or is gone) is fine to ignore. */
  async cancel(messageId: string): Promise<void> {
    try {
      await this.client.messages.cancel(messageId);
    } catch {
      // already delivered or expired: the chain id check ignores it anyway
    }
  }

  /** The daily safety net, created or updated in place (same id every time). */
  async ensureDailyRearm(): Promise<void> {
    await this.client.schedules.create({
      scheduleId: REARM_SCHEDULE_ID,
      destination: this.siteUrl + REARM_PATH,
      cron: "CRON_TZ=Europe/London 0 3 * * *",
      body: "{}",
      headers: { "Content-Type": "application/json" },
      retries: 2,
    });
  }
}

/**
 * True only for a request QStash signed for this exact address. `body` must be the raw text, read before any parsing.
 * The address is the one QStash was asked to call, built from the site's public address (the request's own URL can
 * differ behind Vercel's proxy).
 */
export async function verifiedFromQStash(config: AlarmConfig, path: string, signature: string | null, body: string): Promise<boolean> {
  if (!config.signing || !config.siteUrl || !signature) return false;
  const receiver = new Receiver({
    currentSigningKey: config.signing.currentSigningKey,
    nextSigningKey: config.signing.nextSigningKey,
    devMode: false,
  });
  try {
    return await receiver.verify({ signature, body, url: config.siteUrl + path, clockTolerance: 5 });
  } catch {
    return false;
  }
}
