// Password lock for the hosted copy of Pulse.
// - On your Mac (no PULSE_PASSWORD set): Pulse opens straight away, as before.
// - On Vercel: set PULSE_PASSWORD in the project settings. Each browser enters it once and stays
//   signed in for 180 days. Changing the password signs every browser out.
// - On Vercel without a password, Pulse refuses to open rather than being public by accident.

export const SESSION_COOKIE = "pulse_session";
export const SESSION_DAYS = 180;

export type Lock = { kind: "open" } | { kind: "locked"; password: string } | { kind: "misconfigured" };

export function lockState(): Lock {
  const password = process.env.PULSE_PASSWORD?.trim();
  if (password) return { kind: "locked", password };
  return process.env.VERCEL ? { kind: "misconfigured" } : { kind: "open" };
}

/** What the session cookie holds: a signature made with the password, so the password itself is never stored. */
export async function sessionToken(password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("pulse-session-v1"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares in constant time, so response timing doesn't leak how close a guess was. */
export function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Only same-site paths, so the login page can't be used to send people elsewhere. */
export function safeNext(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}

export const MISCONFIGURED_MESSAGE =
  "Pulse is locked: add a PULSE_PASSWORD environment variable in your Vercel project settings, then redeploy.";
