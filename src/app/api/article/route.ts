// GET /api/article?url=...  The article's text and key points, so the reader can show it inside Pulse.
// Like every API route, it's behind the password lock (src/proxy.ts) when one is set.

import { getArticle } from "@/lib/article";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get("url");
  if (!url || url.length > 2_000) return Response.json({ error: "Missing or too long url" }, { status: 400 });
  const article = await getArticle(url);
  // Private: only this browser may keep a copy. "Couldn't load" isn't kept at all, so Try again works.
  const cache = article.status === "unavailable" && article.reason === "failed" ? "private, no-store" : "private, max-age=600";
  return Response.json(article, { headers: { "Cache-Control": cache } });
}
