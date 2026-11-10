// How the alarm routes answer when something goes wrong: 400 for bad input, 503 while the server isn't set up yet,
// 409 when the settings changed meanwhile, 500 otherwise. Messages are short and never contain a key.

import { errorMessage } from "../http";
import { NotConfiguredError, VersionConflictError } from "./engine";
import { BadInput } from "./validate";

export const NO_STORE = { "Cache-Control": "no-store" };

export function failure(err: unknown, what: string): Response {
  if (err instanceof BadInput) return Response.json({ error: `That wasn't saved: ${err.message}.` }, { status: 400, headers: NO_STORE });
  if (err instanceof NotConfiguredError) return Response.json({ error: err.message }, { status: 503, headers: NO_STORE });
  if (err instanceof VersionConflictError) return Response.json({ error: "The alarms were changed meanwhile." }, { status: 409, headers: NO_STORE });
  console.error(`[alarms] ${what} failed:`, errorMessage(err));
  return Response.json({ error: `Couldn't ${what} (${errorMessage(err)}).` }, { status: 500, headers: NO_STORE });
}
