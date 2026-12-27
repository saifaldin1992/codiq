/**
 * WA-1 (ق-131/ق-139) — the manual WhatsApp channel.
 *
 * The owner's decision put WhatsApp BEFORE email in the channel order because
 * in Iraq WhatsApp IS the channel. No Business-API contract exists yet, so v1
 * is the honest form of the feature: the server renders an Arabic message for
 * one order and one occasion, hands the client a prefilled wa.me link, and the
 * MERCHANT'S OWN WhatsApp opens with the text ready. We record the tap as an
 * auditable act («who sent what, when») and never claim delivery — a wa.me
 * link cannot know whether the human pressed send.
 *
 * Load-bearing boundaries:
 *  - NEVER the notification outbox. The outbox models messages the system will
 *    deliver (claim/retry/provider); this models an act a person performed.
 *    Nothing here touches notification_outbox, its CHECKs, or
 *    notification_event_kinds — pg3 pins all three.
 *  - Phones go through `toE164` ONLY (identity.ts) — its null-not-throw
 *    contract is an anti-enumeration guarantee elsewhere and is not widened
 *    here. A local «07…» seed still yields a correct wa.me link; garbage
 *    yields an honest disabled state, computed server-side.
 *  - {{رابط_التتبع}} may only ever be the public two-secret tracking PAGE via
 *    `publicUrl`. When CODIQ_PUBLIC_BASE_URL is unset the whole line is
 *    dropped (the linkLine pattern) — no relative path ever ships.
 *  - The audit row stores what the SERVER rendered. The POST takes a
 *    templateKey only; a client-supplied body would make the audit worthless.
 */
import type { Prisma } from "@prisma/client";
import { HttpError } from "../auth/auth.errors.js";
import { toE164 } from "../auth/identity.js";
import { prisma } from "../db/prisma.js";
import { NUMBER_FIELDS, numberState, ownerLine } from "./phone-codes/number-owner.js";
import { courierParcel } from "./whatsapp/courier.js";
import { readyMessages, whatsappLink } from "./whatsapp/ready.js";
import {
  TEMPLATE_DB_KEYS,
  TEMPLATE_KEY_FROM_DB,
  WHATSAPP_TEMPLATE_KEYS,
  customerMessage,
  messageLabel,
  normalizeWhatsappTemplates,
  type CustomerMessageKey,
  type RenderContext,
  type SentKey,
} from "./whatsapp/templates.js";

async function scopedOrder(storeId: string, orderId: string) {
  // findFirst on the (id, storeId) pair: a foreign order is indistinguishable
  // from a missing one (the order-notes idiom).
  const order = await prisma.storeOrder.findFirst({
    where: { id: orderId, storeId },
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      totalIqd: true,
      deliveryFeeIqd: true,
      paymentStatus: true,
      paymentMethodCode: true,
      receivedIqd: true,
      courierName: true,
      status: true,
      fulfilment: true,
      ...NUMBER_FIELDS,
    },
  });
  if (!order) throw new HttpError(404, "RESOURCE_NOT_FOUND", "الطلب غير موجود في هذا المتجر.");
  return order;
}

/** ق-515: the owner of the number said the order is not his — he is written to no more about it. */
const reachable = (order: Awaited<ReturnType<typeof scopedOrder>>) =>
  numberState(order.phoneCheck) === "disputed" ? null : toE164(order.recipientPhone);

async function storeContext(storeId: string) {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true, name: true, slug: true, merchantId: true },
  });
  if (!store) throw new HttpError(404, "RESOURCE_NOT_FOUND", "المتجر غير موجود.");
  return store;
}

const SENT = { id: true, templateKey: true, actorKind: true, actorId: true, createdAt: true };
type Sent = Prisma.OrderWhatsappSendGetPayload<{ select: typeof SENT }>;

/** One batched name read per kind — the withAuthorNames idiom from order notes. */
async function withActorNames(sends: Sent[], order: { fulfilment: string }) {
  const merchantIds = Array.from(
    new Set(sends.filter((s) => s.actorKind === "merchant").map((s) => s.actorId))
  );
  const staffIds = Array.from(
    new Set(sends.filter((s) => s.actorKind === "staff").map((s) => s.actorId))
  );
  const [merchants, staff] = await Promise.all([
    merchantIds.length
      ? prisma.merchant.findMany({
          where: { id: { in: merchantIds } },
          select: { id: true, businessName: true },
        })
      : Promise.resolve([]),
    staffIds.length
      ? prisma.staff.findMany({
          where: { id: { in: staffIds } },
          select: { id: true, displayName: true },
        })
      : Promise.resolve([]),
  ]);
  const names = new Map<string, string>();
  for (const merchant of merchants) names.set(merchant.id, merchant.businessName);
  for (const member of staff) names.set(member.id, member.displayName);
  return sends.map((send) => {
    const templateKey = TEMPLATE_KEY_FROM_DB[send.templateKey];
    return {
      id: send.id,
      templateKey,
      label: messageLabel(templateKey, order),
      actorKind: send.actorKind,
      actorName: names.get(send.actorId) ?? null,
      createdAt: send.createdAt,
    };
  });
}

/** Everything a message about this order is written from. */
async function correspondence(storeId: string, orderId: string) {
  const [order, store] = await Promise.all([scopedOrder(storeId, orderId), storeContext(storeId)]);
  const [settings, ready] = await Promise.all([
    prisma.notificationSettings.findUnique({
      where: { storeId },
      select: { configuration: true },
    }),
    readyMessages(storeId, store.merchantId),
  ]);
  const templates = normalizeWhatsappTemplates(settings?.configuration);
  const context: RenderContext = {
    customerName: order.customerName,
    orderNumber: order.orderNumber,
    storeName: store.name,
    storeSlug: store.slug,
    totalIqd: order.totalIqd,
    courierName: order.courierName,
  };
  const keys: CustomerMessageKey[] = [
    ...WHATSAPP_TEMPLATE_KEYS,
    ...(ready ? (["noAnswer"] as const) : []),
  ];
  const write = (key: CustomerMessageKey) =>
    customerMessage(key, templates, order, context) + ownerLine(store.slug, order);
  const toCourier = async () => (ready ? courierParcel(store, order.id) : null);
  return { order, keys, write, toCourier };
}

/**
 * The panel for one order: templates rendered from live order data, the wa.me
 * links ready-made (the client parses NOTHING), the readiness verdict, and the
 * recent audit trail. The courier's message is for whoever may write its line in the log.
 */
export async function whatsappPanelForOrder(storeId: string, orderId: string, mayWrite: boolean) {
  const { order, keys, write, toCourier } = await correspondence(storeId, orderId);
  const e164 = reachable(order);
  const reason =
    order.recipientPhone == null || order.recipientPhone.trim() === ""
      ? "no_phone"
      : e164
        ? null
        : toE164(order.recipientPhone)
          ? "disputed"
          : "invalid_phone";
  const [sends, courier] = await Promise.all([
    prisma.orderWhatsappSend.findMany({
      where: { storeId, orderId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      select: SENT,
    }),
    mayWrite ? toCourier() : null,
  ]);
  return {
    orderId: order.id,
    orderStatus: order.status,
    recipientPhone: order.recipientPhone ?? null,
    waReady: e164 !== null,
    reason,
    templates: keys.map((key) => {
      const body = write(key);
      return {
        key,
        label: messageLabel(key, order),
        body,
        waUrl: e164 ? whatsappLink(e164, body) : null,
      };
    }),
    courier,
    sends: await withActorNames(sends, order),
  };
}

/** What a tap would send, or the refusal when no link could have existed for it. */
async function messageOf(key: SentKey, about: Awaited<ReturnType<typeof correspondence>>) {
  if (key === "courierParcel") {
    const parcel = await about.toCourier();
    if (parcel) return { recipientPhone: parcel.phone, messageBody: parcel.body };
    throw new HttpError(
      422,
      "WHATSAPP_NO_COURIER_MESSAGE",
      "لا رسالة للمندوب عن هذا الطلب: لا يوصله أحد، أو انتهى."
    );
  }
  if (!about.keys.includes(key))
    throw new HttpError(422, "INVALID_INPUT", "هذه الرسالة غير متاحة لمتجرك حالياً.");
  const recipientPhone = reachable(about.order);
  if (!recipientPhone)
    throw new HttpError(
      422,
      "WHATSAPP_NO_RECIPIENT_PHONE",
      "لا يوجد رقم هاتف صالح لهذا الطلب، فلا رسالة يمكن إرسالها."
    );
  return { recipientPhone, messageBody: about.write(key) };
}

/**
 * Records the tap. Re-renders SERVER-SIDE and stores exactly what rendered;
 * refuses when no link could have existed — an audit row without a possible
 * send would be a fabrication.
 */
export async function recordWhatsappSend(
  storeId: string,
  actor: { kind: "merchant" | "staff"; id: string },
  orderId: string,
  templateKey: SentKey
) {
  const about = await correspondence(storeId, orderId);
  const message = await messageOf(templateKey, about);
  const send = await prisma.orderWhatsappSend.create({
    data: {
      ...{ storeId, orderId, ...message },
      templateKey: TEMPLATE_DB_KEYS[templateKey],
      actorKind: actor.kind,
      actorId: actor.id,
    },
    select: SENT,
  });
  return (await withActorNames([send], about.order))[0];
}
