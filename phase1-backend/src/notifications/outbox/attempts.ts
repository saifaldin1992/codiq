/**
 * ق-427 — how long a message is tried, and how one attempt ends.
 *
 * Tried for A DAY from its first attempt: at once, then after 30 seconds, doubling up to a quarter
 * of an hour — or later, when the provider says when to come back. A day is also how long the
 * provider remembers the key that keeps one message from arriving twice, so nothing is tried by
 * itself after it. What still has not gone out waits for
 * the owner's «أعد الإرسال» (`modules/platform-mail`).
 */
import type { NotificationOutbox, Prisma } from "@prisma/client";
import { dbForPlatformDesk } from "../../db/tenant-router.js";
import { EMAIL_CODE_EVENT, EMAIL_CODE_MINUTES } from "../email-code-message.js";
import type { OutboxBatchResult } from "./batch.js";

export const OUTBOX_RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;
const FIRST_RETRY_SECONDS = 30;
const LONGEST_RETRY_SECONDS = 15 * 60;

export function retryDelaySeconds(attemptCount: number): number {
  return Math.min(LONGEST_RETRY_SECONDS, FIRST_RETRY_SECONDS * 2 ** Math.max(0, attemptCount - 1));
}

/** Ends this worker's hold on a row — only while the hold is still this worker's (ت-٢). */
export async function settle(
  id: string,
  claimToken: string,
  data: Prisma.NotificationOutboxUpdateManyMutationInput
) {
  await dbForPlatformDesk().notificationOutbox.updateMany({
    where: { id, claimToken },
    data: { ...data, claimToken: null, claimedAt: null },
  });
}

/** The end of the road: nothing more is tried until the owner presses. */
export async function giveUp(
  row: { id: string; attemptCount: number },
  claimToken: string,
  result: OutboxBatchResult,
  { outcome }: { outcome: string }
) {
  const { id, attemptCount } = row;
  await settle(id, claimToken, { status: "dead_letter", attemptCount, lastOutcome: outcome });
  result.deadLettered += 1;
}

/** A failed attempt: tried again with backoff, until its day is over. */
export async function failAttempt(
  row: Pick<NotificationOutbox, "id" | "attemptCount" | "firstAttemptAt">,
  claimToken: string,
  now: Date,
  result: OutboxBatchResult,
  failure: { outcome: string; final?: boolean; retryAfterMs?: number }
) {
  const attemptCount = row.attemptCount + 1;
  const firstAttemptAt = row.firstAttemptAt ?? now;
  const wait = Math.max(retryDelaySeconds(attemptCount) * 1000, failure.retryAfterMs ?? 0);
  const nextAttemptAt = new Date(now.valueOf() + wait);
  if (failure.final || dayIsOver(firstAttemptAt, nextAttemptAt))
    return giveUp({ id: row.id, attemptCount }, claimToken, result, failure);
  await settle(row.id, claimToken, {
    status: "retry_scheduled",
    attemptCount,
    firstAttemptAt,
    nextAttemptAt,
    lastOutcome: failure.outcome,
  });
  result.retried += 1;
}

export const dayIsOver = (firstAttemptAt: Date | null, at: Date) =>
  firstAttemptAt !== null && at.valueOf() - firstAttemptAt.valueOf() >= OUTBOX_RETRY_WINDOW_MS;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const number = (value: unknown, otherwise: number) => Number(value ?? otherwise) || otherwise;

/** How long the link inside a message lives, as the message itself says it. */
const LINK_LIFE_MS: Record<string, (payload: Record<string, unknown>) => number> = {
  "auth.password_reset": (payload) => number(payload.expiresInMinutes, 45) * MINUTE,
  "shopper.email_confirm": (payload) => number(payload.expiresInHours, 48) * HOUR,
  [EMAIL_CODE_EVENT]: () => EMAIL_CODE_MINUTES * MINUTE,
  "account.email_change": (payload) => number(payload.hours, 24) * HOUR,
};

/** A message whose link no longer opens is not sent: it would only send its reader to a refusal. */
export function linkExpired(
  row: Pick<NotificationOutbox, "eventType" | "payload" | "createdAt">,
  now: Date
): boolean {
  const life = LINK_LIFE_MS[row.eventType];
  if (!life) return false;
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  return now.valueOf() - row.createdAt.valueOf() > life(payload);
}
