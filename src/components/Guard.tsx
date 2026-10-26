"use client";

// A safety net around each part of the page (the weather, the prayer times, the map, a tab's news...). If one part
// crashes, only that part is replaced by a short note with "Try again", and the rest of Pulse keeps working. The error
// is sent to /api/client-error, which writes it to the server log, so a crash on the phone can be found and fixed.
// Also reportError(), used for errors outside any part (see Dashboard and app/error.tsx).
// If the crash is because the page is from before an update (its files are gone), Pulse reloads itself once instead
// (src/lib/updateReload.ts).

import { Component, type ErrorInfo, type ReactNode } from "react";
import { isUpdateError, reloadForUpdate } from "@/lib/updateReload";

let reported = 0;

/** Sends an error to the server log (at most 8 per page visit, and never twice the same). Never throws. */
export function reportError(part: string, error: unknown, componentStack?: string): void {
  try {
    if (reported >= 8) return;
    reported++;
    const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : JSON.stringify(error));
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        part,
        message: e.message.slice(0, 500),
        stack: e.stack?.slice(0, 1500),
        component: componentStack?.slice(0, 800),
        view: window.location.hash.slice(0, 40),
        ua: navigator.userAgent.slice(0, 200),
      }),
    }).catch(() => {});
  } catch {
    // reporting must never cause a second problem
  }
}

interface Props {
  /** What this part is called, for the note and the log ("Weather", "Football news"...). */
  name: string;
  children: ReactNode;
  /** Show nothing if it fails (for decoration, like the weather drawn behind the top of the page). */
  quiet?: boolean;
  /** Something else to show if it fails. */
  fallback?: (retry: () => void) => ReactNode;
}

export class Guard extends Component<Props, { failed: boolean; updating: boolean }> {
  state = { failed: false, updating: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    if (isUpdateError(error) && reloadForUpdate()) {
      this.setState({ updating: true });
      return;
    }
    reportError(this.props.name, error, info.componentStack ?? undefined);
  }

  retry = () => this.setState({ failed: false });

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.quiet) return null;
    if (this.state.updating) {
      return (
        <div role="status" className="rounded-[14px] border border-line bg-surface/70 px-4 py-3 text-[13.5px] text-muted">
          Updating Pulse…
        </div>
      );
    }
    if (this.props.fallback) return this.props.fallback(this.retry);
    return (
      <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] border border-line bg-surface/70 px-4 py-3 text-[13.5px] text-muted">
        <span>{this.props.name} couldn&apos;t load just now.</span>
        <button type="button" onClick={this.retry} className="pill px-3 py-1 text-[13px]">
          Try again
        </button>
      </div>
    );
  }
}
