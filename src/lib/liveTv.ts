// Finds a Live TV channel's current live stream with the YouTube Data API, when YOUTUBE_API_KEY is set.
// Without a key Live TV still works: it uses the fixed stream links in sources.ts, or YouTube's own
// "this channel's live stream" link. One lookup costs 100 of the key's 10,000 free daily units, so answers are
// remembered for 3 hours (20 minutes when the channel isn't live), and only channels you press Play on are looked up.

import { cached } from "./cache";
import { fetchJson } from "./http";
import { LIVE_TV_CHANNELS } from "./sources";

const LIVE_TTL = 3 * 60 * 60 * 1000;
const OFF_AIR_TTL = 20 * 60 * 1000;

export function isTvChannel(channelId: string): boolean {
  return LIVE_TV_CHANNELS.some((c) => c.id === channelId);
}

/**
 * The channel's most-watched live video right now. `configured` is true only when YouTube actually answered,
 * so `videoId: null` with `configured: true` means "not live right now"; otherwise the page uses its fallbacks.
 */
export async function findLiveVideo(channelId: string): Promise<{ videoId: string | null; configured: boolean }> {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  if (!key) return { videoId: null, configured: false };
  try {
    const videoId = await cached(
      `tv:${channelId}`,
      (v: string | null) => (v ? LIVE_TTL : OFF_AIR_TTL),
      async () => {
        const url =
          `https://www.googleapis.com/youtube/v3/search?part=id&type=video&eventType=live&order=viewCount&maxResults=1` +
          `&channelId=${encodeURIComponent(channelId)}&key=${encodeURIComponent(key)}`;
        const d = await fetchJson<{ items?: { id?: { videoId?: string } }[] }>(url);
        const id = d.items?.[0]?.id?.videoId;
        return id && /^[\w-]{11}$/.test(id) ? id : null;
      },
    );
    return { videoId, configured: true };
  } catch {
    // Quota used up, bad key or YouTube down: we don't know, so the page falls back to the fixed link.
    return { videoId: null, configured: false };
  }
}
