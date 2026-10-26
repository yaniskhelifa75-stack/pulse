import { getGames } from "@/lib/games";
import { errorMessage } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getGames());
  } catch (err) {
    return Response.json({ error: `The gaming extras couldn't be loaded (${errorMessage(err)}).` }, { status: 502 });
  }
}
