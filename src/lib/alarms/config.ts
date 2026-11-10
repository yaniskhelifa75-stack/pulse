// Which keys the alarms need on the server, read from the environment. An empty value counts as "not set", so the
// alarms simply say they need setting up instead of crashing. Server only. Never logs or returns a key's value: only
// the names of the ones that are missing.
// - Web Push: VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (made once on the Mac, see README "Alarms").
// - Upstash Redis keeps the settings and the phones' push addresses: UPSTASH_REDIS_REST_URL / _TOKEN, or the names the
//   Vercel Marketplace may use instead, KV_REST_API_URL / KV_REST_API_TOKEN.
// - Upstash QStash is the timer that calls Pulse at the minute an alarm is due: QSTASH_TOKEN and its two signing keys.
//   QSTASH_URL (a regional QStash address) is used only if it's set.
// - The site's own address, which QStash calls back: Vercel gives it as VERCEL_PROJECT_PRODUCTION_URL.

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export interface AlarmConfig {
  vapid: { publicKey: string; privateKey: string } | null;
  redis: { url: string; token: string } | null;
  /** For sending timer messages. */
  qstash: { token: string; baseUrl: string | undefined } | null;
  /** For checking that a call really came from QStash (needs only these two keys). */
  signing: { currentSigningKey: string; nextSigningKey: string } | null;
  /** "https://pulse-xyz.vercel.app", or null when Pulse doesn't know its public address (on the Mac). */
  siteUrl: string | null;
  /** Names of the settings still missing (empty when everything is ready). */
  missing: string[];
}

export function alarmConfig(): AlarmConfig {
  const missing: string[] = [];
  const need = (name: string) => {
    const v = env(name);
    if (!v) missing.push(name);
    return v;
  };

  const publicKey = need("VAPID_PUBLIC_KEY");
  const privateKey = need("VAPID_PRIVATE_KEY");

  const redisUrl = env("UPSTASH_REDIS_REST_URL") || env("KV_REST_API_URL");
  const redisToken = env("UPSTASH_REDIS_REST_TOKEN") || env("KV_REST_API_TOKEN");
  if (!redisUrl) missing.push("UPSTASH_REDIS_REST_URL");
  if (!redisToken) missing.push("UPSTASH_REDIS_REST_TOKEN");

  const qToken = need("QSTASH_TOKEN");
  const current = need("QSTASH_CURRENT_SIGNING_KEY");
  const next = need("QSTASH_NEXT_SIGNING_KEY");

  const host = env("VERCEL_PROJECT_PRODUCTION_URL").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!host) missing.push("VERCEL_PROJECT_PRODUCTION_URL");

  return {
    vapid: publicKey && privateKey ? { publicKey, privateKey } : null,
    redis: redisUrl && redisToken ? { url: redisUrl, token: redisToken } : null,
    qstash: qToken ? { token: qToken, baseUrl: env("QSTASH_URL") || undefined } : null,
    signing: current && next ? { currentSigningKey: current, nextSigningKey: next } : null,
    siteUrl: host ? `https://${host}` : null,
    missing,
  };
}
