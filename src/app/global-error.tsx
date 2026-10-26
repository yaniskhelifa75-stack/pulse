"use client";

// The last safety net, for a crash in the page's frame itself (see app/error.tsx for everything inside it).

import { useEffect } from "react";
import { reportError } from "@/components/Guard";
import { isUpdateError, reloadForUpdate } from "@/lib/updateReload";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (isUpdateError(error) && reloadForUpdate()) return;
    reportError("Page frame", error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ background: "#05060b", color: "#eef1f8", fontFamily: "system-ui, sans-serif", padding: "48px 24px" }}>
        <h1 style={{ fontSize: 26 }}>Pulse hit a problem</h1>
        <p style={{ color: "#a6aec2" }}>It has been noted so it can be fixed. Reloading usually brings Pulse back.</p>
        <p style={{ color: "#7d869c", fontFamily: "ui-monospace, monospace", fontSize: 12.5 }}>{error.message || "Unknown error"}</p>
        <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 12, padding: "10px 18px", borderRadius: 12 }}>
          Reload Pulse
        </button>
      </body>
    </html>
  );
}
