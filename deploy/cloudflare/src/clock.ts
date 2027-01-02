/**
 * ق-574 — what each call of Cloudflare's clock does. The cron of each copy is in wrangler.jsonc.
 *
 *   tick   every `CODIQ_TICK_MINUTES`: the scheduled jobs are called for, and the platform is asked
 *          whether it is ready. The database wakes once for both.
 *   look   between two ticks, while somebody uses the platform or the last look went wrong: asked
 *          again. A visitor has the database awake anyway, and a platform that is down costs none.
 *   warm   between two ticks, with nobody there: the server alone is touched, so the next visitor
 *          doesn't wait for it to start. The database sleeps.
 *
 * Staging's clock calls at its ticks alone, so its server sleeps between them too.
 */
import { WATCH_HEADER } from "./forward";
import { readiness, watchPlatform, type Mail, type WatchState } from "./watch";

const MINUTE_MS = 60_000;
/** A visit this recent is somebody using the platform: one call of the clock, and a bit. */
const BUSY_MS = 6 * MINUTE_MS;

type Turn = "tick" | "look" | "warm";
/** What the last look saw, and when a visitor last came. */
export type Known = { state?: WatchState; visitedAt?: number };

export function turnAt(at: number, tickMinutes: number, { state, visitedAt }: Known): Turn {
  if (Math.floor(at / MINUTE_MS) % tickMinutes === 0) return "tick";
  if (state?.missed) return "look";
  return at - (visitedAt ?? 0) < BUSY_MS ? "look" : "warm";
}

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * The call for the jobs, signed for its time. The key is drawn from the one the server signs
 * sessions with, by the same steps as phase1-backend/src/auth/keys.ts.
 */
export async function tickRequest(at: number, secret: string): Promise<Request> {
  const root = await crypto.subtle.importKey("raw", bytes(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: bytes("codiq/phase19/key-derivation"),
      info: bytes("codiq:clock"),
    },
    root,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign"]
  );
  const signature = hex(await crypto.subtle.sign("HMAC", key, bytes(`codiq.jobs.tick:${at}`)));
  return new Request("http://localhost/api/jobs/tick", {
    method: "POST",
    // The server refuses a write that didn't come over https; this one never left Cloudflare.
    headers: {
      [WATCH_HEADER]: "1",
      "x-codiq-tick": `${at}.${signature}`,
      "x-forwarded-proto": "https",
    },
  });
}

const READY = "http://localhost/api/ready";
const HEALTH = "http://localhost/api/health";

type Clock = {
  /** The minute this call was due at: the same when Cloudflare calls twice for it. */
  at: number;
  tickMinutes: number;
  /** The first server: the one the jobs run in. */
  primary: {
    fetch(request: Request): Promise<Response>;
    lastKnown(): Promise<Known>;
    keepWatchState(state: WatchState): Promise<unknown>;
  };
  secret: string;
  mail: Mail | null;
};

/** One call of the clock. */
export async function onClock({ at, tickMinutes, primary, secret, mail }: Clock): Promise<void> {
  const known = await primary.lastKnown();
  const turn = turnAt(at, tickMinutes, known);
  const ask = (url: string) =>
    readiness((signal) =>
      primary.fetch(new Request(url, { signal, headers: { [WATCH_HEADER]: "1" } }))
    );
  // A server that doesn't start is looked at at once, whoever is there.
  if (turn === "warm" && (await ask(HEALTH)()) === null) return;

  const look = async () => {
    const wrong = await ask(READY)();
    if (wrong) console.error(`clock: /api/ready: ${wrong}`);
    return wrong;
  };
  const memory = {
    read: async () => known.state,
    write: (state: WatchState) => primary.keepWatchState(state),
  };
  // The jobs are called for whatever became of the look, and after it: one waking for both.
  const watched = watchPlatform({ look, memory, mail, now: Date.now() });
  await watched.catch((error: unknown) => console.error("clock: the watch failed", error));
  if (turn !== "tick") return;
  const answer = await primary.fetch(await tickRequest(at, secret));
  await answer.body?.cancel();
  if (answer.status !== 202) console.error(`clock: the jobs were not started (${answer.status})`);
}

/** Where a monitor outside Cloudflare asks. Answered here: the server and its database sleep on. */
export const LAST_CHECK = "/api/ready/last";

/**
 * The last thing known, and never «ok» from a look too old to know: a tick and a half without one
 * means that the clock itself stopped.
 */
export function lastCheck(state: WatchState | undefined, tickMinutes: number, now: number) {
  const at = state?.lookedAt;
  const old = !at || now - at > 1.5 * tickMinutes * MINUTE_MS;
  const status = old ? "unknown" : state.wrong ? "down" : "ok";
  return Response.json(
    { status, checkedAt: at ? new Date(at).toISOString() : null },
    { status: status === "ok" ? 200 : 503, headers: { "cache-control": "no-store" } }
  );
}
