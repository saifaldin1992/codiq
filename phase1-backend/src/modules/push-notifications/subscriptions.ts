/**
 * ق-322 — saving a browser's yes, and taking it back. A browser is one endpoint across the
 * platform: when another person signs in on the same phone and says yes, the row moves to him.
 * Ten browsers per person at most; the eleventh retires the oldest.
 */
import type { PrismaClient } from "@prisma/client";
import { HttpError } from "../../auth/auth.errors.js";
import { dbForMarket, dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { isPushServiceEndpoint } from "./endpoint.js";
import type { SubscribeInput } from "./schema.js";
import { vapidKeys } from "./vapid.js";

type PushOwner =
  { shopperId: string } | { merchantId: string } | { storeId: string; customerId: string };
type Columns = Record<"shopperId" | "merchantId" | "storeId" | "customerId", string | null>;

const MAX_BROWSERS = 10;

const NOBODY: Columns = { shopperId: null, merchantId: null, storeId: null, customerId: null };
/** Only a store's customer lives with that store; the others are the platform's own people. */
const dbFor = (owner: PushOwner, write = false) =>
  !("storeId" in owner)
    ? Promise.resolve(dbForMarket())
    : write
      ? dbForStoreWrite(owner.storeId)
      : dbForStore(owner.storeId);

/** What a browser needs before it may ask: is it on, and with which public key. */
export function pushKey() {
  const keys = vapidKeys();
  return keys ? { enabled: true, publicKey: keys.publicKey } : { enabled: false, publicKey: null };
}

async function retireOldest(db: PrismaClient, owner: PushOwner) {
  const rows = await db.pushSubscription.findMany({
    where: owner,
    orderBy: { updatedAt: "desc" },
    skip: MAX_BROWSERS,
    select: { id: true },
  });
  if (rows.length)
    await db.pushSubscription.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
}

export async function savePushSubscription(owner: PushOwner, input: SubscribeInput) {
  if (!vapidKeys())
    throw new HttpError(409, "PUSH_NOT_CONFIGURED", "الإشعارات غير مفعّلة على المنصّة بعد.");
  if (!isPushServiceEndpoint(input.endpoint))
    throw new HttpError(422, "PUSH_ENDPOINT_REFUSED", "عنوان الإشعارات ليس من خدمة متصفّح معروفة.");
  const db = await dbFor(owner, true);
  const data = {
    p256dh: input.keys.p256dh,
    authKey: input.keys.auth,
    marketing: input.marketing,
    failures: 0,
    ...NOBODY,
    ...owner,
  };
  const row = await db.pushSubscription.upsert({
    where: { endpoint: input.endpoint },
    create: { endpoint: input.endpoint, ...data },
    update: data,
    select: { marketing: true },
  });
  await retireOldest(db, owner);
  return { subscribed: true, marketing: row.marketing };
}

export async function pushSubscriptionState(owner: PushOwner, endpoint: string) {
  const db = await dbFor(owner);
  const row = await db.pushSubscription.findFirst({
    where: { endpoint, ...owner },
    select: { marketing: true },
  });
  return { subscribed: Boolean(row), marketing: row?.marketing ?? false };
}

export async function removePushSubscription(owner: PushOwner, endpoint: string) {
  const db = await dbFor(owner, true);
  await db.pushSubscription.deleteMany({ where: { endpoint, ...owner } });
  return { subscribed: false, marketing: false };
}
