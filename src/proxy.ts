// Runs before every page and API call. When the password lock is on (see src/lib/auth.ts),
// anyone without the session cookie is sent to the login page; API calls get a 401.

import { NextResponse, type NextRequest } from "next/server";
import { MISCONFIGURED_MESSAGE, SESSION_COOKIE, lockState, sameText, sessionToken } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const lock = lockState();
  if (lock.kind === "open") return NextResponse.next();
  if (lock.kind === "misconfigured") {
    return new NextResponse(MISCONFIGURED_MESSAGE, { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && sameText(cookie, await sessionToken(lock.password))) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in to Pulse first." }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except the login page itself and the files it needs to show, and the app's offline helper, manifest
  // and home-screen icons (no data in them; the phone fetches them on its own). Also not the two alarm routes QStash
  // calls (api/alarms/fire and api/alarms/rearm): QStash has no cookie, so they check its signature instead; nor the
  // alarm list the iPhone Shortcut reads (api/alarms/clock), which checks its private key. Every other /api/alarms
  // route stays behind the password.
  matcher: ["/((?!_next/static|_next/image|icon\\.svg|icons/|sw\\.js|manifest\\.webmanifest|login|api/login|api/alarms/fire|api/alarms/rearm|api/alarms/clock).*)"],
};
