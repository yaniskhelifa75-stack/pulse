// GET /api/league?comp=eng.1  The league table and the top scorers, assists and shots-on-target leaders for one
// competition, for the Leagues section of the Football tab. Only Pulse's own competitions are accepted (anything
// else gets a 400). Behind the password lock (src/proxy.ts) like every API route.

import { errorMessage } from "@/lib/http";
import { getLeague } from "@/lib/league";
import { COMPETITIONS } from "@/lib/sources";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 20;

export async function GET(request: Request) {
  const comp = new URL(request.url).searchParams.get("comp") ?? "";
  if (!COMPETITIONS.some((c) => c.id === comp)) {
    return Response.json({ error: "Unknown competition" }, { status: 400 });
  }
  try {
    return Response.json(await getLeague(comp), { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return Response.json({ error: `ESPN didn't answer (${errorMessage(err)})` }, { status: 502 });
  }
}
