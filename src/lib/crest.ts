// Team crests from ESPN. Safe to use on the server and in the browser.

/** ESPN's dark-background version of a crest (Spurs' and others' navy crests vanish on Pulse's dark page). */
export function darkCrest(url: string | undefined): string | undefined {
  return url?.replace("/teamlogos/soccer/500/", "/teamlogos/soccer/500-dark/");
}
