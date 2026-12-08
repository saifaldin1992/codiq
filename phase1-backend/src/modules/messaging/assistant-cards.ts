/**
 * The assistant's answers, read from the buyer's OWN data in THIS store only (spec §٣, §٢-١).
 * Every query here is confined by `storeId` and the buyer together — the market shopper, or the
 * store's own customer: the assistant in a store's conversation never sees an order placed
 * elsewhere.
 */
import { dbForStore } from "../../db/tenant-router.js";
import { ORDER_STATUS_LABELS_AR } from "../../services/order-status-labels.js";
import { governorateLabel } from "../../services/governorates.js";
import { DELIVERY_STAGES, labelOf } from "../market-orders/reasons.js";
import { ticketEligibility } from "../market-support/tickets.service.js";
import { helpCenter } from "../market-help/help.service.js";

export type Draft = {
  kind: "text" | "card" | "system";
  body: string;
  card?: Record<string, unknown>;
};

const CODE_VISIBLE = new Set(["processing", "preparation", "out_for_delivery"]);
const ACTIVE = ["new", "processing", "preparation", "out_for_delivery"];
const iqd = (amount: number) => `${amount.toLocaleString("en-US")} د.ع`;

export type Scope = {
  storeId: string;
  storeSlug: string;
  buyer: { shopperId: string } | { customerId: string };
};
const inMarket = (scope: Scope): scope is Scope & { buyer: { shopperId: string } } =>
  "shopperId" in scope.buyer;
const orderLink = (scope: Scope, orderId: string) =>
  inMarket(scope)
    ? `/market/orders/${orderId}`
    : `/store/${scope.storeSlug}/account/orders/${orderId}`;

async function ordersIn(scope: Scope, where: Record<string, unknown> = {}) {
  const buyer = inMarket(scope)
    ? { customer: { shopperId: scope.buyer.shopperId } }
    : { customerId: (scope.buyer as { customerId: string }).customerId };
  const rows = await (
    await dbForStore(scope.storeId)
  ).storeOrder.findMany({
    where: { storeId: scope.storeId, ...buyer, ...where },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 10,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      deliveryStage: true,
      totalIqd: true,
      createdAt: true,
    },
  });
  // The ones still moving first: that is what «وين طلبي؟» is about.
  return [...rows]
    .sort((a, b) => Number(ACTIVE.includes(b.status)) - Number(ACTIVE.includes(a.status)))
    .slice(0, 3);
}
type OrderRow = Awaited<ReturnType<typeof ordersIn>>[number];

async function orderCard(scope: Scope, order: OrderRow): Promise<Draft> {
  const { storeId } = scope;
  const handover = CODE_VISIBLE.has(order.status)
    ? await (
        await dbForStore(storeId)
      ).orderHandoverCode.findFirst({
        where: { orderId: order.id, storeId, usedAt: null },
        select: { code: true },
      })
    : null;
  const statusLabel = ORDER_STATUS_LABELS_AR[order.status] ?? order.status;
  return {
    kind: "card",
    body: `طلب ${order.orderNumber} — ${statusLabel}`,
    card: {
      type: "order",
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      statusLabel,
      deliveryStage:
        order.status === "out_for_delivery" && order.deliveryStage
          ? labelOf(DELIVERY_STAGES, order.deliveryStage)
          : null,
      handoverCode: handover?.code ?? null,
      totalIqd: order.totalIqd,
      createdAt: order.createdAt.toISOString(),
      canCancel: order.status === "new",
      link: orderLink(scope, order.id),
    },
  };
}

export async function myOrders(scope: Scope): Promise<Draft[]> {
  const orders = await ordersIn(scope);
  if (!orders.length) return [{ kind: "text", body: "لا طلبات لك عند هذا المتجر بعد." }];
  const cards = await Promise.all(orders.map((order) => orderCard(scope, order)));
  return [{ kind: "text", body: "هذه آخر طلباتك من هذا المتجر:" }, ...cards];
}

export async function cancelHelp(scope: Scope): Promise<Draft[]> {
  const orders = await ordersIn(scope, { status: "new" });
  if (!orders.length)
    return [
      {
        kind: "text",
        body:
          "لا طلب عندك هنا يمكن إلغاؤه الآن: الإلغاء متاح ما دام الطلب «جديداً» ولم يبدأ المتجر " +
          "تجهيزه. إن كان عندك سبب مهمّ، اختر «أكلّم موظف المتجر».",
      },
    ];
  const cards = await Promise.all(orders.map((order) => orderCard(scope, order)));
  return [
    {
      kind: "text",
      body: "تستطيع إلغاء الطلب ما دام «جديداً»: افتح الطلب، واضغط «إلغاء»، واختر السبب.",
    },
    ...cards,
  ];
}

export async function problemHelp(scope: Scope): Promise<Draft[]> {
  const orders = await ordersIn(scope, { status: { notIn: ["cancelled", "rejected"] } });
  if (!orders.length) return [{ kind: "text", body: "لا طلبات لك عند هذا المتجر بعد." }];
  if (!inMarket(scope)) {
    // The storefront has no tickets: its returns page, or the store itself, answers.
    const cards = await Promise.all(orders.map((order) => orderCard(scope, order)));
    return [
      {
        kind: "text",
        body:
          "يؤسفني ذلك. اطلب الإرجاع من صفحة الطلب، أو اكتب المشكلة هنا واختر " +
          "«أكلّم موظف المتجر» ليردّ عليك المتجر:",
      },
      ...cards,
    ];
  }
  const shopperId = scope.buyer.shopperId;
  const cards = await Promise.all(
    orders.map(async (order): Promise<Draft> => {
      const eligibility = await ticketEligibility(shopperId, order.id);
      return {
        kind: "card",
        body: `تذكرة للطلب ${order.orderNumber}`,
        card: {
          type: "ticket",
          orderId: order.id,
          orderNumber: order.orderNumber,
          allowed: eligibility.allowed,
          reason: eligibility.reason,
          ticketId: eligibility.ticketId,
          link: orderLink(scope, order.id),
        },
      };
    })
  );
  return [
    {
      kind: "text",
      body: "يؤسفني ذلك. افتح تذكرة من صفحة الطلب وأرفق صورة للمشكلة، ويردّ عليك المتجر فيها:",
    },
    ...cards,
  ];
}

/** The buyer's own governorate: his market address, or his address at this store. */
async function governorateOf(scope: Scope) {
  const db = await dbForStore(scope.storeId);
  if (inMarket(scope)) {
    const address = await db.shopperAddress.findFirst({
      where: { shopperId: scope.buyer.shopperId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      select: { governorateKey: true },
    });
    return address?.governorateKey ?? null;
  }
  const { customerId } = scope.buyer as { customerId: string };
  const address = await db.customerAddress.findFirst({
    where: { storeId: scope.storeId, customerId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    select: { governorate: true },
  });
  return address?.governorate ?? null;
}

export async function deliveryHelp(scope: Scope): Promise<Draft[]> {
  const governorate = await governorateOf(scope);
  if (!governorate)
    return [{ kind: "text", body: "أضف عنوانك من «حسابي ← عناويني» لأخبرك بأجرة التوصيل إليه." }];
  const db = await dbForStore(scope.storeId);
  const [store, rate] = await Promise.all([
    db.store.findUniqueOrThrow({ where: { id: scope.storeId }, select: { name: true } }),
    db.deliveryRate.findUnique({
      where: { storeId_governorate: { storeId: scope.storeId, governorate } },
      select: { amountIqd: true, isEnabled: true },
    }),
  ]);
  const where = governorateLabel(governorate);
  return [
    {
      kind: "text",
      body: rate?.isEnabled
        ? `أجرة التوصيل من ${store.name} إلى ${where}: ${iqd(rate.amountIqd)}.`
        : `هذا المتجر لا يوصل إلى ${where} حالياً.`,
    },
  ];
}

/** The help articles that answer the question — the best three, or nothing. */
export async function articleAnswers(question: string): Promise<Draft | null> {
  const found = await helpCenter(question);
  const items = found.results.slice(0, 3).map((article) => ({
    id: article.id,
    question: article.question,
    answer: article.answer.slice(0, 400),
    section: article.section,
  }));
  if (!items.length) return null;
  return { kind: "card", body: "وجدت هذه الإجابات:", card: { type: "articles", items } };
}
