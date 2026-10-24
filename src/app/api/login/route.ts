import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_DAYS, lockState, safeNext, sameText, sessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const lock = lockState();
  const form = await request.formData();
  const next = safeNext(form.get("next"));
  if (lock.kind !== "locked") return NextResponse.redirect(new URL(next, request.url), 303);

  const given = String(form.get("password") ?? "");
  const expected = await sessionToken(lock.password);
  if (!given || !sameText(await sessionToken(given), expected)) {
    // A short pause on every wrong guess makes guessing slow.
    await new Promise((r) => setTimeout(r, 700));
    const back = new URL("/login", request.url);
    back.searchParams.set("error", "1");
    if (next !== "/") back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303);
  }

  const res = NextResponse.redirect(new URL(next, request.url), 303);
  res.cookies.set(SESSION_COOKIE, expected, {
    httpOnly: true,
    secure: new URL(request.url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return res;
}
