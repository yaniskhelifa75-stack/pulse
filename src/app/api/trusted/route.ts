// GET /api/trusted?section=banking|world  "From people you trust" and "Trending on Bluesky" for Banking & Markets
// or World & Politics. Behind the password lock like every API route (src/proxy.ts).

import { getTrusted } from "@/lib/social/trusted";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET(request: Request) {
  const section = new URL(request.url).searchParams.get("section");
  if (section !== "banking" && section !== "world") return Response.json({ error: "section must be banking or world" }, { status: 400 });
  return Response.json(await getTrusted(section), { headers: { "Cache-Control": "private, no-store" } });
}
