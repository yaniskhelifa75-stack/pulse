import { getAllNews } from "@/lib/news";
import { maybeClear } from "@/lib/refresh";
import { lasting } from "@/lib/serverCache";

// All the news, kept 4 minutes in the server cache (src/lib/serverCache.ts) so a waking server answers at once.
const allNews = lasting("news", 240, getAllNews);

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  maybeClear(request, "news:");
  const fresh = new URL(request.url).searchParams.get("refresh") === "1";
  return Response.json(await allNews(fresh));
}
