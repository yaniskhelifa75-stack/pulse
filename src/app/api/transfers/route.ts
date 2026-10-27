// GET /api/transfers  The Transfers tracker: transfer stories with their deal stage and clubs, Fabrizio Romano's
// latest videos and podcast episodes, and what's trending on Bluesky. Each source is kept on the server for a while
// (src/lib/social/ttl.ts), so this is quick to call. Behind the password lock like every API route (src/proxy.ts).

import { lasting } from "@/lib/serverCache";
import { getTransfers } from "@/lib/social/transfers";

const transfers = lasting("transfers", 300, getTransfers);

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET() {
  return Response.json(await transfers(), { headers: { "Cache-Control": "private, no-store" } });
}
