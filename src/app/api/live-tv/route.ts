import { findLiveVideo, isTvChannel } from "@/lib/liveTv";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const channel = new URL(request.url).searchParams.get("channel") ?? "";
  if (!isTvChannel(channel)) return Response.json({ error: "Unknown channel." }, { status: 400 });
  return Response.json(await findLiveVideo(channel));
}
