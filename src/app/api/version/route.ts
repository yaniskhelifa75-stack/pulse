// Which version of Pulse is live right now (the git commit it was built from). The page asks when it opens and when
// you come back to it: if the answer differs from its own version, a newer Pulse is live and the page switches to it
// (components/AppShell.tsx). Never kept by the offline helper (public/sw.js), so the answer is always the server's.

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ build: process.env.PULSE_BUILD ?? null }, { headers: { "cache-control": "no-store" } });
}
