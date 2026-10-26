"use client";

// If something on the page crashes outside the parts that have their own safety net (see components/Guard.tsx), this
// replaces Next's bare "Application error" with what went wrong and a way back. The error goes to the server log.

import { useEffect } from "react";
import { reportError } from "@/components/Guard";
import { isUpdateError, reloadForUpdate } from "@/lib/updateReload";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const updating = isUpdateError(error);
  useEffect(() => {
    // Files from an older version of Pulse: reload once to get the new one (no loop: see updateReload.ts).
    if (updating && reloadForUpdate()) return;
    reportError("Whole page", error);
  }, [error, updating]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6 py-16">
      <h1 className="font-display text-[28px] font-semibold tracking-tight">{updating ? "Pulse was updated" : "Pulse hit a problem"}</h1>
      <p className="text-[15px] leading-relaxed text-muted">
        {updating
          ? "A new version went live while Pulse was open. Reload to get it."
          : "Something on the page stopped working. It has been noted so it can be fixed. Reloading usually brings Pulse back."}
      </p>
      <p className="rounded-xl border border-line bg-surface px-4 py-3 font-mono text-[12.5px] leading-relaxed text-faint break-words">
        {error.message || "Unknown error"}
        {error.digest ? ` (${error.digest})` : ""}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => reset()} className="cta h-11 px-5 text-[15px]">
          Try again
        </button>
        <button type="button" onClick={() => window.location.reload()} className="pill px-5 py-2.5 text-[15px]">
          Reload Pulse
        </button>
      </div>
    </main>
  );
}
