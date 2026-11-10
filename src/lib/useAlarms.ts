"use client";

// The alarms sheet's data: loads the settings from /api/alarms and saves your changes.
// - The last copy is kept on this phone (src/lib/snapshot.ts, key "alarms"), so the sheet opens straight away and still
//   shows your alarms with no internet. Changing them needs the internet, so editing is off while offline.
// - Changes show at once, then go to the server one at a time, each on top of the last saved copy. If the server's copy
//   changed meanwhile (a once-only alarm switching itself off after it rang, say), the change is redone on the new
//   copy. If saving fails, the sheet goes back to what's saved and says why.

import { useCallback, useEffect, useRef, useState } from "react";
import { readSnapshot, writeSnapshot } from "./snapshot";
import type { AlarmSettings, AlarmsResponse } from "./types";

const SNAP_KEY = "alarms";
const SNAP_AGE = 365 * 86_400_000;

export type AlarmsStatus = "loading" | "ready" | "offline" | "error";
export type AlarmEdit = (s: AlarmSettings) => AlarmSettings;

class HttpFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {
    super(message);
  }
}

async function call(path: string, init?: RequestInit): Promise<Record<string, unknown>> {
  const res = await fetch(path, { cache: "no-store", ...init });
  // Signed out (the session ended): back to the password page.
  if (res.status === 401) window.location.assign("/login");
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new HttpFailure(typeof body.error === "string" ? body.error : `HTTP ${res.status}`, res.status, body);
  return body;
}

function offlineNow(err: unknown): boolean {
  return (typeof navigator !== "undefined" && navigator.onLine === false) || err instanceof TypeError;
}

export function useAlarms(active: boolean) {
  const [data, setData] = useState<AlarmsResponse | null>(null);
  const [status, setStatus] = useState<AlarmsStatus>("loading");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What the server last confirmed, and the changes waiting to be saved on top of it.
  const confirmed = useRef<AlarmsResponse | null>(null);
  const queue = useRef<AlarmEdit[]>([]);
  const working = useRef(false);

  const show = useCallback(() => {
    const base = confirmed.current;
    if (!base) return;
    setData({ ...base, settings: queue.current.reduce((s, op) => op(structuredClone(s)), base.settings) });
  }, []);

  const accept = useCallback(
    (fresh: AlarmsResponse) => {
      confirmed.current = fresh;
      writeSnapshot(SNAP_KEY, fresh);
      setSavedAt(null);
      setStatus("ready");
      show();
    },
    [show],
  );

  const load = useCallback(async () => {
    try {
      accept((await call("/api/alarms")) as unknown as AlarmsResponse);
    } catch (err) {
      setStatus(offlineNow(err) ? "offline" : "error");
      if (!offlineNow(err)) setError((err as Error).message);
    }
  }, [accept]);

  useEffect(() => {
    if (!active) return;
    const kept = readSnapshot<AlarmsResponse>(SNAP_KEY, SNAP_AGE);
    if (kept && !confirmed.current) {
      confirmed.current = kept.value;
      setSavedAt(kept.at);
      show();
    }
    setStatus((s) => (s === "ready" ? s : "loading"));
    void load();
    const onOnline = () => void load();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [active, load, show]);

  /** Saves the waiting changes one at a time. */
  const work = useCallback(async () => {
    if (working.current) return;
    working.current = true;
    setSaving(true);
    try {
      while (queue.current.length && confirmed.current) {
        const op = queue.current[0];
        const put = (base: AlarmsResponse) =>
          call("/api/alarms", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...op(structuredClone(base.settings)), version: base.settings.version }),
          });
        let fresh: Record<string, unknown>;
        try {
          fresh = await put(confirmed.current);
        } catch (err) {
          if (!(err instanceof HttpFailure && err.status === 409 && err.body.latest)) throw err;
          // Changed meanwhile: redo this change on the server's latest copy.
          confirmed.current = err.body.latest as AlarmsResponse;
          fresh = await put(confirmed.current);
        }
        queue.current.shift();
        accept(fresh as unknown as AlarmsResponse);
      }
    } catch (err) {
      queue.current = [];
      show();
      setError(offlineNow(err) ? "You're offline, so that wasn't saved." : `That wasn't saved: ${(err as Error).message}`);
      if (offlineNow(err)) setStatus("offline");
    } finally {
      working.current = false;
      setSaving(false);
    }
  }, [accept, show]);

  /** Applies a change on screen straight away and saves it. */
  const edit = useCallback(
    (op: AlarmEdit) => {
      if (!confirmed.current) return;
      setError(null);
      queue.current.push(op);
      show();
      void work();
    },
    [show, work],
  );

  const sendTest = useCallback(async (): Promise<{ sent: number; devices: number }> => {
    const r = await call("/api/alarms/test", { method: "POST" });
    return { sent: Number(r.sent) || 0, devices: Number(r.devices) || 0 };
  }, []);

  return { data, status, savedAt, saving, error, setError, edit, reload: load, sendTest };
}
