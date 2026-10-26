// After an update goes live, a page opened from before it (the phone keeps it in memory) asks for Pulse's script and
// style files by their old names, which no longer exist, and crashes. When that happens Pulse reloads itself once, so
// it picks up the new version. If it already reloaded for this in the last minute, it doesn't again (no reload loops):
// the safety nets (components/Guard.tsx) show their usual note instead.
// UPDATE_RELOAD_SCRIPT runs first thing in the page's <head> (app/layout.tsx), before the app itself, so it also
// works when the app can't start at all; isUpdateError() and reloadForUpdate() are for errors the app catches.

const KEY = "pulse.updateReload";
const WAIT_MS = 60_000;
/** How browsers word "a script or style file couldn't be loaded" (Chrome, Safari, Firefox, Next's own loader). */
const UPDATE_ERROR = /ChunkLoadError|Failed to load chunk|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

let reloadedThisPage = false;

/** True for an error that means the page's files are from an older version of Pulse. */
export function isUpdateError(error: unknown): boolean {
  if (!error) return false;
  const e = error as { name?: string; message?: string };
  return UPDATE_ERROR.test(`${e.name ?? ""} ${e.message ?? String(error)}`);
}

/** Reloads the page to pick up the new version, unless it already did in the last minute. True if it's reloading. */
export function reloadForUpdate(): boolean {
  if (reloadedThisPage) return false;
  try {
    const last = Number(window.sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < WAIT_MS) return false;
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // storage blocked: still reload, but only once for this page
  }
  reloadedThisPage = true;
  window.location.reload();
  return true;
}

/** The same check as a tiny script for the page's <head>: a Pulse file that fails to load, or a chunk error. */
export const UPDATE_RELOAD_SCRIPT = `(function(){var K=${JSON.stringify(KEY)},W=${WAIT_MS},R=${UPDATE_ERROR.toString()},done=false;
function reload(){if(done)return;try{var l=Number(sessionStorage.getItem(K)||0);if(Date.now()-l<W)return;sessionStorage.setItem(K,String(Date.now()))}catch(e){}done=true;location.reload()}
addEventListener("error",function(e){var t=e.target;if(t&&(t.tagName==="SCRIPT"||t.tagName==="LINK")&&/\\/_next\\/static\\//.test(t.src||t.href||""))reload()},true);
addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&R.test((r.name||"")+" "+(r.message||String(r))))reload()});})();`;
