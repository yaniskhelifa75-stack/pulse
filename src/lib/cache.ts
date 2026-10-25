// A tiny in-memory cache so the dashboard doesn't re-download every feed on each request.
// Values live as long as the server process is running.
// How long to keep something can depend on the answer (e.g. a readable article for 6 hours, a failed
// download not at all), so `ttlMs` may be a function of the value. 0 or less means "don't keep it".

type Entry<T> = { value: T; expires: number };
type Ttl<T> = number | ((value: T) => number);

const store = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 500; // plenty for one person's reading

/** Past 500 entries, drop the expired ones, then the oldest, so memory stays small. */
function sweep(): void {
  if (store.size <= MAX_ENTRIES) return;
  const now = Date.now();
  for (const [key, entry] of store) {
    if (entry.expires <= now) store.delete(key);
  }
  for (const key of store.keys()) {
    if (store.size <= MAX_ENTRIES * 0.8) break;
    store.delete(key);
  }
}

/** Remember a value directly (used when one download answers two questions, like an article page and its photo). */
export function remember<T>(key: string, value: T, ttlMs: number): void {
  if (ttlMs <= 0) return;
  store.set(key, { value, expires: Date.now() + ttlMs });
  sweep();
}

export async function cached<T>(key: string, ttlMs: Ttl<T>, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > Date.now()) return hit.value;

  // If the same thing is already being fetched, wait for that instead of fetching twice.
  const pending = inflight.get(key) as Promise<T> | undefined;
  if (pending) return pending;

  const p = load()
    .then((value) => {
      remember(key, value, typeof ttlMs === "function" ? ttlMs(value) : ttlMs);
      return value;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Forget cached values whose key starts with the prefix (used by the manual refresh button). */
export function clearCache(prefix = ""): void {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
