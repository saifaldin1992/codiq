/**
 * ق-553 — when the messaging here cannot serve, the platform stops it, for everyone or for one
 * store, and the two sides go on in WhatsApp. What was written stays to be read; whoever writes is
 * answered with a link to the same party, his words in it and the order between them named. The
 * talk with Codiq, and a store's team among itself, are other rooms and stay open.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { dbForStore } from "../../db/tenant-router.js";
import { flagDecisions } from "../../services/feature-flags.service.js";
import { NUMBER_FIELDS } from "../../services/phone-codes/number-owner.js";
import { aboutOrder, reachable, whatsappLink } from "../../services/whatsapp/ready.js";

const SWITCH = "messages_by_whatsapp";
const STOPPED = "المراسلة هنا متوقّفة حالياً";

/** Who writes to whom, and what he typed; the order when he named one. */
type Attempt = {
  storeId: string;
  buyer: { shopperId: string } | { customerId: string };
  orderId?: string;
  body?: string;
} & ({ from: "buyer" } | { from: "store"; seesOrders: boolean });

const refused = (reason: string, waUrl: string | null) =>
  new HttpError(409, "MESSAGING_BY_WHATSAPP", `${STOPPED}${reason}`, { waUrl });

type Store = { name: string; supportWhatsapp: string | null };
type Order = { orderNumber: string } & Parameters<typeof reachable>[0];

function toStore(store: Store, order: Order | null, body?: string) {
  if (!store.supportWhatsapp) return refused("، ولم يكتب المتجر رقم واتساب.", null);
  const opening = order ? aboutOrder(order.orderNumber) : `مرحباً، عندي سؤال لمتجر ${store.name}`;
  const link = whatsappLink(store.supportWhatsapp, [opening, body].filter(Boolean).join("\n"));
  return refused(`. راسل المتجر على واتساب: \u200E${store.supportWhatsapp}`, link);
}

function toBuyer(store: Store, order: Order | null, seesOrders: boolean, body?: string) {
  if (!seesOrders) return refused("، ورقم الزبون يراه من له صلاحية عرض الطلبات.", null);
  const phone = order && reachable(order);
  if (!phone) return refused("، ولا رقم لهذا الزبون في طلب عندك.", null);
  const opening = `مرحباً، معك ${store.name} بخصوص طلبك رقم ${order.orderNumber}`;
  const link = whatsappLink(phone, [opening, body].filter(Boolean).join("\n"));
  return refused(`. راسل الزبون على واتساب من صفحة الطلب رقم ${order.orderNumber}.`, link);
}

/** Lets the message be written here, or refuses it with the way to go on. */
export async function assertWrittenHere(attempt: Attempt) {
  const { storeId, buyer, orderId, body } = attempt;
  const db = await dbForStore(storeId);
  const { merchantId, ...store } = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true, name: true, supportWhatsapp: true },
  });
  const decided = await flagDecisions([SWITCH], { merchantId, storeId });
  if (decided(SWITCH) !== true) return;
  // The order he names, or his latest from this store and no other.
  const order = await db.storeOrder.findFirst({
    where: {
      storeId,
      ...("shopperId" in buyer
        ? { customer: { shopperId: buyer.shopperId } }
        : { customerId: buyer.customerId }),
      ...(orderId ? { id: orderId } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { orderNumber: true, ...NUMBER_FIELDS },
  });
  throw attempt.from === "buyer"
    ? toStore(store, order, body)
    : toBuyer(store, order, attempt.seesOrders, body);
}
