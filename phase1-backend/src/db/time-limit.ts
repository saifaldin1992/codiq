import { isRetryableTransactionError } from "./serializable-retry.js";

/**
 * ق-402 — the database stopped waiting: the statement ran past its limit (57014), waited too long
 * for a lock (55P03), or its transaction sat idle (25P03). The limits are the server role's own
 * (`deploy/database/least-privilege.sql`); nothing was written, and trying again is right.
 */
const TIME_LIMITS = ["57014", "55P03", "25P03"];

function isTimeLimitError(error: unknown): boolean {
  const raw = error as { code?: unknown; meta?: { code?: unknown } } | null;
  if (TIME_LIMITS.some((state) => raw?.code === state || raw?.meta?.code === state)) return true;
  // A model query has no code of its own for these: the engine quotes the driver's error.
  return (
    error instanceof Error &&
    TIME_LIMITS.some((state) => error.message.includes(`code: "${state}"`))
  );
}

/** Nothing was written and the same request may well succeed: a lost race, or a time limit. */
export function isMomentaryDatabaseError(error: unknown): boolean {
  return isRetryableTransactionError(error) || isTimeLimitError(error);
}
