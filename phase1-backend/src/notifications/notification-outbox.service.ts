/**
 * codiq phase 15 — transactional notification outbox.
 * Every enqueue helper takes the SAME Prisma transaction client as the business
 * event, so a committed order always has its notification row and a rolled-back
 * operation never leaves one behind. The merchant's mail of a new order is always
 * sent (ق-566): the platform owner alone may stop it. His other mails honor the store's
 * notification preferences; customer-directed events require the master switch
 * plus a known address. Payloads carry display-safe snapshots only.
 */
import { Prisma } from "@prisma/client";
import { signalOutboxWork } from "../jobs/outbox-signal.js";
import { prisma } from "../db/prisma.js";
import { cashToCollectIqd } from "../services/delivery/fields.js";
import { LIVE } from "../services/soft-delete/constants.js";

type OutboxWriter = Prisma.TransactionClient | typeof prisma;

export interface NotificationPreferences {
  orderStatusChanged: boolean;
  lowStock: boolean;
}

export function normalizePreferences(configuration: unknown): NotificationPreferences {
  const raw = (configuration ?? {}) as Record<string, unknown>;
  const stored = (raw.preferences ?? {}) as Record<string, unknown>;
  return {
    orderStatusChanged: stored.orderStatusChanged !== false,
    lowStock: stored.lowStock !== false,
  };
}

/**
 * CD-1b — the «مندوبك في الطريق» toggle.
 *
 * It lives in configuration.courierDispatch, NOT inside `preferences`:
 * the phase-15 contract pins that object to exactly {orderStatusChanged,
 * lowStock} and asserts it with a strict deepEqual, so adding a key there
 * would break an existing suite. This follows the
 * same precedent 20B-2 set for configuration.abandonedCart.
 *
 * Unlike the 20B-2 marketing opt-in, this one defaults ON: it is a transactional
 * service message about an order the customer already placed, matching the
 * default-on behavior of every other phase-15 order notification.
 */
interface CourierDispatchSettings {
  enabled: boolean;
}

const COURIER_DISPATCHED_EVENT_TYPE = "order.courier_dispatched";

export function normalizeCourierDispatchSettings(configuration: unknown): CourierDispatchSettings {
  const raw = (configuration ?? {}) as Record<string, unknown>;
  const stored = (raw.courierDispatch ?? {}) as Record<string, unknown>;
  return { enabled: stored.enabled !== false };
}

interface StoreNotificationPolicy {
  enabled: boolean;
  /** ق-566: the platform owner's switch for the merchant's mail of a new order. */
  orderMail: boolean;
  preferences: NotificationPreferences;
  courierDispatch: CourierDispatchSettings;
  merchantEmail: string;
  storeName: string;
  storeSlug: string;
}

async function storeNotificationPolicy(
  tx: OutboxWriter,
  storeId: string
): Promise<StoreNotificationPolicy | null> {
  const store = await tx.store.findUnique({
    where: { id: storeId },
    select: {
      name: true,
      slug: true,
      merchant: { select: { email: true } },
      notificationSettings: {
        select: { isEnabled: true, orderMailEnabled: true, configuration: true },
      },
    },
  });
  if (!store) return null;
  return {
    enabled: store.notificationSettings?.isEnabled === true,
    orderMail: store.notificationSettings?.orderMailEnabled !== false,
    preferences: normalizePreferences(store.notificationSettings?.configuration),
    courierDispatch: normalizeCourierDispatchSettings(store.notificationSettings?.configuration),
    merchantEmail: store.merchant.email,
    storeName: store.name,
    storeSlug: store.slug,
  };
}

export async function enqueueOrderCreated(
  tx: OutboxWriter,
  input: {
    storeId: string;
    orderId: string;
    orderNumber: string;
    totalIqd: number;
    customerName: string;
    customerEmail: string | null;
    pickup?: boolean;
  }
) {
  const policy = await storeNotificationPolicy(tx, input.storeId);
  if (!policy) return;
  const payload = {
    orderNumber: input.orderNumber,
    totalIqd: input.totalIqd,
    customerName: input.customerName,
    storeName: policy.storeName,
    pickup: input.pickup === true,
  };
  if (policy.orderMail) {
    await tx.notificationOutbox.create({
      data: {
        storeId: input.storeId,
        eventType: "order.created",
        orderId: input.orderId,
        recipientKind: "merchant",
        channel: "email",
        recipient: policy.merchantEmail,
        payload,
      },
    });
    signalOutboxWork();
  }
  if (policy.enabled && input.customerEmail) {
    await tx.notificationOutbox.create({
      data: {
        storeId: input.storeId,
        eventType: "order.created",
        orderId: input.orderId,
        recipientKind: "customer",
        channel: "email",
        recipient: input.customerEmail,
        payload,
      },
    });
    signalOutboxWork();
  }
}

export async function enqueueOrderStatusChanged(
  tx: OutboxWriter,
  input: {
    storeId: string;
    orderId: string;
    orderNumber: string;
    fromStatus: string;
    toStatus: string;
    customerEmail: string | null;
    pickup?: boolean;
    /**
     * ق-214 — WHO moved the order. A merchant does not need an email telling him
     * what he himself just did, and sending one is not free: the operational
     * channel has a per-recipient daily ceiling (19-د) that exists to protect a
     * SHOPPER from a store, and the merchant's own copies were spending it. Seven
     * statuses per order meant the ceiling was reached in about three days' work,
     * after which the message that actually matters — «طلب جديد», the trigger for
     * the COD confirmation call — was deferred to tomorrow.
     *
     * So the merchant copy is for the transitions he did NOT make: the shopper's
     * self-cancellation, an expiry sweep, a platform actor. `undefined` keeps the
     * old behaviour for callers that do not know the actor.
     */
    actorKind?: string | null;
  }
) {
  const policy = await storeNotificationPolicy(tx, input.storeId);
  if (!policy || !policy.enabled) return;
  const payload = {
    orderNumber: input.orderNumber,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    storeName: policy.storeName,
    pickup: input.pickup === true,
  };
  const movedByTheShop = input.actorKind === "merchant" || input.actorKind === "staff";
  if (policy.preferences.orderStatusChanged && !movedByTheShop) {
    await tx.notificationOutbox.create({
      data: {
        storeId: input.storeId,
        eventType: "order.status_changed",
        orderId: input.orderId,
        recipientKind: "merchant",
        channel: "email",
        recipient: policy.merchantEmail,
        payload,
      },
    });
    signalOutboxWork();
  }
  if (input.customerEmail) {
    await tx.notificationOutbox.create({
      data: {
        storeId: input.storeId,
        eventType: "order.status_changed",
        orderId: input.orderId,
        recipientKind: "customer",
        channel: "email",
        recipient: input.customerEmail,
        payload,
      },
    });
    signalOutboxWork();
  }
}

/**
 * CD-1b — «مندوبك في الطريق». Enqueued from INSIDE the order-transition
 * transaction (same writer as enqueueOrderStatusChanged), so the message
 * commits with the transition or not at all.
 *
 * Customer-directed only: no merchant copy, and the row is skipped honestly
 * when the order carries no customer email — exactly like the phase-15
 * customer branches, which is why a guest/email-less order simply produces
 * nothing rather than a dead row.
 *
 * dedupeKey `courier_dispatched:{orderId}` + UNIQUE(store_id, dedupe_key) make
 * "one courier notice per order, forever" structural. The pre-check is the
 * primary guard so the common repeat path never raises a constraint violation
 * inside the caller's transaction; the P2002 swallow is the
 * race-proof second line.
 */
export async function enqueueCourierDispatched(
  tx: OutboxWriter,
  input: {
    storeId: string;
    orderId: string;
    orderNumber: string;
    customerEmail: string | null;
  }
) {
  const policy = await storeNotificationPolicy(tx, input.storeId);
  if (!policy || !policy.enabled || !policy.courierDispatch.enabled) return;
  if (!input.customerEmail) return;
  const dedupeKey = `courier_dispatched:${input.orderId}`;
  const existing = await tx.notificationOutbox.findFirst({
    where: { storeId: input.storeId, dedupeKey },
    select: { id: true },
  });
  if (existing) return;
  // Review batch 4, م-٣: what the shopper has to have ready — read here, in the transition's own
  // transaction, so the notice and the order agree.
  const payment = await tx.storeOrder.findUniqueOrThrow({
    where: { id: input.orderId },
    select: {
      paymentStatus: true,
      paymentMethodCode: true,
      totalIqd: true,
      deliveryFeeIqd: true,
      receivedIqd: true,
    },
  });
  try {
    await tx.notificationOutbox.create({
      data: {
        storeId: input.storeId,
        eventType: COURIER_DISPATCHED_EVENT_TYPE,
        orderId: input.orderId,
        recipientKind: "customer",
        channel: "email",
        recipient: input.customerEmail,
        dedupeKey,
        payload: {
          orderNumber: input.orderNumber,
          storeName: policy.storeName,
          storeSlug: policy.storeSlug,
          trackingUrl: `/store/${encodeURIComponent(policy.storeSlug)}/track`,
          cashIqd: cashToCollectIqd(payment),
        },
      },
    });
    signalOutboxWork();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return;
    throw error;
  }
}

/**
 * ق-477 — the merchant hears when an option's stock comes down to its threshold, and again when it
 * runs out; between the two, and while it stays low, nothing more is sent. Every coming-down after
 * a refill is news again. Called inside the movement's own transaction, right AFTER the stock was
 * written: the number read here is the one this movement left behind, whoever else is selling.
 */
export async function enqueueLowStockIfCrossed(
  tx: OutboxWriter,
  moved: { storeId: string; variantId: string; taken: number }
) {
  if (moved.taken <= 0) return;
  const variant = await tx.productVariant.findFirst({
    where: { id: moved.variantId, storeId: moved.storeId, ...LIVE },
    select: {
      productId: true,
      name: true,
      sku: true,
      stockQuantity: true,
      lowStockThreshold: true,
      product: { select: { name: true } },
    },
  });
  if (!variant || variant.lowStockThreshold <= 0) return;
  const now = variant.stockQuantity;
  const before = now + moved.taken;
  const reached = (level: number) => before > level && now <= level;
  if (!reached(variant.lowStockThreshold) && !reached(0)) return;
  const policy = await storeNotificationPolicy(tx, moved.storeId);
  if (!policy || !policy.enabled || !policy.preferences.lowStock) return;
  const productName = variant.product.name;
  const variantName = variant.name ?? productName;
  await tx.notificationOutbox.create({
    data: {
      storeId: moved.storeId,
      eventType: "low_stock",
      productId: variant.productId,
      recipientKind: "merchant",
      channel: "email",
      recipient: policy.merchantEmail,
      payload: {
        productName: variantName === productName ? productName : `${productName} (${variantName})`,
        sku: variant.sku,
        variantId: moved.variantId,
        variantName,
        stockQuantity: now,
        lowStockThreshold: variant.lowStockThreshold,
        storeName: policy.storeName,
      },
    },
  });
  signalOutboxWork();
}
