// GET /api/builders  The AI tab's builder finds: new repos on GitHub, awesome-claude-code's newest additions,
// Claude Code releases, Show HN, Simon Willison and Latent Space's AI News. Behind the password lock (src/proxy.ts).

import { getBuilders } from "@/lib/social/builders";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function GET() {
  return Response.json(await getBuilders(), { headers: { "Cache-Control": "private, no-store" } });
}
