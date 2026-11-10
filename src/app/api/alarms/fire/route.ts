// Called by Upstash QStash at the minute an alarm is due (never by the page). It isn't behind the password lock, since
// QStash has no cookie (see src/proxy.ts): instead every call must carry QStash's signature, checked against the raw
// body, or it gets 401. Old, repeated or replaced messages get 200 so QStash doesn't keep retrying them; a real
// failure gets 500, so QStash tries again.

import { alarmConfig } from "@/lib/alarms/config";
import { fire } from "@/lib/alarms/engine";
import { NO_STORE, failure } from "@/lib/alarms/answer";
import { FIRE_PATH, verifiedFromQStash } from "@/lib/alarms/qstash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  const config = alarmConfig();
  if (!(await verifiedFromQStash(config, FIRE_PATH, req.headers.get("upstash-signature"), raw))) {
    return Response.json({ error: "Not from QStash." }, { status: 401, headers: NO_STORE });
  }
  let body: { chain?: unknown; at?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return Response.json({ ignored: "not JSON" }, { headers: NO_STORE });
  }
  if (typeof body.chain !== "string" || typeof body.at !== "number" || !Number.isFinite(body.at)) {
    return Response.json({ ignored: "no chain or time" }, { headers: NO_STORE });
  }
  if (config.missing.length) return Response.json({ ignored: "not set up" }, { headers: NO_STORE });
  try {
    return Response.json(await fire({ chain: body.chain, at: body.at }), { headers: NO_STORE });
  } catch (err) {
    return failure(err, "ring the alarm");
  }
}
