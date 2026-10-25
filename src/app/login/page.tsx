import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PulseMark } from "@/components/Icons";
import { MISCONFIGURED_MESSAGE, lockState, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in · Pulse" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const lock = lockState();
  if (lock.kind === "open") redirect(safeNext(next));

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="card w-full max-w-sm p-7 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl border border-line-2 bg-surface-2 text-ai">
            <PulseMark animated className="size-5" />
          </span>
          <h1 className="font-display text-[22px] font-semibold">Pulse</h1>
        </div>

        {lock.kind === "misconfigured" ? (
          <p className="text-[14.5px] leading-relaxed text-muted">{MISCONFIGURED_MESSAGE}</p>
        ) : (
          <form method="post" action="/api/login" className="space-y-4">
            <input type="hidden" name="next" value={safeNext(next)} />
            <label className="block space-y-2">
              <span className="text-[13.5px] text-muted">Password</span>
              <input
                type="password"
                name="password"
                required
                autoFocus
                autoComplete="current-password"
                className="h-12 w-full rounded-xl border border-line-2 bg-surface-2 px-4 text-[15px] text-ink outline-none focus:border-ai"
              />
            </label>
            {error ? (
              <p role="alert" className="text-[13.5px] text-down">
                That password didn&apos;t work. Try again.
              </p>
            ) : null}
            <button type="submit" className="cta h-12 w-full text-[15px]">
              Open Pulse
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
