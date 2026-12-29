/**
 * ق-550 — paying by card in a merchant's own store. Three must agree before it is taken: a payment
 * provider answers, the platform opened it for this store (the switch below, off until then), and
 * the merchant switched it on beside his other methods.
 *
 * The storefront's list of methods keeps to cash until its payment page is built.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { flagDecisions } from "./feature-flags.service.js";
import { paymentsMode } from "./payments-mode.js";

const SWITCH = "store_card_payments";
type Client = Prisma.TransactionClient | typeof prisma;

/** May this store's merchant switch it on? */
export async function cardOffered(client: Client, storeId: string): Promise<boolean> {
  if (paymentsMode() === "off") return false;
  const { merchantId } = await client.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true },
  });
  return (await flagDecisions([SWITCH], { merchantId, storeId }, client))(SWITCH) === true;
}

/** Does this store's checkout take it? */
export async function cardTaken(client: Client, storeId: string): Promise<boolean> {
  const row = await client.paymentMethod.findUnique({
    where: { storeId_code: { storeId, code: "card" } },
    select: { isEnabled: true },
  });
  return row?.isEnabled === true && (await cardOffered(client, storeId));
}
