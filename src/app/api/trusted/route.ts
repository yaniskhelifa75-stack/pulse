// GET /api/trusted?section=banking|world  "From people you trust" and "Trending on Bluesky" for Banking & Markets
// or World & Politics. Behind the password lock like every API route (src/proxy.ts).

import { lasting } from "@/lib/serverCache";
import { getTrusted } from "@/lib/social/trusted";

const trusted = { banking: lasting("trusted-banking", 600, () => getTrusted("banking")), world: lasting("trusted-world", 600, () => getTrusted("world")) };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request: Request) {
  const section = new URL(request.url).searchParams.get("section");
  if (section !== "banking" && section !== "world") return Response.json({ error: "section must be banking or world" }, { status: 400 });
  return Response.json(await trusted[section](), { headers: { "Cache-Control": "private, no-store" } });
}
