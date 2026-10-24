import { maybeClear } from "@/lib/refresh";
import { getScores } from "@/lib/scores";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  maybeClear(request, "scores:");
  return Response.json(await getScores());
}
