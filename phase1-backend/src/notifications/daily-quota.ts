/**
 * ق-576 — Resend's day. Its free plan sends a set number of messages a day, for both copies of the
 * platform together, and says with every answer how many went. Near its end the rest is kept for
 * what cannot wait (outbox/turn.ts).
 *
 * Known from the last answer alone, by each process for itself: a paid plan says nothing of a day,
 * and nothing is kept. The day is Resend's, by UTC.
 */
const KEPT_FROM = 80;
const DAY_MS = 24 * 60 * 60 * 1000;

let last: { day: number; used: number } | null = null;
const dayOf = (at: Date) => Math.floor(at.valueOf() / DAY_MS);

/** Reads the day's count off an answer. */
export function noteDailyQuota(response: Response, now = new Date()): void {
  const used = response.headers.get("x-resend-daily-quota");
  if (used !== null && /^\d+$/.test(used)) last = { day: dayOf(now), used: Number(used) };
  else if (response.ok) last = null;
}

/** The day is spent; how long until the next one. */
export function noteQuotaSpent(now = new Date()): number {
  last = { day: dayOf(now), used: Number.POSITIVE_INFINITY };
  return (dayOf(now) + 1) * DAY_MS - now.valueOf();
}

/** Is what is left of today kept for what cannot wait? */
export const restIsKept = (now: Date): boolean =>
  last !== null && last.day === dayOf(now) && last.used >= KEPT_FROM;
