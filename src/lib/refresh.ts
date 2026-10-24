// When the user presses "Refresh", forget cached data so it's downloaded again.
// Limited to once every 30 seconds per area so repeated clicks don't hammer the news sites.

import { clearCache } from "./cache";

const lastClear = new Map<string, number>();

export function maybeClear(request: Request, prefix: string): void {
  if (new URL(request.url).searchParams.get("refresh") !== "1") return;
  const last = lastClear.get(prefix) ?? 0;
  if (Date.now() - last < 30_000) return;
  lastClear.set(prefix, Date.now());
  clearCache(prefix);
}
