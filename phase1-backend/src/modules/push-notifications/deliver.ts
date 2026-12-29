/**
 * ق-322 — one message to a set of browsers. Each request is signed with the platform's VAPID key
 * and encrypted to the browser's own keys (aes128gcm, RFC 8291) by web-push; it goes out with
 * fetch. The push service answers at once — it, not we, holds the message until the phone wakes.
 *
 * BEST EFFORT, like every domain-event handler: a push is a nudge, not the record. The order page,
 * the inbox and the status mail are the record, so a push that fails is logged and not retried.
 * A browser the service reports gone (404 / 410: the shopper revoked permission or cleared the
 * site) is deleted; five failures in a row retire a subscription the same way.
 */
import type { PrismaClient } from "@prisma/client";
import { generateRequestDetails } from "web-push";
import { logger } from "../../logging/logger.js";
import { isPushServiceEndpoint } from "./endpoint.js";
import { vapidKeys } from "./vapid.js";

type PushTarget = { id: string; endpoint: string; p256dh: string; authKey: string };
/** What the service worker draws: no order contents, no message text — a lock screen is public. */
export type PushMessage = { title: string; body: string; url: string; tag: string };

/** A day: an order update older than that is no longer news. */
const TTL_SECONDS = 24 * 60 * 60;
const SEND_TIMEOUT_MS = 10_000;
const RETIRE_AFTER_FAILURES = 5;

type Outcome = "sent" | "gone" | "failed";

/** «high» wakes a sleeping phone at once; «normal» waits until it is next awake. */
type Urgency = "normal" | "high";

async function sendOne(
  target: PushTarget,
  message: PushMessage,
  urgency: Urgency
): Promise<Outcome> {
  const keys = vapidKeys();
  if (!keys || !isPushServiceEndpoint(target.endpoint)) return "gone";
  const details = generateRequestDetails(
    { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.authKey } },
    JSON.stringify(message),
    { vapidDetails: keys, TTL: TTL_SECONDS, urgency }
  );
  const headers = Object.fromEntries(
    Object.entries(details.headers).map(([name, value]) => [name, String(value)])
  );
  try {
    const answer = await fetch(details.endpoint, {
      method: details.method,
      headers,
      body: details.body ? new Uint8Array(details.body) : null,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (answer.status === 404 || answer.status === 410) return "gone";
    return answer.ok ? "sent" : "failed";
  } catch (error) {
    logger.warn("push.send_failed", { err: error });
    return "failed";
  }
}

export async function deliver(
  db: PrismaClient,
  targets: PushTarget[],
  message: PushMessage,
  urgency: Urgency = "normal"
) {
  const tally = { sent: [] as string[], gone: [] as string[], failed: [] as string[] };
  if (!vapidKeys()) return { sent: 0, gone: 0, failed: 0 };
  for (const target of targets) tally[await sendOne(target, message, urgency)].push(target.id);
  if (tally.gone.length)
    await db.pushSubscription.deleteMany({ where: { id: { in: tally.gone } } });
  if (tally.sent.length)
    await db.pushSubscription.updateMany({
      where: { id: { in: tally.sent } },
      data: { failures: 0, lastSentAt: new Date() },
    });
  if (tally.failed.length) {
    await db.pushSubscription.updateMany({
      where: { id: { in: tally.failed } },
      data: { failures: { increment: 1 } },
    });
    await db.pushSubscription.deleteMany({
      where: { id: { in: tally.failed }, failures: { gte: RETIRE_AFTER_FAILURES } },
    });
  }
  return { sent: tally.sent.length, gone: tally.gone.length, failed: tally.failed.length };
}

export const TARGET = { id: true, endpoint: true, p256dh: true, authKey: true } as const;
