// For the "Pulse Alarms" Shortcut on the iPhone, which copies your alarms into Apple's Clock app so they ring like a
// real alarm (loud, with snooze, through Silent mode). It answers plain text, one alarm per line ("Pulse Fajr 05:17"),
// for the next 24 hours. The Shortcut can't sign in, so this isn't behind the password lock (see src/proxy.ts):
// instead the link carries a private key (PULSE_CLOCK_KEY), shown to you only inside Pulse's alarms page. It can only
// read alarm times, nothing else.

import { createHash, timingSafeEqual } from "node:crypto";
import { clockLines, NotConfiguredError } from "@/lib/alarms/engine";
import { errorMessage } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TEXT = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };

function sameKey(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  const expected = process.env.PULSE_CLOCK_KEY?.trim() ?? "";
  const given = new URL(req.url).searchParams.get("key") ?? "";
  if (!expected || !given || !sameKey(given, expected)) {
    return new Response("This link isn't valid. Copy it again from Pulse's alarms page.", { status: 401, headers: TEXT });
  }
  try {
    return new Response((await clockLines()).join("\n"), { headers: TEXT });
  } catch (err) {
    if (err instanceof NotConfiguredError) return new Response("Pulse's alarms aren't set up on the server yet.", { status: 503, headers: TEXT });
    console.error("[alarms] clock list failed:", errorMessage(err));
    return new Response("Pulse couldn't load the alarms just now. Try again in a minute.", { status: 500, headers: TEXT });
  }
}
