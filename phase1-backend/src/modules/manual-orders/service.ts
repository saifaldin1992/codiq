/**
 * Ideas study ج-1 — an order the merchant enters by hand: the customer rang, wrote on
 * WhatsApp, or stood at the counter and wants it delivered. The owner's four decisions
 * (2026-12-14):
 *
 *  1. The order lands on the store's customer with that phone — one person, one history —
 *     and a new guest row is made only when the store has never seen the number.
 *  2. It may be entered while the store is on vacation (`paused`) or in maintenance: those
 *     close the shop window to shoppers, not the merchant's own book.
 *  3. Money already received is recorded with its method (`received_iqd`); the courier
 *     collects the rest and the payout subtracts it (the previous commit).
 *  4. A discount per line, up to the line's price, and the delivery fee from the
 *     governorate table unless the merchant types another.
 *
 * From creation on it is an ordinary order: `new`, reserved stock, the same state machine,
 * the same ledger. What it does NOT take from the storefront, on purpose: the per-order cap
 * (a shopper's limit, not the merchant's), coupons and points (the line discount is the
 * merchant's own tool), add-ons, and the «new order» e-mail to the merchant who typed it.
 * A capped pre-order (س-5) DOES hold him (ق-319), unless he overrides it on purpose — and then
 * the order's first timeline entry says so.
 */
import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../auth/auth.errors.js";
import { normalizePhone } from "../../auth/identity.js";
import { withSerializableRetry } from "../../db/serializable-retry.js";
import { domainEvents } from "../../events/domain-events.js";
import { withCodesCounted } from "../../services/digital-codes.js";
import { effectiveStoreState } from "../../services/availability.service.js";
import { assertWithinPlanLimit } from "../../services/entitlement.service.js";
import { toGovernorateKey } from "../../services/governorates.js";
import { deliveryRateForGovernorate } from "../../services/storefront/addresses.js";
import { hash } from "../../services/storefront/shared.js";
import { assertPreorderRoom } from "../../services/preorder-bookings.js";
import type { ManualOrderInput } from "./schema.js";

type Tx = Prisma.TransactionClient;
type Actor = { kind: string; id: string };

/** Decision (1): the store's customer with this phone, or a new guest row for it. */
async function customerForPhone(tx: Tx, storeId: string, phone: string, fullName: string) {
  // A market shopper's row keeps the number in `phone` and none in `phone_normalized`
  // (market-cart/checkout/customer.ts), so both are looked at; the store's own key wins.
  const rows = await tx.customer.findMany({
    where: { storeId, OR: [{ phoneNormalized: phone }, { phoneNormalized: null, phone }] },
    select: { id: true, isActive: true, phoneNormalized: true },
    take: 2,
  });
  const row = rows.find((candidate) => candidate.phoneNormalized) ?? rows[0];
  if (row && !row.isActive)
    throw new HttpError(
      403,
      "CUSTOMER_DISABLED",
      "هذا الزبون موقوف في متجرك — أعد تفعيله من دليل العملاء قبل تسجيل طلب له."
    );
  if (row) return row.id;
  // Two clicks at once both find nothing; the unique (store, phone) index fails the second,
  // and the retry finds the row the first one made.
  const created = await tx.customer.create({
    data: { storeId, fullName, phone, phoneNormalized: phone, isGuest: true, isActive: true },
    select: { id: true },
  });
  return created.id;
}

/** Decision (2): every state but the platform's suspension and the merchant's own closing. */
async function assertStoreTakesManualOrders(tx: Tx, storeId: string) {
  const store = await tx.store.findFirst({
    where: { id: storeId },
    select: { id: true, status: true, statusMessage: true, maintenanceUntil: true },
  });
  if (!store) throw new HttpError(404, "STORE_NOT_FOUND", "المتجر غير موجود.");
  const state = await effectiveStoreState(store, new Date(), tx);
  if (state.status === "suspended" || state.status === "closed")
    throw new HttpError(
      409,
      "STORE_NOT_ACCEPTING_ORDERS",
      "متجرك مغلق أو موقوف — لا تُسجَّل فيه طلبات جديدة."
    );
}

interface LockedLine {
  id: string;
  product_id: string;
  sku: string;
  name: string;
  is_default: boolean;
  product_name: string;
  usable: boolean;
  is_preorder: boolean;
  digital_kind: string | null;
  stock_quantity: number;
  reserved: number;
  price_iqd: number;
}

/**
 * The ordered variants, locked with their products (the checkout's lock order: product, then
 * variant id) and priced at the LIVE price. `available` is the shelf less every active
 * reservation, read under the same lock.
 */
async function lockLines(tx: Tx, storeId: string, variantIds: string[]) {
  const ids = Prisma.join([...variantIds].sort().map((id) => Prisma.sql`${id}::uuid`));
  const rows = await tx.$queryRaw<LockedLine[]>(Prisma.sql`
    SELECT v.id, v.product_id, v.sku, v.name, v.is_default, p.name AS product_name,
           (v.is_active AND p.is_active) AS usable, p.is_preorder, p.digital_kind,
           v.stock_quantity,
           COALESCE((SELECT SUM(r.quantity) FROM inventory_reservations r
              WHERE r.variant_id = v.id AND r.status = 'active'), 0)::int AS reserved,
           codiq_live_price(v.product_id, v.price_iqd, now()) AS price_iqd
      FROM product_variants v
      JOIN products p ON p.id = v.product_id AND p.store_id = v.store_id
     WHERE v.store_id = ${storeId}::uuid AND v.id IN (${ids})
       AND v.deleted_at IS NULL AND p.deleted_at IS NULL
     ORDER BY v.product_id ASC, v.id ASC
       FOR UPDATE OF v, p`);
  const lines = await withCodesCounted(tx, storeId, rows);
  return new Map(
    lines.map((row) => [row.id, { ...row, available: row.stock_quantity - row.reserved }])
  );
}
type Locked = Awaited<ReturnType<typeof lockLines>>;

/** Every line checked at once, so the refusal names all of them (the checkout's ق-221 rule). */
function pricedLines(items: ManualOrderInput["items"], locked: Locked) {
  const refused = items.flatMap((item) => {
    const row = locked.get(item.variantId);
    if (!row?.usable) return [{ variantId: item.variantId, reason: "unavailable" }];
    if (!row.is_preorder && row.available < item.quantity)
      return [
        { variantId: item.variantId, reason: "insufficient_stock", available: row.available },
      ];
    if (item.discountIqd > row.price_iqd * item.quantity)
      return [{ variantId: item.variantId, reason: "discount_over_price" }];
    return [];
  });
  if (refused.length)
    throw new HttpError(
      422,
      "MANUAL_ORDER_LINES_REFUSED",
      "سطر أو أكثر لا يُطلب: منتج غير متاح، أو كمية فوق المتوفّر، أو خصم فوق سعر السطر.",
      { lines: refused }
    );
  return items.map((item) => {
    const row = locked.get(item.variantId)!;
    return { item, row, lineTotal: row.price_iqd * item.quantity };
  });
}

/** Decision (4): pick-up costs nothing; a typed fee wins; otherwise the store's table. */
async function deliveryFee(tx: Tx, storeId: string, input: ManualOrderInput) {
  if (input.fulfilment === "pickup") return 0;
  if (input.deliveryFeeIqd !== undefined) return input.deliveryFeeIqd;
  const rate = await deliveryRateForGovernorate(tx, storeId, input.address!.governorate);
  return rate.amountIqd;
}

/** Decision (3): what the customer already paid, never more than the order. */
function paymentOf(input: ManualOrderInput, totalIqd: number) {
  const receivedIqd = input.received?.amountIqd ?? 0;
  if (receivedIqd > totalIqd)
    throw new HttpError(
      422,
      "RECEIVED_EXCEEDS_TOTAL",
      "المبلغ المستلَم أكبر من مبلغ الطلب — راجع المبلغ أو الخصم."
    );
  const paymentStatus =
    receivedIqd === 0 ? "unpaid" : receivedIqd === totalIqd ? "paid" : "partially_paid";
  return { receivedIqd, receivedMethod: input.received?.method ?? null, paymentStatus };
}

const OVER_CAP_NOTE = "ق-319: تجاوز سقف الحجز المسبق عمداً من التاجر.";

/**
 * ق-319 — the pre-order cap holds him as it holds a shopper. Refused, he is told what is left
 * (PREORDER_CAP_REACHED, the checkout's line shape); with `overPreorderCap` it goes through and
 * the note returned is written on the order. Nothing past the cap: no note.
 */
async function preorderCapNote(tx: Tx, storeId: string, input: ManualOrderInput, locked: Locked) {
  const lines = input.items.map((item) => ({ ...item, id: item.variantId }));
  const variants = new Map(
    Array.from(locked.values()).map((row) => [
      row.id,
      {
        productId: row.product_id,
        productName: row.product_name,
        name: row.name,
        isDefault: row.is_default,
        isPreorder: row.is_preorder,
      },
    ])
  );
  try {
    await assertPreorderRoom(tx, storeId, lines, variants);
    return null;
  } catch (error) {
    const capped = error instanceof HttpError && error.code === "PREORDER_CAP_REACHED";
    if (capped && input.overPreorderCap) return OVER_CAP_NOTE;
    throw error;
  }
}

function manualOrderNumber() {
  return `MO-${Date.now()}-${crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

async function writeOrder(
  tx: Tx,
  ctx: {
    storeId: string;
    actor: Actor;
    customerId: string;
    input: ManualOrderInput;
    note: string | null;
  },
  lines: ReturnType<typeof pricedLines>,
  deliveryFeeIqd: number
) {
  const { storeId, actor, customerId, input, note } = ctx;
  const subtotalIqd = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const discountIqd = lines.reduce((sum, line) => sum + line.item.discountIqd, 0);
  const totalIqd = subtotalIqd - discountIqd + deliveryFeeIqd;
  if (subtotalIqd > 2_147_483_647)
    throw new HttpError(422, "ORDER_TOTAL_TOO_LARGE", "مبلغ الطلب أكبر من المسموح لطلبٍ واحد.");
  const governorate = input.address?.governorate;
  return tx.storeOrder.create({
    data: {
      storeId,
      customerId,
      orderNumber: manualOrderNumber(),
      status: "new",
      fulfilment: input.fulfilment,
      customerName: input.customer.fullName,
      customerNote: input.note || null,
      recipientPhone: normalizePhone(input.customer.phone),
      shippingGovernorate: governorate ? (toGovernorateKey(governorate) ?? governorate) : null,
      shippingAddressLine1: input.address?.line1 ?? null,
      shippingAddressLine2: input.address?.city || null,
      subtotalIqd,
      deliveryFeeIqd,
      discountIqd,
      totalIqd,
      ...paymentOf(input, totalIqd),
      paymentMethodCode: "cod",
      source: "manual",
      updatedByKind: actor.kind,
      items: { create: lines.map(itemRow) },
      statusEvents: {
        create: {
          storeId,
          fromStatus: null,
          toStatus: "new",
          actorKind: actor.kind,
          actorId: actor.id,
          note,
        },
      },
    },
    include: { items: true },
  });
}

function itemRow({ item, row, lineTotal }: ReturnType<typeof pricedLines>[number]) {
  return {
    productId: row.product_id,
    variantId: row.id,
    sku: row.sku,
    productName: row.product_name,
    variantName: row.name,
    quantity: item.quantity,
    unitPriceIqd: row.price_iqd,
    lineTotalIqd: lineTotal,
    discountIqd: item.discountIqd,
  };
}

/** One attempt: everything the order is, or nothing. */
async function placeManualOrder(
  tx: Tx,
  store: { id: string; merchantId: string },
  actor: Actor,
  input: ManualOrderInput
) {
  const storeId = store.id;
  const phone = normalizePhone(input.customer.phone);
  const customerId = await customerForPhone(tx, storeId, phone, input.customer.fullName);
  const keyHash = hash(`manual:${input.idempotencyKey}`);
  const fingerprint = hash(JSON.stringify(input));
  const prior = await tx.checkoutRequest.findUnique({
    where: { storeId_customerId_keyHash: { storeId, customerId, keyHash } },
    include: { order: { include: { items: true } } },
  });
  if (prior && prior.requestFingerprint !== fingerprint)
    throw new HttpError(409, "IDEMPOTENCY_KEY_REUSED", "استُعمل مفتاح هذا الطلب لطلب مختلف.");
  if (prior?.order) return { replayed: true, order: prior.order };
  await assertStoreTakesManualOrders(tx, storeId);
  // The merchant's own plan ceiling, in his own words (he is the reader here, not a shopper).
  await assertWithinPlanLimit(tx, store.merchantId, "max_monthly_orders");
  const request = await tx.checkoutRequest.create({
    data: { storeId, customerId, keyHash, requestFingerprint: fingerprint, status: "processing" },
  });
  const locked = await lockLines(
    tx,
    storeId,
    input.items.map((item) => item.variantId)
  );
  const lines = pricedLines(input.items, locked);
  const note = await preorderCapNote(tx, storeId, input, locked);
  const fee = await deliveryFee(tx, storeId, input);
  const order = await writeOrder(tx, { storeId, actor, customerId, input, note }, lines, fee);
  await tx.inventoryReservation.createMany({
    data: lines.map(({ item, row }) => ({
      storeId,
      orderId: order.id,
      productId: row.product_id,
      variantId: row.id,
      quantity: item.quantity,
      status: "active",
    })),
  });
  await tx.checkoutRequest.update({
    where: { id: request.id },
    data: { status: "succeeded", orderId: order.id },
  });
  return { replayed: false, order };
}

export async function createManualOrder(
  store: { id: string; merchantId: string },
  actor: Actor,
  input: ManualOrderInput
) {
  const result = await withSerializableRetry(() =>
    prisma.$transaction((tx) => placeManualOrder(tx, store, actor, input), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    })
  );
  if (!result.replayed)
    domainEvents.emit("order.created", {
      storeId: store.id,
      orderId: result.order.id,
      orderNumber: result.order.orderNumber,
      source: "manual",
      totalIqd: result.order.totalIqd,
    });
  return result;
}
