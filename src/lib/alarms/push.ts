// Sends a notification to each phone or browser that signed up, with Web Push (the `web-push` package and the VAPID
// key pair). Apple's and Google's push services deliver it even when Pulse is closed and the phone is locked.
// - TTL 15 minutes: an alarm that couldn't be delivered by then is dropped rather than ringing late.
// - Urgency high, so the phone shows it straight away instead of saving it for later.
// - A device whose push service answers 404 or 410 has unsubscribed (or been reset): it's reported so it can be removed.
// Server only.

import { WebPushError, sendNotification } from "web-push";
import type { Device } from "./store";

export interface PushMessage {
  title: string;
  body: string;
  /** Same tag = the same notification, so a repeated delivery replaces it instead of showing a second one. */
  tag: string;
  url: string;
}

export interface PushResult {
  sent: number;
  failed: number;
  /** Endpoints that are gone for good (404/410). */
  gone: string[];
}

/** Only the real push services, so Pulse never sends requests to any other address it's given. */
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && PUSH_HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}

export async function pushAll(
  devices: Device[],
  messages: PushMessage[],
  vapid: { publicKey: string; privateKey: string },
  siteUrl: string | null,
): Promise<PushResult> {
  // Apple wants the "subject" to be an https: address or an email, never localhost. The site's own address is used.
  const subject = siteUrl ?? "mailto:alarms@pulse.invalid";
  const result: PushResult = { sent: 0, failed: 0, gone: [] };
  const jobs = devices.flatMap((device) =>
    messages.map(async (message) => {
      try {
        await sendNotification({ endpoint: device.endpoint, keys: device.keys }, JSON.stringify(message), {
          vapidDetails: { subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
          TTL: 900,
          urgency: "high",
          timeout: 10_000,
        });
        result.sent++;
      } catch (err) {
        result.failed++;
        const status = err instanceof WebPushError ? err.statusCode : 0;
        if ((status === 404 || status === 410) && !result.gone.includes(device.endpoint)) result.gone.push(device.endpoint);
        // The push service's host and status only: an endpoint is a private address, so it isn't logged.
        console.error("[alarms] push failed", new URL(device.endpoint).host, status || (err as Error).message);
      }
    }),
  );
  await Promise.all(jobs);
  return result;
}
