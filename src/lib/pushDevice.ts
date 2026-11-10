"use client";

// This phone's side of the alarms: can it get notifications here, asking for permission, and signing up with the
// phone's push service so the server can wake it (see src/lib/alarms/push.ts).
// - On an iPhone, notifications only work in Pulse opened from the Home Screen (iOS 16.4 or later), not in a Safari tab.
// - iOS only asks for permission in direct answer to a tap, so enable() must be called straight from a button's click,
//   and asks first, before anything else.
// - resubscribe() runs when the sheet opens: if permission is on but the phone dropped its push address (iOS can, after
//   an update), it quietly signs up again and tells the server.

export type PushSupport = "ok" | "home-screen" | "unsupported";
export type PushPermission = NotificationPermission | "unsupported";

function isIOS(): boolean {
  const ua = navigator.userAgent;
  // iPads say "Macintosh" but have a touch screen.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isIPhone(): boolean {
  return /iPhone|iPod/.test(navigator.userAgent);
}

/** Opened from the Home Screen as its own app (not in a browser tab). */
export function isStandalone(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

export function pushSupport(): PushSupport {
  if (isIOS() && !isStandalone()) return "home-screen";
  const ok = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  return ok ? "ok" : "unsupported";
}

export function pushPermission(): PushPermission {
  return "Notification" in window ? Notification.permission : "unsupported";
}

/** Pulse's offline helper (public/sw.js), which shows the notifications. It's only turned on in the live app. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const found = await navigator.serviceWorker.getRegistration();
  if (found) return found;
  // Registered a moment after the page loads (src/components/AppShell.tsx): wait a little for it.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(sub: PushSubscription, key: Uint8Array): boolean {
  const k = sub.options?.applicationServerKey;
  if (!k) return true; // not every browser says; assume it's ours
  const a = new Uint8Array(k);
  return a.length === key.length && a.every((b, i) => b === key[i]);
}

async function tellServer(sub: PushSubscription): Promise<void> {
  const res = await fetch("/api/alarms/device", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
}

/** Signs this phone up (or keeps its current sign-up) and tells the server. Permission must already be granted. */
async function subscribe(publicKey: string): Promise<PushSubscription> {
  const reg = await registration();
  if (!reg) throw new Error("Pulse's offline helper isn't running here, so notifications can't be shown");
  const key = keyBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) {
    // Signed up with an older key pair: start again with the current one.
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await tellServer(sub);
  return sub;
}

/** "Turn on alarms": call it straight from the tap. Returns the permission the phone ended up with. */
export async function enable(publicKey: string): Promise<PushPermission> {
  if (!("Notification" in window)) return "unsupported";
  // Asked first, before any other waiting, so iOS still sees it as the answer to the tap.
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return permission;
  await subscribe(publicKey);
  return permission;
}

/** Is this phone signed up right now? */
export async function hasSubscription(): Promise<boolean> {
  try {
    const reg = await registration();
    return !!(reg && (await reg.pushManager.getSubscription()));
  } catch {
    return false;
  }
}

let checked = false;

/** Once per visit: if permission is on, make sure the phone is still signed up and the server knows it. Never throws. */
export async function resubscribe(publicKey: string): Promise<boolean> {
  if (checked || pushSupport() !== "ok" || pushPermission() !== "granted") return hasSubscription();
  checked = true;
  try {
    await subscribe(publicKey);
    return true;
  } catch {
    checked = false;
    return hasSubscription();
  }
}

/** "Turn off here": takes this phone off the alarms (the others keep getting them). */
export async function disable(): Promise<void> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await fetch("/api/alarms/device", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}
