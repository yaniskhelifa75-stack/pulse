// GET /api/match?comp=eng.1&id=401878767  Everything about one match, for the match sheet.
// Only Pulse's own competitions and plain ESPN match numbers are accepted. Behind the password lock
// (src/proxy.ts) like every API route.

import { getMatchDetail } from "@/lib/matchDetail";
import { COMPETITIONS } from "@/lib/sources";
import { errorMessage } from "@/lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const comp = params.get("comp") ?? "";
  const id = params.get("id") ?? "";
  if (!COMPETITIONS.some((c) => c.id === comp) || !/^\d{6,12}$/.test(id)) {
    return Response.json({ error: "Unknown competition or match" }, { status: 400 });
  }
  try {
    const detail = await getMatchDetail(comp, id);
    return Response.json(detail, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return Response.json({ error: `ESPN didn't answer (${errorMessage(err)})` }, { status: 502 });
  }
}
