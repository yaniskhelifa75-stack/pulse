// This phone's push address: POST adds it (or refreshes it) so it gets the alarms, DELETE takes it off.
// Only addresses from the real push services are accepted (src/lib/alarms/push.ts). Behind the password lock.

import { addDevice, removeDevice } from "@/lib/alarms/engine";
import { NO_STORE, failure } from "@/lib/alarms/answer";
import { parseDevice, parseEndpoint, readJson } from "@/lib/alarms/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const devices = await addDevice(parseDevice(await readJson(req)));
    return Response.json({ devices }, { headers: NO_STORE });
  } catch (err) {
    return failure(err, "turn on alarms for this phone");
  }
}

export async function DELETE(req: Request) {
  try {
    const devices = await removeDevice(parseEndpoint(await readJson(req)));
    return Response.json({ devices }, { headers: NO_STORE });
  } catch (err) {
    return failure(err, "turn off alarms for this phone");
  }
}
