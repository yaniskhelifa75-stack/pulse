// Errors from the page (see src/components/Guard.tsx): written to the server log (Vercel's runtime logs) so a crash on
// the phone can be found. Behind the password lock like every other route. Only short plain text is kept.

export const dynamic = "force-dynamic";

function text(v: unknown, max: number): string | undefined {
  return typeof v === "string" ? v.replace(/[^\S\n]+/g, " ").slice(0, max) : undefined;
}

export async function POST(req: Request) {
  try {
    const raw = await req.text();
    if (raw.length > 8000) return new Response(null, { status: 413 });
    const b = JSON.parse(raw) as Record<string, unknown>;
    console.error(
      "[client-error]",
      JSON.stringify({
        part: text(b.part, 60),
        message: text(b.message, 500),
        view: text(b.view, 40),
        ua: text(b.ua, 200),
        stack: text(b.stack, 1500),
        component: text(b.component, 800),
      }),
    );
  } catch {
    // not JSON: ignore
  }
  return new Response(null, { status: 204 });
}
