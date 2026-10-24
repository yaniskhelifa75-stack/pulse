import { getAllNews } from "@/lib/news";
import { maybeClear } from "@/lib/refresh";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  maybeClear(request, "news:");
  return Response.json(await getAllNews());
}
