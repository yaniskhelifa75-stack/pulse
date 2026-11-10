// The alarms' settings: GET gives them (with the push key the phone needs and what rings next, and puts the timer back
// if it went missing), PUT saves new ones. Behind the password lock like every other route (src/proxy.ts).

import { currentAlarms, getAlarms, saveSettings, VersionConflictError } from "@/lib/alarms/engine";
import { NO_STORE, failure } from "@/lib/alarms/answer";
import { parseSettings, readJson } from "@/lib/alarms/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getAlarms(), { headers: NO_STORE });
  } catch (err) {
    return failure(err, "load the alarms");
  }
}

export async function PUT(req: Request) {
  try {
    const settings = parseSettings(await readJson(req));
    return Response.json(await saveSettings(settings), { headers: NO_STORE });
  } catch (err) {
    // Changed meanwhile (another phone, or a once-only alarm switching itself off): answer with the latest copy.
    if (err instanceof VersionConflictError) {
      try {
        return Response.json({ error: "The alarms were changed meanwhile.", latest: await currentAlarms() }, { status: 409, headers: NO_STORE });
      } catch (inner) {
        return failure(inner, "save the alarms");
      }
    }
    return failure(err, "save the alarms");
  }
}
