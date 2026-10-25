import { errorMessage } from "@/lib/http";
import { getPrayerTimes } from "@/lib/prayer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getPrayerTimes());
  } catch (err) {
    return Response.json({ error: `Prayer times couldn't be loaded (${errorMessage(err)}).` }, { status: 502 });
  }
}
