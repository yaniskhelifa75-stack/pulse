// The daily safety net: QStash calls this at 03:00 London time (schedule "pulse-alarms-rearm", set on every save) and
// Pulse puts the alarm timer back if it's missing or was missed. Signature-checked like /api/alarms/fire, not behind
// the password lock (QStash has no cookie).

import { alarmConfig } from "@/lib/alarms/config";
import { rearm } from "@/lib/alarms/engine";
import { NO_STORE, failure } from "@/lib/alarms/answer";
import { REARM_PATH, verifiedFromQStash } from "@/lib/alarms/qstash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  const config = alarmConfig();
  if (!(await verifiedFromQStash(config, REARM_PATH, req.headers.get("upstash-signature"), raw))) {
    return Response.json({ error: "Not from QStash." }, { status: 401, headers: NO_STORE });
  }
  if (config.missing.length) return Response.json({ ignored: "not set up" }, { headers: NO_STORE });
  try {
    return Response.json(await rearm(), { headers: NO_STORE });
  } catch (err) {
    return failure(err, "check the alarm timer");
  }
}
