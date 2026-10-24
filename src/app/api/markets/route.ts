import { getMarkets } from "@/lib/markets";
import { maybeClear } from "@/lib/refresh";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  maybeClear(request, "markets:");
  return Response.json(await getMarkets());
}
