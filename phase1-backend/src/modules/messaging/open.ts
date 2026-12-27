/**
 * Messaging — how a conversation begins. One conversation per store and buyer: the store's whole
 * history with him in one place, and a buyer of two stores has two (spec §٢-١). The buyer is a
 * market shopper or the store's own storefront customer (channel 1, spec §٢).
 */
import { dbForStore, dbForStoreWrite } from "../../db/tenant-router.js";
import { HttpError } from "../../auth/auth.errors.js";
import { BUYER_ACCOUNT, hasAccount } from "../../services/orders/buyer-account.js";
import { listedStoreTenant } from "../market-stores/directory.service.js";
import { conversationFor, type Author, type BuyerParty, type Party } from "./access.js";
import { greeting } from "./assistant.js";
import { assertWrittenHere } from "./by-whatsapp.js";
import { thread } from "./inbox.js";
import { append, assertOpen, limit } from "./thread.js";

type Buyer = { shopperId: string } | { customerId: string };
const buyerColumns = (buyer: Buyer) =>
  "shopperId" in buyer ? { shopperId: buyer.shopperId } : { customerId: buyer.customerId };
const buyerParticipant = (buyer: Buyer) =>
  "shopperId" in buyer
    ? { partyKind: "shopper", partyId: buyer.shopperId }
    : { partyKind: "customer", partyId: buyer.customerId };

async function existing(storeId: string, buyer: Buyer) {
  return (await dbForStore(storeId)).conversation.findFirst({
    where: { kind: "store_customer", storeId, ...buyerColumns(buyer) },
    select: { id: true, storeId: true },
  });
}

async function create(storeId: string, buyer: Buyer, orderId: string | null, fromStore: boolean) {
  try {
    return await (
      await dbForStoreWrite(storeId)
    ).conversation.create({
      data: {
        kind: "store_customer",
        storeId,
        ...buyerColumns(buyer),
        orderId,
        // The store that begins speaks for itself: no assistant in a conversation it opened.
        assistantActive: !fromStore,
        participants: {
          create: [buyerParticipant(buyer), { partyKind: "store", partyId: storeId }],
        },
      },
      select: { id: true, storeId: true },
    });
  } catch (error) {
    // Two first messages at once: the unique index answers the second with the first's row.
    if ((error as { code?: string }).code === "P2002") {
      const row = await existing(storeId, buyer);
      if (row) return row;
    }
    throw error;
  }
}

/** The buyer begins (or returns to) his conversation with the store; the assistant greets him. */
async function buyerOpen(party: BuyerParty, storeId: string, buyer: Buyer, orderId?: string) {
  const db = await dbForStore(storeId);
  if (orderId) {
    const order = await db.storeOrder.findFirst({
      where: {
        id: orderId,
        storeId,
        ...("shopperId" in buyer
          ? { customer: { shopperId: buyer.shopperId } }
          : { customerId: buyer.customerId }),
      },
      select: { id: true },
    });
    if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "الطلب غير موجود.");
  }
  const found = await existing(storeId, buyer);
  if (found) return { status: 200, ...(await thread(party, found.id)) };
  await assertWrittenHere({ from: "buyer", storeId, buyer, orderId });
  const key = "shopperId" in buyer ? buyer.shopperId : buyer.customerId;
  await limit("message_open", key, 20, 86_400_000);
  const row = await create(storeId, buyer, orderId ?? null, false);
  const { name } = await db.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { name: true },
  });
  await append(row, [{ author: { kind: "assistant" }, draft: greeting(name) }]);
  return { status: 201, ...(await thread(party, row.id)) };
}

/** The shopper talks to a store in the market. */
export async function shopperOpen(
  shopperId: string,
  input: { storeSlug: string; orderId?: string }
) {
  const store = await listedStoreTenant(input.storeSlug);
  return buyerOpen({ side: "shopper", shopperId }, store.id, { shopperId }, input.orderId);
}

/** The storefront's own customer talks to his store — the one his session belongs to. */
export async function customerOpen(customerId: string, storeId: string, orderId?: string) {
  const party: BuyerParty = { side: "customer", customerId, storeId };
  return buyerOpen(party, storeId, { customerId }, orderId);
}

/**
 * The store begins — only with a buyer who ordered from it (owner's decision, ق-262): the market
 * shopper behind the order, or the storefront customer who placed it. A guest's order has nobody
 * who could sign in and read the answer.
 */
export async function storeStart(
  storeId: string,
  author: Author,
  input: { orderId: string; body: string; seesOrders: boolean }
) {
  const party: Party = { side: "store", storeId };
  const order = await (
    await dbForStore(storeId)
  ).storeOrder.findFirst({
    where: { id: input.orderId, storeId },
    select: { id: true, customer: { select: { id: true, ...BUYER_ACCOUNT } } },
  });
  if (!order?.customer) throw new HttpError(404, "ORDER_NOT_FOUND", "الطلب غير موجود.");
  const { customer } = order;
  const buyer: Buyer = customer.shopperId
    ? { shopperId: customer.shopperId }
    : { customerId: customer.id };
  const found = await existing(storeId, buyer);
  if (found) assertOpen(await conversationFor(party, found.id));
  await assertWrittenHere({ from: "store", storeId, buyer, ...input });
  if (!hasAccount(customer))
    throw new HttpError(
      409,
      "CUSTOMER_HAS_NO_ACCOUNT",
      "ليس لصاحب هذا الطلب حساب يقرأ به رسالة هنا. اتّصل به على رقمه."
    );
  const row = found ?? (await create(storeId, buyer, order.id, true));
  await limit("message_store", storeId, 600, 3_600_000);
  await append(row, [{ author, draft: { kind: "text", body: input.body } }], {
    assistantActive: false,
    assistantMisses: 0,
    status: "waiting_customer",
  });
  return { status: found ? 200 : 201, ...(await thread(party, row.id)) };
}
