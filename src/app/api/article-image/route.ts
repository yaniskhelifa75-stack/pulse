import { findArticleImage } from "@/lib/articleImage";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get("url");
  return Response.json({ image: url ? await findArticleImage(url) : null });
}
