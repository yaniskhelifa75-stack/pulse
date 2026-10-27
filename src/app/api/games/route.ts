import { getGames } from "@/lib/games";
import { lasting } from "@/lib/serverCache";

const games = lasting("games", 600, getGames);
import { errorMessage } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await games());
  } catch (err) {
    return Response.json({ error: `The gaming extras couldn't be loaded (${errorMessage(err)}).` }, { status: 502 });
  }
}
