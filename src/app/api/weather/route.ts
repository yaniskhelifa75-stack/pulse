import { errorMessage } from "@/lib/http";
import { getLondonWeather } from "@/lib/weather";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getLondonWeather());
  } catch (err) {
    return Response.json({ error: `The weather couldn't be loaded (${errorMessage(err)}).` }, { status: 502 });
  }
}
