/**
 * ق-331 — the store owner's webhooks: at most five addresses, each with the events it wants.
 * The signing secret is shown ONCE, when the address is added; the platform keeps it sealed
 * (secret-box) because it must sign with it later — a hash, as for API keys, cannot sign.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { HttpError } from "../../auth/auth.errors.js";
import { openSecret, sealSecret } from "../../auth/secret-box.js";
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { webhookUrlProblem } from "./address.js";
import { MAX_ATTEMPTS } from "./dispatch.js";
import { PING_EVENT, WEBHOOK_EVENTS } from "./events.js";
import { postSigned } from "./send.js";

const MAX_WEBHOOKS = 5;
const RECENT = 20;

const VIEW = {
  id: true,
  url: true,
  events: true,
  createdAt: true,
  disabledAt: true,
  lastSuccessAt: true,
  lostInARow: true,
} as const;

const DELIVERY = {
  id: true,
  webhookId: true,
  eventId: true,
  event: true,
  status: true,
  attempts: true,
  lastStatus: true,
  lastError: true,
  createdAt: true,
  deliveredAt: true,
  nextAttemptAt: true,
} as const;

export async function webhooksOverview(store: { id: string; slug: string }) {
  const db = await dbForStore(store.id);
  const webhooks = await db.storeWebhook.findMany({
    where: { storeId: store.id },
    select: VIEW,
    orderBy: { createdAt: "desc" },
  });
  const deliveries = await db.storeWebhookDelivery.findMany({
    where: { webhook: { storeId: store.id } },
    select: DELIVERY,
    orderBy: { createdAt: "desc" },
    take: RECENT,
  });
  return {
    storeSlug: store.slug,
    webhooks,
    deliveries,
    events: WEBHOOK_EVENTS,
    max: MAX_WEBHOOKS,
    maxAttempts: MAX_ATTEMPTS,
  };
}

export async function createWebhook(
  storeId: string,
  createdBy: string,
  input: { url: string; events: string[] }
) {
  const problem = webhookUrlProblem(input.url);
  if (problem) throw new HttpError(422, "WEBHOOK_URL_REFUSED", problem);
  const db = await dbForStoreWrite(storeId);
  const count = await db.storeWebhook.count({ where: { storeId } });
  if (count >= MAX_WEBHOOKS)
    throw new HttpError(
      409,
      "WEBHOOK_LIMIT",
      `${MAX_WEBHOOKS} روابط على الأكثر — احذف واحداً أوّلاً.`
    );
  const secret = `whsec_${randomBytes(32).toString("base64url")}`;
  const webhook = await db.storeWebhook.create({
    data: {
      storeId,
      url: input.url,
      events: Array.from(new Set(input.events)),
      secretSealed: sealSecret("webhook-signing-secret", secret),
      createdBy,
    },
    select: VIEW,
  });
  return { webhook, secret };
}

async function ownWebhook(storeId: string, webhookId: string) {
  const db = await dbForStoreWrite(storeId);
  const webhook = await db.storeWebhook.findFirst({
    where: { id: webhookId, storeId },
    select: { id: true, url: true, secretSealed: true },
  });
  if (!webhook) throw new HttpError(404, "WEBHOOK_NOT_FOUND", "لا يوجد رابط بهذا.");
  return { db, webhook };
}

export async function deleteWebhook(storeId: string, webhookId: string) {
  const { db, webhook } = await ownWebhook(storeId, webhookId);
  await db.storeWebhook.delete({ where: { id: webhook.id } });
  return { deleted: true };
}

/** Back on after it was stopped: queued again from now on, and counted from the beginning. */
export async function enableWebhook(storeId: string, webhookId: string) {
  const { db, webhook } = await ownWebhook(storeId, webhookId);
  return {
    webhook: await db.storeWebhook.update({
      where: { id: webhook.id },
      data: { disabledAt: null, lostInARow: 0 },
      select: VIEW,
    }),
  };
}

/** «أرسل تجربة»: one signed ping now, answered with what the address said. Not retried. */
export async function pingWebhook(store: { id: string; slug: string }, webhookId: string) {
  const { webhook } = await ownWebhook(store.id, webhookId);
  const id = randomUUID();
  const body = JSON.stringify({
    id,
    type: PING_EVENT,
    createdAt: new Date().toISOString(),
    store: store.slug,
    data: {},
  });
  const result = await postSigned(
    webhook.url,
    openSecret("webhook-signing-secret", webhook.secretSealed),
    { "codiq-event": PING_EVENT, "codiq-event-id": id, "codiq-delivery-attempt": "1" },
    body
  );
  return { result };
}
