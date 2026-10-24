import { maybeClear } from "@/lib/refresh";
import { getXPosts } from "@/lib/x";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  maybeClear(request, "x:");
  return Response.json(await getXPosts());
}
