// "Live from X": uses the official X API v2 recent search, only if X_BEARER_TOKEN is set in .env.
// Without a token, the dashboard shows a clear placeholder explaining what's needed.

import { cached } from "./cache";
import { errorMessage, fetchJson } from "./http";
import { X_TOPICS } from "./sources";
import type { XPost, XResponse } from "./types";

interface XSearch {
  data?: { id: string; text: string; author_id: string; created_at: string }[];
  includes?: { users?: { id: string; name: string; username: string }[] };
}

async function searchTopic(token: string, topic: (typeof X_TOPICS)[number]): Promise<XPost[]> {
  const params = new URLSearchParams({
    query: topic.query,
    max_results: "10",
    "tweet.fields": "created_at,author_id",
    expansions: "author_id",
    "user.fields": "name,username",
  });
  const data = await fetchJson<XSearch>(`https://api.x.com/2/tweets/search/recent?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const users = new Map((data.includes?.users ?? []).map((u) => [u.id, u]));
  return (data.data ?? []).map((t) => {
    const u = users.get(t.author_id);
    const handle = u?.username ?? "i";
    return {
      id: t.id,
      text: t.text,
      author: u?.name ?? "Unknown",
      handle,
      createdAt: t.created_at,
      link: `https://x.com/${handle}/status/${t.id}`,
      topic: topic.label,
    };
  });
}

/** Plain-English text for X API failures. X answers 402 when the developer account has run out of credits. */
function xErrorMessage(err: unknown): string {
  const msg = errorMessage(err);
  if (msg === "HTTP 402") {
    return "Your X developer account is out of API credits, so X isn't sending any posts. Add credits at developer.x.com and posts will show up on the next refresh.";
  }
  return `X API: ${msg}`;
}

export async function getXPosts(): Promise<XResponse> {
  const token = process.env.X_BEARER_TOKEN?.trim();
  const topics = X_TOPICS.map(({ id, label, query }) => ({ id, label, query }));
  if (!token) {
    return { fetchedAt: new Date().toISOString(), configured: false, topics, posts: [] };
  }
  // X rate limits are tight, so keep results for 5 minutes.
  const results = await Promise.allSettled(
    X_TOPICS.map((t) => cached(`x:${t.id}`, 5 * 60_000, () => searchTopic(token, t))),
  );
  const posts = results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  return {
    fetchedAt: new Date().toISOString(),
    configured: true,
    topics,
    posts,
    // Never echo the token; only the error message (e.g. "HTTP 403") is shown.
    error: failed.length ? xErrorMessage(failed[0].reason) : undefined,
  };
}
