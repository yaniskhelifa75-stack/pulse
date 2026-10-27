// Keeps a whole answer (all the news, the Transfers tracker, the AI tab...) in Next.js's own server cache. On Vercel
// that cache is shared by Pulse's servers and survives one going to sleep, which Pulse's in-memory copies (cache.ts)
// don't, so opening Pulse after a quiet spell doesn't wait for every feed to download again. Once `seconds` have
// passed, the kept answer is still served at once while a fresh one is made in the background.
// `fresh` (the Refresh button) skips the kept answer and marks it out of date.

import { revalidateTag, unstable_cache } from "next/cache";

export function lasting<T>(name: string, seconds: number, load: () => Promise<T>): (fresh?: boolean) => Promise<T> {
  const tag = `pulse:${name}`;
  const kept = unstable_cache(load, ["pulse", name, "v1"], { revalidate: seconds, tags: [tag] });
  return async (fresh = false) => {
    if (!fresh) return kept();
    const value = await load();
    revalidateTag(tag, "max");
    return value;
  };
}
