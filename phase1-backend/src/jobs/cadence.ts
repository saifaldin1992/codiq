/**
 * ق-574 — how often the clock outside calls. Each copy of the platform says it once, in
 * wrangler.jsonc: `CODIQ_TICK_MINUTES`, beside the cron that keeps it.
 */
const MINUTE_MS = 60_000;
const HALF_AN_HOUR = 30;

export function tickMs(environment: NodeJS.ProcessEnv = process.env): number {
  const minutes = Number(environment.CODIQ_TICK_MINUTES);
  return (Number.isInteger(minutes) && minutes > 0 ? minutes : HALF_AN_HOUR) * MINUTE_MS;
}

/** Two calls missed, and a bit: whatever should have come with them is late. */
export const lateAfterMs = () => 2 * tickMs() + 15 * MINUTE_MS;
