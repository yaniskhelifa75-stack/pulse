// Keeps a whole answer (all the news, the Transfers tracker, the AI tab...) in Next.js's own server cache. On Vercel
// that cache is shared by Pulse's servers and survives one going to sleep, which Pulse's in-memory copies (cache.ts)
// don't, so opening Pulse after a quiet spell doesn't wait for every feed to download again. Once `seconds` have
// passed, the kept answer is still served at once while a fresh one is made in the background.
// But a kept answer more than 3 times that old (e.g. after a night, or days, with Pulse closed) is never shown: Pulse
// waits for a fresh one instead, so opening it after a while shows today's news, not the last copy from days ago.
// `fresh` (the Refresh button) skips the kept answer and marks it out of date.

import { revalidateTag, unstable_cache } from "next/cache";

export function lasting<T>(name: string, seconds: number, load: () => Promise<T>): (fresh?: boolean) => Promise<T> {
  const tag = `pulse:${name}`;
  const maxAgeMs = seconds * 3 * 1000;
  const stamped = async () => ({ at: Date.now(), value: await load() });
  const kept = unstable_cache(stamped, ["pulse", name, "v2"], { revalidate: seconds, tags: [tag] });
  const loadFresh = async () => {
    const value = await load();
    revalidateTag(tag, "max");
    return value;
  };
  return async (fresh = false) => {
    if (fresh) return loadFresh();
    const copy = await kept();
    return Date.now() - copy.at > maxAgeMs ? loadFresh() : copy.value;
  };
}
