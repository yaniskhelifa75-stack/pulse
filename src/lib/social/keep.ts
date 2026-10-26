// "Fresh, or the last good copy": loads something through the server's cache (cache.ts) and, if the source fails,
// hands back the last copy that worked instead of nothing, marked `stale`. After a failure Pulse waits a minute
// before asking that source again, so a source that's down isn't asked on every page load.

import { cached } from "../cache";

const lastGood = new Map<string, { value: unknown; at: number }>();
const lastFailure = new Map<string, { at: number; error: unknown }>();
const COOL_DOWN = 60 * 1000;

export interface Kept<T> {
  value: T;
  /** True when this is an older copy because the source didn't answer just now. */
  stale: boolean;
  error?: unknown;
}

export async function keep<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<Kept<T>> {
  const failed = lastFailure.get(key);
  const old = lastGood.get(key) as { value: T; at: number } | undefined;
  // It failed less than a minute ago: don't ask again yet.
  if (failed && Date.now() - failed.at < COOL_DOWN) {
    if (old) return { value: old.value, stale: true, error: failed.error };
    throw failed.error;
  }
  try {
    const value = await cached(key, ttlMs, load);
    lastGood.set(key, { value, at: Date.now() });
    lastFailure.delete(key);
    return { value, stale: false };
  } catch (error) {
    lastFailure.set(key, { at: Date.now(), error });
    if (old) return { value: old.value, stale: true, error };
    throw error;
  }
}
