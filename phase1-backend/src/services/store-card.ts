/**
 * ق-550 — paying by card in a merchant's own store. Four must agree before it is taken: a
 * payment provider answers, the platform opened it for this store (the switch below, off until
 * then), the merchant's plan has it (ق-558), and he switched it on beside his other methods.
 *
 * The storefront's list of methods keeps to cash until its payment page is built.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { planOpens } from "./entitlement/switches.js";
import { flagDecisions } from "./feature-flags.service.js";
import { paymentsMode } from "./payments-mode.js";

const SWITCH = "store_card_payments";
type Client = Prisma.TransactionClient | typeof prisma;

/** May this store's merchant switch it on? «plan» where only a larger plan is missing. */
async function cardFor(client: Client, storeId: string): Promise<boolean | "plan"> {
  if (paymentsMode() === "off") return false;
  const { merchantId } = await client.store.findUniqueOrThrow({
    where: { id: storeId },
    select: { merchantId: true },
  });
  if ((await flagDecisions([SWITCH], { merchantId, storeId }, client))(SWITCH) !== true)
    return false;
  return (await planOpens(client, merchantId, "card_payment")) || "plan";
}

export const cardOffered = async (client: Client, storeId: string) =>
  (await cardFor(client, storeId)) === true;
export const cardNeedsPlan = async (client: Client, storeId: string) =>
  (await cardFor(client, storeId)) === "plan";

/** Does this store's checkout take it? */
export async function cardTaken(client: Client, storeId: string): Promise<boolean> {
  const row = await client.paymentMethod.findUnique({
    where: { storeId_code: { storeId, code: "card" } },
    select: { isEnabled: true },
  });
  return row?.isEnabled === true && (await cardOffered(client, storeId));
}
