// GET /api/builders  The AI tab's builder finds: new repos on GitHub, awesome-claude-code's newest additions,
// Claude Code releases, Show HN, Simon Willison and Latent Space's AI News. Behind the password lock (src/proxy.ts).

import { lasting } from "@/lib/serverCache";
import { getBuilders } from "@/lib/social/builders";

const builders = lasting("builders", 600, getBuilders);

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET() {
  return Response.json(await builders(), { headers: { "Cache-Control": "private, no-store" } });
}
