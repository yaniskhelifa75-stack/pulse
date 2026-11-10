// "Send a test": a "Test alarm" notification to every phone that has alarms on, straight away. Behind the password lock.

import { sendTest } from "@/lib/alarms/engine";
import { NO_STORE, failure } from "@/lib/alarms/answer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    return Response.json(await sendTest(), { headers: NO_STORE });
  } catch (err) {
    return failure(err, "send the test");
  }
}
